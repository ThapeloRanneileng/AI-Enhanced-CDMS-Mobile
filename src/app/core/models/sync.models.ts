export type SyncQueueStatus = 'pending' | 'syncing' | 'synced' | 'failed';

export interface SyncQueueItem {
  id: string;
  observationId: string;
  compositeKey: string;
  stationId: string;
  elementId: number;
  sourceId: number;
  sourceUtcOffset?: number;
  level: number;
  interval: number;
  datetime: string;
  value: number | null;
  comment: string | null;
  operation: 'submit-observation';
  status: SyncQueueStatus;
  retryCount: number;
  createdAt: string;
  updatedAt: string;
  lastError?: string;
}

export interface SyncRunResult {
  processed: number;
  succeeded: number;
  failed: number;
  blocked: number;
  message: string;
}

export interface SyncStatus {
  isOnline: boolean;
  pendingCount: number;
  failedCount: number;
  syncedCount: number;
  lastSyncAt?: string;
}
