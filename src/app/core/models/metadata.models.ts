export interface Station {
  id: string;
  name: string;
  code: string;
  region: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  elevation?: number;
  stationObsProcessingMethod?: string;
  status?: string;
  comment?: string;
}

export interface Element {
  id: number;
  name: string;
  code: string;
  unit: string;
  entryScaleFactor?: number;
  description?: string;
  minValue?: number;
  maxValue?: number;
  typeId?: number;
}

export type StationOption = Station;
export type ElementOption = Element;

export interface SourceOption {
  id: number;
  name: string;
  description?: string;
  sourceType: string;
  interval: number;
  elementIds: number[];
  hours: number[];
  parameters?: {
    hours?: number[];
  };
  utcOffset: number;
  allowMissingValue?: boolean;
  disabled?: boolean;
}

export interface ObservationMetadataCache {
  key: 'observation-metadata';
  source: 'bootstrap-empty' | 'remote-api';
  downloadedAt: string;
  loadedFromCache?: boolean;
  lastSyncAttemptAt?: string;
  lastSuccessfulSyncAt?: string;
  lastError?: string;
  stations: StationOption[];
  elements: ElementOption[];
  sources: SourceOption[];
}
