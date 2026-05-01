import { QcAlertService } from './qc-alert.service';

class IndexedDbServiceStub {
  readonly records = new Map<string, unknown>();

  async getByKey<T>(_storeName: string, key: string): Promise<T | undefined> {
    return this.records.get(key) as T | undefined;
  }

  async put<T extends { key: string }>(_storeName: string, value: T): Promise<void> {
    this.records.set(value.key, value);
  }
}

describe('QcAlertService', () => {
  it('initializes with local demo fallback alerts when no cache exists', async () => {
    const service = new QcAlertService(new IndexedDbServiceStub() as never, {
      isConfigured: () => false,
    } as never);

    await service.initialize();

    expect(service.alertCache().source).toBe('offline-cache');
    expect(service.alertCache().alerts.length).toBeGreaterThan(0);
  });

  it('refreshes and maps LMS AI/QC alerts from the backend adapter', async () => {
    const service = new QcAlertService(new IndexedDbServiceStub() as never, {
      isConfigured: () => true,
      fetchLmsQcAlerts: async () => [
        {
          id: 'alert-1',
          stationId: 'MSS001',
          stationName: 'Maseru Airport',
          elementId: 1,
          elementName: 'Temperature',
          observedAt: '2026-04-28T08:00:00.000Z',
          value: 42,
          unit: 'C',
          decision: 'suspect',
          severity: 'high',
          explanation: 'Outlier against LMS-trained model.',
          recommendedAction: 'Review source register.',
          modelName: 'LMS anomaly detector',
          createdAt: '2026-04-28T09:00:00.000Z',
        },
      ],
    } as never);

    const cache = await service.refreshAlerts();

    expect(cache.source).toBe('remote-api');
    expect(cache.alerts[0].source).toBe('lms-ai-qc-review');
    expect(cache.alerts[0].severity).toBe('high');
    expect(cache.alerts[0].recommendedAction).toBe('Review source register.');
  });
});
