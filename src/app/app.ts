import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { AppBootstrapService } from './core/services/app-bootstrap.service';
import { NetworkStatusService } from './core/services/network-status.service';
import { SessionService } from './core/services/session.service';
import { SyncService } from './core/services/sync.service';
import { QcAlertService } from './core/services/qc-alert.service';
import { AppSettingsService } from './core/services/app-settings.service';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly appBootstrapService = inject(AppBootstrapService);
  private readonly networkStatusService = inject(NetworkStatusService);
  private readonly sessionService = inject(SessionService);
  private readonly syncService = inject(SyncService);
  private readonly qcAlertService = inject(QcAlertService);
  private readonly appSettingsService = inject(AppSettingsService);

  protected readonly isOnline = this.networkStatusService.isOnline;
  protected readonly session = this.sessionService.session;
  protected readonly settings = this.appSettingsService.settings;
  protected readonly qcAlertCount = computed(() => this.qcAlertService.alertCache().alerts.length);
  protected readonly pendingSyncCount = computed(() => this.syncService.pendingQueueItems().length);

  constructor() {
    void this.appBootstrapService.initialize();
  }
}
