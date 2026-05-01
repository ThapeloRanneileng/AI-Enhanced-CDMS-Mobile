import { Injectable } from '@angular/core';

import { MetadataCacheService } from './metadata-cache.service';
import { NetworkStatusService } from './network-status.service';
import { ObservationStoreService } from './observation-store.service';
import { SessionService } from './session.service';
import { SyncService } from './sync.service';
import { AppSettingsService } from './app-settings.service';
import { QcAlertService } from './qc-alert.service';

@Injectable({ providedIn: 'root' })
export class AppBootstrapService {
  private initialized = false;

  constructor(
    private readonly metadataCacheService: MetadataCacheService,
    private readonly networkStatusService: NetworkStatusService,
    private readonly observationStoreService: ObservationStoreService,
    private readonly appSettingsService: AppSettingsService,
    private readonly qcAlertService: QcAlertService,
    private readonly sessionService: SessionService,
    private readonly syncService: SyncService,
  ) {}

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    this.initialized = true;

    await this.appSettingsService.initialize();
    await this.sessionService.initialize();
    await this.metadataCacheService.initialize();
    await this.qcAlertService.initialize();
    await this.observationStoreService.initialize();
    await this.syncService.initialize();

    if (this.networkStatusService.isOnline() && this.sessionService.session().isAuthenticated) {
      try {
        await this.metadataCacheService.refreshMetadata();
      } catch (error) {
        if ((error as { status?: number })?.status === 403) {
          await this.sessionService.markUnauthenticated();
        }
        // Keep boot resilient and fall back to cached metadata.
      }
    }
  }
}
