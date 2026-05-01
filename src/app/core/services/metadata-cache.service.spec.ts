import { MetadataCacheService } from './metadata-cache.service';

class IndexedDbServiceStub {
  readonly records = new Map<string, unknown>();

  async getByKey<T>(_storeName: string, key: string): Promise<T | undefined> {
    return this.records.get(key) as T | undefined;
  }

  async put<T extends { key: string }>(_storeName: string, value: T): Promise<void> {
    this.records.set(value.key, value);
  }
}

describe('MetadataCacheService', () => {
  it('labels fallback metadata as pending first backend sync', async () => {
    const service = new MetadataCacheService(new IndexedDbServiceStub() as never, {
      isConfigured: () => false,
    } as never);

    await service.initialize();

    expect(service.getMetadataSourceLabel()).toBe('Offline cache pending first backend sync');
    expect(service.isOfflineDemoMetadataActive()).toBe(true);
  });

  it('refreshes and maps real backend metadata shapes', async () => {
    const service = new MetadataCacheService(new IndexedDbServiceStub() as never, {
      isConfigured: () => true,
      fetchStations: async () => [
        {
          id: 'LESBUT01',
          name: 'BUTHA-BUTHE',
          description: 'LMS synoptic station',
          stationObsProcessingMethod: 'manual',
          status: 'operational',
          comment: 'Northern district station',
        },
      ],
      fetchElements: async () => [
        {
          id: 1,
          abbreviation: 'RF',
          name: 'Rainfall',
          units: 'mm',
          entryScaleFactor: 1,
          description: 'Daily rainfall total',
        },
      ],
      fetchSourceSpecifications: async () => [
        {
          id: 3,
          name: 'Daily Data Form',
          description: 'Daily climate observations',
          sourceType: 'form',
          utcOffset: 2,
          allowMissingValue: true,
          parameters: {
            interval: 1440,
            hours: [8],
            elementIds: [1],
          },
          disabled: false,
        },
      ],
    } as never);

    const cache = await service.refreshMetadata();

    expect(cache.source).toBe('remote-api');
    expect(service.getMetadataSourceLabel(cache)).toBe('Backend metadata');
    expect(cache.stations[0]).toEqual(
      expect.objectContaining({
        id: 'LESBUT01',
        name: 'BUTHA-BUTHE',
        description: 'LMS synoptic station',
        stationObsProcessingMethod: 'manual',
        status: 'operational',
        comment: 'Northern district station',
      }),
    );
    expect(cache.elements[0]).toEqual(
      expect.objectContaining({
        id: 1,
        code: 'RF',
        name: 'Rainfall',
        unit: 'mm',
        entryScaleFactor: 1,
        description: 'Daily rainfall total',
      }),
    );
    expect(cache.sources[0]).toEqual(
      expect.objectContaining({
        id: 3,
        name: 'Daily Data Form',
        description: 'Daily climate observations',
        sourceType: 'form',
        utcOffset: 2,
        allowMissingValue: true,
        interval: 1440,
        hours: [8],
        elementIds: [1],
      }),
    );
  });

  it('labels stored backend metadata as cached backend metadata after initialization', async () => {
    const indexedDbService = new IndexedDbServiceStub();
    indexedDbService.records.set('observation-metadata', {
      key: 'observation-metadata',
      source: 'remote-api',
      downloadedAt: '2026-04-28T08:00:00.000Z',
      stations: [],
      elements: [],
      sources: [],
    });
    const service = new MetadataCacheService(indexedDbService as never, {} as never);

    await service.initialize();

    expect(service.getMetadataSourceLabel()).toBe('Cached backend metadata');
    expect(service.isOfflineDemoMetadataActive()).toBe(false);
  });
});
