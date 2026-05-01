import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { MobileApiService } from '../../core/services/mobile-api.service';
import { MetadataCacheService } from '../../core/services/metadata-cache.service';
import { ObservationStoreService } from '../../core/services/observation-store.service';
import { SessionService } from '../../core/services/session.service';
import { SyncService } from '../../core/services/sync.service';
import { QcAlertService } from '../../core/services/qc-alert.service';
import { NetworkStatusService } from '../../core/services/network-status.service';
import { AppSettingsService } from '../../core/services/app-settings.service';

@Component({
  selector: 'app-dashboard-page',
  imports: [CommonModule, FormsModule, RouterLink, DatePipe],
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage {
  private readonly metadataCacheService = inject(MetadataCacheService);
  private readonly observationStoreService = inject(ObservationStoreService);
  private readonly sessionService = inject(SessionService);
  private readonly syncService = inject(SyncService);
  private readonly mobileApiService = inject(MobileApiService);
  private readonly qcAlertService = inject(QcAlertService);
  private readonly networkStatusService = inject(NetworkStatusService);
  private readonly appSettingsService = inject(AppSettingsService);

  protected readonly metadata = this.metadataCacheService.metadata;
  protected readonly observations = this.observationStoreService.observations;
  protected readonly session = this.sessionService.session;
  protected readonly syncQueue = this.syncService.syncQueue;
  protected readonly alertCache = this.qcAlertService.alertCache;
  protected readonly isOnline = this.networkStatusService.isOnline;
  protected readonly settings = this.appSettingsService.settings;
  protected readonly expectedIntegrationPoints = this.mobileApiService.getExpectedIntegrationPoints();
  protected readonly authMessage = signal('Sign in to the backend to refresh real metadata and sync observations.');
  protected readonly credentials = signal({ email: '', password: '' });
  protected readonly queuedObservationCount = computed(
    () =>
      this.observations().filter(
        (item) => item.syncState === 'pending_sync' || item.syncState === 'sync_failed',
      ).length,
  );
  protected readonly backendConnectionLabel = computed(() => {
    if (!this.isOnline()) {
      return 'Offline field mode';
    }

    if (!this.session().isAuthenticated) {
      return 'Online, sign-in required';
    }

    return 'Authenticated backend session';
  });
  protected readonly metadataStatusLabel = computed(() =>
    this.metadata().source === 'remote-api'
      ? `${this.metadata().stations.length} stations, ${this.metadata().elements.length} elements, ${this.metadata().sources.length} sources`
      : 'Metadata cache pending first backend sync',
  );
  protected readonly aiStatusLabel = computed(() =>
    this.session().isAuthenticated
      ? 'AI/QC endpoints configured for backend session'
      : 'Sign in to review AI/QC responses from the backend',
  );
  protected readonly todaysObservationCount = computed(() => {
    const today = new Date().toISOString().slice(0, 10);
    return this.observations().filter((item) => item.observedAt.startsWith(today)).length;
  });

  protected updateCredential(field: 'email' | 'password', value: string): void {
    this.credentials.update((current) => ({ ...current, [field]: value }));
  }

  protected async login(): Promise<void> {
    try {
      await this.sessionService.login(this.credentials());
      await this.metadataCacheService.refreshMetadata();
      this.authMessage.set('Authenticated backend session. Real station and element metadata downloaded from the backend.');
      this.credentials.set({ email: '', password: '' });
    } catch (error) {
      this.authMessage.set(this.mobileApiService.getErrorMessage(error));
    }
  }

  protected async logout(): Promise<void> {
    await this.sessionService.logout();
    this.authMessage.set('Local session cleared. Cached metadata and queued observations are still available offline.');
  }

  protected metadataSourceLabel(): string {
    return this.metadataCacheService.getMetadataSourceLabel();
  }

  protected isOfflineDemoMetadataActive(): boolean {
    return this.metadataCacheService.isOfflineDemoMetadataActive();
  }
}
