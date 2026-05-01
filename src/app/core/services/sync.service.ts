import { Injectable, computed, signal } from '@angular/core';

import { ObservationSyncPayload, toObservationSyncPayload } from '../models/api-contract.models';
import { SyncQueueItem, SyncRunResult } from '../models/sync.models';
import { IndexedDbService } from './indexed-db.service';
import { MobileApiService } from './mobile-api.service';
import { NetworkStatusService } from './network-status.service';
import { ObservationStoreService } from './observation-store.service';
import { SessionService } from './session.service';
import { AppSettingsService } from './app-settings.service';

@Injectable({ providedIn: 'root' })
export class SyncService {
  readonly syncQueue = signal<SyncQueueItem[]>([]);
  readonly lastRunSummary = signal<SyncRunResult>({
    processed: 0,
    succeeded: 0,
    failed: 0,
    blocked: 0,
    message: 'Sync has not been run yet.',
  });
  readonly pendingQueueItems = computed(() =>
    this.syncQueue().filter((item) => item.status === 'pending' || item.status === 'failed'),
  );

  constructor(
    private readonly indexedDbService: IndexedDbService,
    private readonly mobileApiService: MobileApiService,
    private readonly networkStatusService: NetworkStatusService,
    private readonly observationStoreService: ObservationStoreService,
    private readonly sessionService: SessionService,
    private readonly appSettingsService: AppSettingsService,
  ) {}

  async initialize(): Promise<void> {
    const items = await this.indexedDbService.getAll<SyncQueueItem>('syncQueue');
    this.syncQueue.set(this.sortDescending(items));
  }

