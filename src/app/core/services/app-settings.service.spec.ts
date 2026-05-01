import { AppSettings } from '../models/settings.models';
import { AppSettingsService } from './app-settings.service';

class IndexedDbServiceStub {
  readonly records = new Map<string, unknown>();
  readonly counts = new Map<string, number>([
    ['metadata', 2],
    ['observations', 3],
    ['syncQueue', 4],
    ['session', 1],
  ]);

  async getByKey<T>(_storeName: string, key: string): Promise<T | undefined> {
    return this.records.get(key) as T | undefined;
  }

  async put<T extends { key: string }>(_storeName: string, value: T): Promise<void> {
    this.records.set(value.key, value);
  }

  async count(storeName: string): Promise<number> {
    return this.counts.get(storeName) ?? 0;
  }
}

describe('AppSettingsService', () => {
  it('persists default settings when no stored settings exist', async () => {
    const indexedDbService = new IndexedDbServiceStub();
    const service = new AppSettingsService(indexedDbService as never);

    await service.initialize();

    expect(service.settings().key).toBe('app-settings');
    expect(service.settings().apiBaseUrl).toContain('http://localhost:3000');
    expect(indexedDbService.records.has('app-settings')).toBe(true);
  });

  it('loads stored settings and trims updated API base URLs', async () => {
    const indexedDbService = new IndexedDbServiceStub();
    indexedDbService.records.set('app-settings', {
      key: 'app-settings',
      apiBaseUrl: 'https://cdms.example/api',
      currentUserPlaceholder: 'Supervisor',
      appVersion: 'MVP preview',
      buildLabel: 'AI-Enhanced CDMS Mobile',
      updatedAt: '2026-04-28T00:00:00.000Z',
    } satisfies AppSettings);
    const service = new AppSettingsService(indexedDbService as never);

    await service.initialize();
    await service.updateApiBaseUrl('  https://mobile.example/api  ');

    expect(service.getApiBaseUrl()).toBe('https://mobile.example/api');
  });

  it('returns storage counts from the IndexedDB adapter', async () => {
    const service = new AppSettingsService(new IndexedDbServiceStub() as never);

    const counts = await service.getStorageCounts();

    expect(counts).toEqual({
      metadataRecords: 2,
      observations: 3,
      syncQueueItems: 4,
      sessions: 1,
    });
  });
});
