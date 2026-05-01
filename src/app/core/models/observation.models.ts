export type ObservationSyncState = 'saved_offline' | 'pending_sync' | 'synced' | 'sync_failed';

export interface ObservationRecord {
  id: string;
  compositeKey: string;
  stationId: string;
  stationName: string;
  elementId: number;
  elementCode: string;
  elementName: string;
  observedAt: string;
  sourceId: number;
  sourceName: string;
  sourceType: string;
  sourceUtcOffset?: number;
  level: number;
  interval: number;
  value: number;
  unit: string;
  notes: string;
  observerName: string;
  observerUserId?: number;
  latitude?: number;
  longitude?: number;
  locationAccuracy?: number;
  photoEvidencePending?: boolean;
  flag: null;
  createdAt: string;
  syncState: ObservationSyncState;
  syncError?: string;
  submittedAt?: string;
  validationWarnings?: string[];
}

export interface ObservationDraft {
  stationId: string;
  elementId: number | null;
  sourceId: number | null;
  level: number;
  interval: number | null;
  observedAt: string;
  value: number | null;
  notes: string;
  latitude?: number;
  longitude?: number;
  locationAccuracy?: number;
}

export type ObservationFormValue = ObservationDraft;