  async enqueueObservation(observation: {
    id: string;
    compositeKey: string;
    stationId: string;
    elementId: number;
    sourceId: number;
    sourceUtcOffset?: number;
    level: number;
    interval: number;
    observedAt: string;
    value: number;
    notes: string;
  }): Promise<void> {
    const existingItem = this.syncQueue().find(
      (item) =>
        item.observationId === observation.id ||
        (item.compositeKey === observation.compositeKey && item.status !== 'synced'),
    );

    if (existingItem) {
      return;
    }

    const item: SyncQueueItem = {
      id: crypto.randomUUID(),
      observationId: observation.id,
      compositeKey: observation.compositeKey,
      stationId: observation.stationId,
      elementId: observation.elementId,
      sourceId: observation.sourceId,
      sourceUtcOffset: observation.sourceUtcOffset,
      level: observation.level,
      interval: observation.interval,
      datetime: observation.observedAt,
      value: observation.value,
      comment: observation.notes || null,
      operation: 'submit-observation',
      status: 'pending',
      retryCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await this.indexedDbService.put('syncQueue', item);
    this.syncQueue.update((items) => this.sortDescending([item, ...items]));
  }

  async runSync(): Promise<SyncRunResult> {
    if (!this.networkStatusService.isOnline()) {
      const summary = {
        processed: 0,
        succeeded: 0,
        failed: 0,
        blocked: 0,
        message: 'Device is offline. Queue retained locally.',
      };
      this.lastRunSummary.set(summary);
      return summary;
    }

    const queueItems = this.syncQueue().filter((item) => item.status !== 'synced');

    if (!queueItems.length) {
      const summary = {
        processed: 0,
        succeeded: 0,
        failed: 0,
        blocked: 0,
        message: 'No queued observations to sync.',
      };
      this.lastRunSummary.set(summary);
      return summary;
    }

    if (!this.mobileApiService.isConfigured()) {
      const blockedMessage = 'Backend API is not configured yet. Queue remains local.';

      for (const item of queueItems) {
        await this.persistQueueItem({
          ...item,
          status: 'failed',
          updatedAt: new Date().toISOString(),
          lastError: blockedMessage,
        });
        await this.observationStoreService.updateSyncState(
          item.observationId,
          'sync_failed',
          blockedMessage,
        );
      }

      const summary = {
        processed: queueItems.length,
        succeeded: 0,
        failed: queueItems.length,
        blocked: 0,
        message: blockedMessage,
      };
      this.lastRunSummary.set(summary);
      return summary;
    }

    let succeeded = 0;
    let failed = 0;

    for (const item of queueItems) {
      const currentItem: SyncQueueItem = {
        ...item,
        status: 'syncing',
        retryCount: item.retryCount + 1,
        updatedAt: new Date().toISOString(),
        lastError: undefined,
      };

      await this.persistQueueItem(currentItem);

      try {
        const observation = this.observationStoreService
          .observations()
          .find((entry) => entry.id === currentItem.observationId);

        await this.mobileApiService.syncObservations([
          observation ? toObservationSyncPayload(observation) : this.toPayload(currentItem),
        ]);
        await this.observationStoreService.updateSyncState(currentItem.observationId, 'synced');
        await this.persistQueueItem({
          ...currentItem,
          status: 'synced',
          updatedAt: new Date().toISOString(),
        });
        succeeded += 1;
      } catch (error) {
        const errorMessage = this.mobileApiService.getErrorMessage(error);
        if (this.mobileApiService.isAuthenticationError(error)) {
          await this.sessionService.markUnauthenticated();
        }
        await this.persistQueueItem({
          ...currentItem,
          status: 'failed',
          updatedAt: new Date().toISOString(),
          lastError: errorMessage,
        });
        await this.observationStoreService.updateSyncState(
          currentItem.observationId,
          'sync_failed',
          errorMessage,
        );
        failed += 1;
      }
    }

    const summary = {
      processed: queueItems.length,
      succeeded,
      failed,
      blocked: 0,
      message: failed
        ? 'Sync completed with retryable failures.'
        : 'All queued observations were submitted successfully.',
    };
    await this.appSettingsService.updateLastSyncAt(new Date().toISOString());
    this.lastRunSummary.set(summary);
    return summary;
  }

  async retryFailed(): Promise<void> {
    const failedItems = this.syncQueue().filter((item) => item.status === 'failed');

    for (const item of failedItems) {
      await this.persistQueueItem({
        ...item,
        status: 'pending',
        updatedAt: new Date().toISOString(),
        lastError: undefined,
      });
      await this.observationStoreService.updateSyncState(item.observationId, 'pending_sync');
    }
  }

  async clearSynced(): Promise<void> {
    const syncedItems = this.syncQueue().filter((item) => item.status === 'synced');

    for (const item of syncedItems) {
      await this.indexedDbService.delete('syncQueue', item.id);
    }

    this.syncQueue.update((items) => items.filter((item) => item.status !== 'synced'));
  }

  async clearQueue(): Promise<void> {
    await this.indexedDbService.clear('syncQueue');
    this.syncQueue.set([]);
    this.lastRunSummary.set({
      processed: 0,
      succeeded: 0,
      failed: 0,
      blocked: 0,
      message: 'Sync queue has been cleared.',
    });
  }

  private async persistQueueItem(item: SyncQueueItem): Promise<void> {
    await this.indexedDbService.put('syncQueue', item);
    this.syncQueue.update((items) =>
      this.sortDescending(
        items.some((entry) => entry.id === item.id)
          ? items.map((entry) => (entry.id === item.id ? item : entry))
          : [item, ...items],
      ),
    );
  }

  private sortDescending(items: SyncQueueItem[]): SyncQueueItem[] {
    return [...items].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  }

  private toPayload(item: SyncQueueItem): ObservationSyncPayload {
    return {
      stationId: item.stationId,
      elementId: item.elementId,
      sourceId: item.sourceId,
      level: item.level,
      interval: item.interval,
      datetime: this.toBackendObservationDatetime(item.datetime, item.sourceUtcOffset ?? 0),
      value: item.value,
      flag: null,
      comment: item.comment,
    };
  }

  private toBackendObservationDatetime(observedAt: string, utcOffset: number): string {
    const match = observedAt.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);

    if (!match) {
      return observedAt;
    }

    const [, year, month, day, hour, minute, second] = match;
    return new Date(
      Date.UTC(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hour) - utcOffset,
        Number(minute),
        Number(second ?? '0'),
      ),
    ).toISOString();
  }
}
