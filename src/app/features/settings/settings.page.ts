import { CommonModule, DatePipe } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { StorageCounts } from '../../core/models/settings.models';
import { AppSettingsService } from '../../core/services/app-settings.service';
import { MetadataCacheService } from '../../core/services/metadata-cache.service';
import { MobileApiService } from '../../core/services/mobile-api.service';
import { NetworkStatusService } from '../../core/services/network-status.service';
import { ObservationStoreService } from '../../core/services/observation-store.service';
import { QcAlertService } from '../../core/services/qc-alert.service';
import { SessionService } from '../../core/services/session.service';
import { SyncService } from '../../core/services/sync.service';

@Component({
  selector: 'app-settings-page',
  imports: [CommonModule, DatePipe, FormsModule],
  templateUrl: './settings.page.html',
  styleUrl: './settings.page.scss',
})
export class SettingsPage {
  private readonly appSettingsService = inject(AppSettingsService);
  private readonly metadataCacheService = inject(MetadataCacheService);
  private readonly mobileApiService = inject(MobileApiService);
  private readonly networkStatusService = inject(NetworkStatusService);
  private readonly observationStoreService = inject(ObservationStoreService);
  private readonly qcAlertService = inject(QcAlertService);
  private readonly sessionService = inject(SessionService);
  private readonly syncService = inject(SyncService);

  protected readonly settings = this.appSettingsService.settings;
  protected readonly metadata = this.metadataCacheService.metadata;
  protected readonly session = this.sessionService.session;
  protected readonly isOnline = this.networkStatusService.isOnline;
  protected readonly draftApiBaseUrl = signal(this.settings().apiBaseUrl);
  protected readonly credentials = signal({ email: '', password: '' });
  protected readonly draftEdited = signal(false);
  protected readonly message = signal('Settings are stored locally in IndexedDB.');
  protected readonly signingIn = signal(false);
  protected readonly testingConnection = signal(false);
  protected readonly storageCounts = signal<StorageCounts>({
    metadataRecords: 0,
    observations: 0,
    syncQueueItems: 0,
    sessions: 0,
  });

  constructor() {
    effect(() => {
      if (!this.draftEdited()) {
        this.draftApiBaseUrl.set(this.settings().apiBaseUrl);
      }
    });
    void this.refreshStorageCounts();
  }

  protected updateApiBaseUrl(value: string): void {
    this.draftEdited.set(true);
    this.draftApiBaseUrl.set(value);
  }

  protected async saveApiBaseUrl(): Promise<void> {
    await this.appSettingsService.updateApiBaseUrl(this.draftApiBaseUrl());
    this.draftEdited.set(false);
    this.draftApiBaseUrl.set(this.settings().apiBaseUrl);
    this.message.set('API base URL saved locally.');
  }

  protected async testConnection(): Promise<void> {
    if (!this.isOnline()) {
      this.message.set('Device is offline. Connection test can run when connectivity returns.');
      return;
    }

    this.testingConnection.set(true);
    try {
      const result = await this.mobileApiService.testConnection();
      this.message.set(result.message);
    } catch (error) {
      this.message.set(this.mobileApiService.getErrorMessage(error));
    } finally {
      this.testingConnection.set(false);
    }
  }

  protected updateCredential(field: 'email' | 'password', value: string): void {
    this.credentials.update((current) => ({ ...current, [field]: value }));
  }

  protected async login(): Promise<void> {
    if (!this.isOnline()) {
      this.message.set('Device is offline. Backend sign-in can run when connectivity returns.');
      return;
    }

    this.signingIn.set(true);
    try {
      await this.sessionService.login(this.credentials());
      await this.metadataCacheService.refreshMetadata();
      this.message.set('Authenticated backend session and refreshed backend metadata.');
      this.credentials.set({ email: '', password: '' });
    } catch (error) {
      this.message.set(this.mobileApiService.getErrorMessage(error));
    } finally {
      this.signingIn.set(false);
    }
  }

  protected async logout(): Promise<void> {
    await this.sessionService.logout();
    this.message.set('Session cleared. The app remains available in Offline field mode.');
  }

  protected async clearCache(): Promise<void> {
    if (
      !window.confirm(
        'Clear metadata, observations, sync queue, cached alerts, and local session from this device?',
      )
    ) {
      return;
    }

    await this.metadataCacheService.clearCachedMetadata();
    await this.qcAlertService.clearCachedAlerts();
    await this.observationStoreService.clearLocalObservations();
    await this.syncService.clearQueue();
    await this.sessionService.logout();
    await this.refreshStorageCounts();
    this.message.set('Local cache cleared. Sign in and refresh metadata to load backend station data.');
  }

  protected async refreshStorageCounts(): Promise<void> {
    this.storageCounts.set(await this.appSettingsService.getStorageCounts());
  }

  protected metadataSourceLabel(): string {
    return this.metadataCacheService.getMetadataSourceLabel();
  }

  protected isOfflineDemoMetadataActive(): boolean {
    return this.metadataCacheService.isOfflineDemoMetadataActive();
  }
}
