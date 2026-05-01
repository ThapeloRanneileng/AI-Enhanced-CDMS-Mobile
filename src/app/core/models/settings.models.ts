export interface AppSettings {
  key: 'app-settings';
  apiBaseUrl: string;
  currentUserPlaceholder: string;
  appVersion: string;
  buildLabel: string;
  lastSyncAt?: string;
  updatedAt: string;
}

export interface StorageCounts {
  metadataRecords: number;
  observations: number;
  syncQueueItems: number;
  sessions: number;
}
