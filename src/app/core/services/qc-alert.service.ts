import { Injectable, signal } from '@angular/core';

import { mapBackendQcAlertToAlert } from '../models/api-contract.models';
import { QcAlertCache, QcAlertReviewStatus } from '../models/qc-alert.models';
import { IndexedDbService } from './indexed-db.service';
import { MobileApiService } from './mobile-api.service';

const localDemoAlerts: QcAlertCache = {
  key: 'qc-alerts-cache',
  source: 'offline-cache',
  downloadedAt: new Date().toISOString(),
  alerts: [
    {
      id: 'demo-alert-1',
      stationId: 'MSS001',
      stationName: 'Maseru Airport',
      elementId: 1,
      elementName: 'Temperature',
      observedAt: new Date().toISOString(),
      value: 41.2,
      unit: 'C',
      decision: 'suspect',
      severity: 'high',
      explanation:
        'Offline cached alert: value is outside the cached temperature range and should be reviewed when the LMS AI/QC endpoint is reachable.',
      recommendedAction: 'Compare with the paper register and nearby stations before approving.',
      modelName: 'LMS-trained anomaly detector',
      confidence: 0.82,
      source: 'offline-cache',
      reviewStatus: 'new',
      createdAt: new Date().toISOString(),
    },
  ],
};

@Injectable({ providedIn: 'root' })
export class QcAlertService {
  readonly alertCache = signal<QcAlertCache>(localDemoAlerts);

  constructor(
    private readonly indexedDbService: IndexedDbService,
    private readonly mobileApiService: MobileApiService,
  ) {}

  async initialize(): Promise<void> {
    const storedAlerts = await this.indexedDbService.getByKey<QcAlertCache>(
      'metadata',
      'qc-alerts-cache',
    );

    if (storedAlerts) {
      this.alertCache.set({
        ...storedAlerts,
        source:
          (storedAlerts.source as string) === 'local-demo-fallback'
            ? 'offline-cache'
            : storedAlerts.source,
        alerts: storedAlerts.alerts.map((alert) => ({
          ...alert,
          source: (alert.source as string) === 'local-demo-fallback' ? 'offline-cache' : alert.source,
          reviewStatus: alert.reviewStatus ?? 'new',
        })),
      });
      return;
    }

    await this.persist(localDemoAlerts);
  }

  async refreshAlerts(): Promise<QcAlertCache> {
    if (!this.mobileApiService.isConfigured()) {
      await this.persist({
        ...localDemoAlerts,
        downloadedAt: new Date().toISOString(),
      });
      return this.alertCache();
    }

    const alerts = await this.mobileApiService.fetchLmsQcAlerts();
    const cache: QcAlertCache = {
      key: 'qc-alerts-cache',
      source: 'remote-api',
      downloadedAt: new Date().toISOString(),
      alerts: alerts.map(mapBackendQcAlertToAlert),
    };

    await this.persist(cache);
    return cache;
  }

  async clearCachedAlerts(): Promise<void> {
    await this.persist({
      ...localDemoAlerts,
      downloadedAt: new Date().toISOString(),
    });
  }

  async updateAlertReviewStatus(alertId: string, reviewStatus: QcAlertReviewStatus): Promise<void> {
    const cache = this.alertCache();
    const updatedCache: QcAlertCache = {
      ...cache,
      alerts: cache.alerts.map((alert) =>
        alert.id === alertId
          ? {
              ...alert,
              reviewStatus,
              reviewedAt: new Date().toISOString(),
            }
          : alert,
      ),
    };

    await this.persist(updatedCache);
  }

  private async persist(cache: QcAlertCache): Promise<void> {
    await this.indexedDbService.put('metadata', cache);
    this.alertCache.set(cache);
  }
}
