import { Injectable, signal } from '@angular/core';

import {
  mapBackendElementToOption,
  mapBackendSourceToOption,
  mapBackendStationToOption,
} from '../models/api-contract.models';
import { ObservationMetadataCache } from '../models/metadata.models';
import { IndexedDbService } from './indexed-db.service';
import { MobileApiService } from './mobile-api.service';

const emptyMetadata: ObservationMetadataCache = {
  key: 'observation-metadata',
  source: 'bootstrap-empty',
  downloadedAt: new Date().toISOString(),
  loadedFromCache: false,
  stations: [],
  elements: [],
  sources: [],
};

@Injectable({ providedIn: 'root' })
export class MetadataCacheService {
  readonly metadata = signal<ObservationMetadataCache>(emptyMetadata);

  constructor(
    private readonly indexedDbService: IndexedDbService,
    private readonly mobileApiService: MobileApiService,
  ) {}

  async initialize(): Promise<void> {
    const storedMetadata = await this.indexedDbService.getByKey<ObservationMetadataCache>(
      'metadata',
      'observation-metadata',
    );

    if (storedMetadata) {
      this.metadata.set({
        ...storedMetadata,
        source:
          (storedMetadata.source as string) === 'remote-api' ? 'remote-api' : 'bootstrap-empty',
        loadedFromCache: storedMetadata.source === 'remote-api',
        sources: storedMetadata.sources?.length
          ? storedMetadata.sources.map((source) => ({
              ...source,
              elementIds: source.elementIds ?? [],
              hours: source.hours ?? [],
              parameters: source.parameters
                ? {
                    ...source.parameters,
                    hours: source.parameters.hours ?? [],
                  }
                : undefined,
              utcOffset: source.utcOffset ?? 0,
            }))
          : [],
        stations: storedMetadata.stations ?? [],
        elements: storedMetadata.elements ?? [],
        lastError: storedMetadata.lastError,
      });
      return;
    }

    await this.persist(emptyMetadata);
  }

  async refreshMetadata(): Promise<ObservationMetadataCache> {
    const startedAt = new Date().toISOString();

    if (!this.mobileApiService.isConfigured()) {
      const cache = {
        ...this.metadata(),
        source: this.metadata().source,
        lastSyncAttemptAt: startedAt,
        lastError: 'Backend API base URL is not configured.',
      } satisfies ObservationMetadataCache;
      await this.persist(cache);
      return cache;
    }

    try {
      const [stations, elements, sources] = await Promise.all([
        this.mobileApiService.fetchStations(),
        this.mobileApiService.fetchElements(),
        this.mobileApiService.fetchSourceSpecifications(),
      ]);

      const cache: ObservationMetadataCache = {
        key: 'observation-metadata',
        source: 'remote-api',
        downloadedAt: new Date().toISOString(),
        loadedFromCache: false,
        lastSyncAttemptAt: startedAt,
        lastSuccessfulSyncAt: new Date().toISOString(),
        lastError: undefined,
        stations: stations.map(mapBackendStationToOption),
        elements: elements.map(mapBackendElementToOption),
        sources: sources
          .map(mapBackendSourceToOption)
          .filter((source) => source.sourceType === 'form' && !source.disabled),
      };

      await this.persist(cache);
      return cache;
    } catch (error) {
      const cache: ObservationMetadataCache = {
        ...this.metadata(),
        loadedFromCache: this.metadata().source === 'remote-api',
        lastSyncAttemptAt: startedAt,
        lastError: this.mobileApiService.getErrorMessage(error),
      };
      await this.persist(cache);
      throw error;
    }
  }

  private async persist(cache: ObservationMetadataCache): Promise<void> {
    await this.indexedDbService.put('metadata', cache);
    this.metadata.set(cache);
  }

  async clearCachedMetadata(): Promise<void> {
    await this.persist({
      ...emptyMetadata,
      downloadedAt: new Date().toISOString(),
      loadedFromCache: false,
    });
  }

  getMetadataSourceLabel(cache = this.metadata()): string {
    if (cache.source === 'remote-api') {
      return cache.loadedFromCache ? 'Cached backend metadata' : 'Backend metadata';
    }

    return 'Offline cache pending first backend sync';
  }

  isOfflineDemoMetadataActive(cache = this.metadata()): boolean {
    return cache.source !== 'remote-api';
  }
}
