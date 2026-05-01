import { signal } from '@angular/core';

import { ObservationSyncPayload } from '../models/api-contract.models';
import { ObservationRecord } from '../models/observation.models';
import { SyncQueueItem } from '../models/sync.models';
import { SyncService } from './sync.service';

class IndexedDbServiceStub {
  readonly deletedKeys: string[] = [];
  readonly records = new Map<string, unknown>();

  async getAll<T>(): Promise<T[]> {
    return [];
  }

  async put<T extends { id: string }>(_storeName: string, value: T): Promise<void> {
    this.records.set(value.id, value);
  }

  async delete(_storeName: string, key: string): Promise<void> {
    this.deletedKeys.push(key);
  }
}

class MobileApiServiceStub {
  payloads: ObservationSyncPayload[][] = [];

  isConfigured(): boolean {
    return true;
  }

  async syncObservations(payload: ObservationSyncPayload[]): Promise<void> {
    this.payloads.push(payload);
  }

  getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'Unknown error';
  }

  isAuthenticationError(): boolean {
    return false;
  }
}

function buildQueueItem(overrides: Partial<SyncQueueItem>): SyncQueueItem {
  return {
    id: 'queue-1',
    observationId: 'obs-1',
    compositeKey: 'MSS001|1|1|0|1440|2026-04-28T08:00',
    stationId: 'MSS001',
    elementId: 1,
    sourceId: 1,
    sourceUtcOffset: 0,
    level: 0,
    interval: 1440,
    datetime: '2026-04-28T08:00:00.000Z',
    value: 20,
    comment: null,
    operation: 'submit-observation',
    status: 'pending',
    retryCount: 0,
    createdAt: '2026-04-28T08:00:00.000Z',
    updatedAt: '2026-04-28T08:00:00.000Z',
    ...overrides,
  };
}

function buildObservation(overrides: Partial<ObservationRecord> = {}): ObservationRecord {
  return {
    id: 'obs-1',
    compositeKey: 'MSS001|1|1|0|1440|2026-04-28T08:00',
    stationId: 'MSS001',
    stationName: 'Maseru Airport',
    elementId: 1,
    elementCode: 'TMP',
    elementName: 'Temperature',
    observedAt: '2026-04-28T08:00',
    sourceId: 1,
    sourceName: 'Manual form',
    sourceType: 'form',
    level: 0,
    interval: 1440,
    value: 20,
    unit: 'C',
    notes: '',
    observerName: 'Field observer',
    flag: null,
    createdAt: '2026-04-28T08:10:00.000Z',
    syncState: 'sync_failed',
    ...overrides,
  };
}

describe('SyncService', () => {
  it('uses normalized time in the sync payload', async () => {
    const indexedDbService = new IndexedDbServiceStub();
    const mobileApiService = new MobileApiServiceStub();
    const updateSyncStateCalls: Array<[string, ObservationRecord['syncState']]> = [];
    const service = new SyncService(
      indexedDbService as never,
      mobileApiService as never,
      { isOnline: () => true } as never,
      {
        observations: signal([
          buildObservation({
            observedAt: '2026-04-28T08:00',
            sourceUtcOffset: 0,
          }),
        ]),
        updateSyncState: async (
          id: string,
          state: ObservationRecord['syncState'],
          _syncError?: string,
        ) => {
          updateSyncStateCalls.push([id, state]);
        },
      } as never,
      { session: signal({ isAuthenticated: true }), markUnauthenticated: async () => undefined } as never,
      { updateLastSyncAt: async () => undefined } as never,
    );
    service.syncQueue.set([
      buildQueueItem({
        datetime: '2026-04-28T08:06',
      }),
    ]);

    await service.runSync();

    expect(mobileApiService.payloads).toEqual([
      [
        expect.objectContaining({
          datetime: '2026-04-28T08:00:00.000Z',
        }),
      ],
    ]);
    expect(updateSyncStateCalls).toEqual([['obs-1', 'synced']]);
  });

  it('retryFailed moves failed queue items back to pending', async () => {
    const indexedDbService = new IndexedDbServiceStub();
    const syncStateUpdates: Array<[string, ObservationRecord['syncState']]> = [];
    const service = new SyncService(
      indexedDbService as never,
      {} as never,
      {} as never,
      {
        observations: signal([buildObservation()]),
        updateSyncState: async (id: string, state: ObservationRecord['syncState']) => {
          syncStateUpdates.push([id, state]);
        },
      } as never,
      {} as never,
      {} as never,
    );
    service.syncQueue.set([
      buildQueueItem({ id: 'failed-1', status: 'failed', lastError: 'Network failed' }),
      buildQueueItem({ id: 'synced-1', status: 'synced' }),
    ]);

    await service.retryFailed();

    expect(service.syncQueue().find((item) => item.id === 'failed-1')?.status).toBe('pending');
    expect(service.syncQueue().find((item) => item.id === 'failed-1')?.lastError).toBeUndefined();
    expect(service.syncQueue().find((item) => item.id === 'synced-1')?.status).toBe('synced');
    expect(syncStateUpdates).toEqual([['obs-1', 'pending_sync']]);
  });

  it('clearSynced removes only synced queue items', async () => {
    const indexedDbService = new IndexedDbServiceStub();
    const service = new SyncService(
      indexedDbService as never,
      {} as never,
      {} as never,
      { observations: signal([]), updateSyncState: async () => undefined } as never,
      {} as never,
      {} as never,
    );
    service.syncQueue.set([
      buildQueueItem({ id: 'pending-1', status: 'pending' }),
      buildQueueItem({ id: 'synced-1', status: 'synced' }),
      buildQueueItem({ id: 'synced-2', status: 'synced' }),
    ]);

    await service.clearSynced();

    expect(service.syncQueue().map((item) => item.id)).toEqual(['pending-1']);
    expect(indexedDbService.deletedKeys).toEqual(['synced-1', 'synced-2']);
  });
});
