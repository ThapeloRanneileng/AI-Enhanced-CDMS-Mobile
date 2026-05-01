import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';

import { MetadataCacheService } from '../../core/services/metadata-cache.service';
import { MobileApiService } from '../../core/services/mobile-api.service';
import { NetworkStatusService } from '../../core/services/network-status.service';
import { SessionService } from '../../core/services/session.service';
import { SyncService } from '../../core/services/sync.service';
import { ObservationStoreService } from '../../core/services/observation-store.service';

@Component({
  selector: 'app-sync-status-page',
  imports: [CommonModule, DatePipe],
  templateUrl: './sync-status.page.html',
  styleUrl: './sync-status.page.scss',
})
export class SyncStatusPage {
  private readonly syncService = inject(SyncService);
  private readonly metadataCacheService = inject(MetadataCacheService);
  private readonly networkStatusService = inject(NetworkStatusService);
  private readonly mobileApiService = inject(MobileApiService);
  private readonly sessionService = inject(SessionService);
  private readonly observationStoreService = inject(ObservationStoreService);

  protected readonly syncQueue = this.syncService.syncQueue;
  protected readonly observations = this.observationStoreService.observations;
  protected readonly metadata = this.metadataCacheService.metadata;
  protected readonly isOnline = this.networkStatusService.isOnline;
  protected readonly lastRunSummary = this.syncService.lastRunSummary;
  protected readonly session = this.sessionService.session;
  protected readonly apiConfigured = this.mobileApiService.isConfigured();
  protected readonly failedCount = computed(
    () => this.syncQueue().filter((item) => item.status === 'failed').length,
  );
  protected readonly syncedCount = computed(
    () => this.syncQueue().filter((item) => item.status === 'synced').length,
  );
  protected readonly syncing = signal(false);
  protected readonly queueEmptyMessage = computed(() =>
    this.observations().length
      ? 'All local observations are clear of the sync queue.'
      : 'No queued sync records yet. Saved offline observations will appear here before submission.',
  );

  protected async runSync(): Promise<void> {
    this.syncing.set(true);
    try {
      await this.syncService.runSync();
    } finally {
      this.syncing.set(false);
    }
  }

  protected async refreshMetadata(): Promise<void> {
    if (!this.isOnline()) {
      this.lastRunSummary.update((summary) => ({
        ...summary,
        message: 'Device is offline. Cached metadata remains available.',
      }));
      return;
    }

    try {
      await this.metadataCacheService.refreshMetadata();
      this.lastRunSummary.update((summary) => ({
        ...summary,
        message: 'Metadata cache refreshed from the configured backend.',
      }));
    } catch (error) {
      if (this.mobileApiService.isAuthenticationError(error)) {
        await this.sessionService.markUnauthenticated();
      }
      this.lastRunSummary.update((summary) => ({
        ...summary,
        message: this.mobileApiService.getErrorMessage(error),
      }));
    }
  }

  protected async retryFailed(): Promise<void> {
    await this.syncService.retryFailed();
  }

  protected async clearSynced(): Promise<void> {
    await this.syncService.clearSynced();
  }

  protected observationLabel(observationId: string): string {
    const observation = this.observations().find((item) => item.id === observationId);

    if (!observation) {
      return `Observation ${observationId}`;
    }

    return `${observation.stationName} · ${observation.elementName} · ${observation.value} ${observation.unit}`;
  }

  protected statusLabel(status: string): string {
    return status.toUpperCase();
  }

  protected queueDetail(item: { stationId: string; elementId: number; sourceId: number; interval: number }): string {
    return `Station ${item.stationId} · Element ${item.elementId} · Source ${item.sourceId} · ${item.interval} min`;
  }
}
