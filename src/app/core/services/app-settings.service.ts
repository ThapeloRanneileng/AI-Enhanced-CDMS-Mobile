import { Injectable, signal } from '@angular/core';

import { mobileEnvironment } from '../config/mobile-environment';
import { AppSettings, StorageCounts } from '../models/settings.models';
import { IndexedDbService } from './indexed-db.service';

const defaultSettings: AppSettings = {
  key: 'app-settings',
  apiBaseUrl: mobileEnvironment.defaultApiBaseUrl,
  currentUserPlaceholder: 'LMS field observer',
  appVersion: 'MVP preview',
  buildLabel: 'AI-Enhanced CDMS Mobile',
  updatedAt: new Date().toISOString(),
};

@Injectable({ providedIn: 'root' })
export class AppSettingsService {
  readonly settings = signal<AppSettings>(defaultSettings);

  constructor(private readonly indexedDbService: IndexedDbService) {}

  async initialize(): Promise<void> {
    const storedSettings = await this.indexedDbService.getByKey<AppSettings>(
      'metadata',
      'app-settings',
    );

    if (storedSettings) {
      this.settings.set({
        ...defaultSettings,
        ...storedSettings,
      });
      return;
    }

    await this.persist(defaultSettings);
  }

  getApiBaseUrl(): string {
    return this.settings().apiBaseUrl.trim();
  }

  async updateApiBaseUrl(apiBaseUrl: string): Promise<void> {
    await this.persist({
      ...this.settings(),
      apiBaseUrl: apiBaseUrl.trim(),
      updatedAt: new Date().toISOString(),
    });
  }

  async updateLastSyncAt(lastSyncAt: string): Promise<void> {
    await this.persist({
      ...this.settings(),
      lastSyncAt,
      updatedAt: new Date().toISOString(),
    });
  }

  async getStorageCounts(): Promise<StorageCounts> {
    const [metadataRecords, observations, syncQueueItems, sessions] = await Promise.all([
      this.indexedDbService.count('metadata'),
      this.indexedDbService.count('observations'),
      this.indexedDbService.count('syncQueue'),
      this.indexedDbService.count('session'),
    ]);

    return { metadataRecords, observations, syncQueueItems, sessions };
  }

  private async persist(settings: AppSettings): Promise<void> {
    await this.indexedDbService.put('metadata', settings);
    this.settings.set(settings);
  }
}
