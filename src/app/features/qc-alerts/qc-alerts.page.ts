import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';

import { MobileApiService } from '../../core/services/mobile-api.service';
import { NetworkStatusService } from '../../core/services/network-status.service';
import { QcAlertService } from '../../core/services/qc-alert.service';
import { QcAlertReviewStatus } from '../../core/models/qc-alert.models';

@Component({
  selector: 'app-qc-alerts-page',
  imports: [CommonModule, DatePipe],
  templateUrl: './qc-alerts.page.html',
  styleUrl: './qc-alerts.page.scss',
})
export class QcAlertsPage {
  private readonly qcAlertService = inject(QcAlertService);
  private readonly mobileApiService = inject(MobileApiService);
  private readonly networkStatusService = inject(NetworkStatusService);

  protected readonly cache = this.qcAlertService.alertCache;
  protected readonly isOnline = this.networkStatusService.isOnline;
  protected readonly refreshing = signal(false);
  protected readonly message = signal('Latest cached LMS AI/QC alerts are available offline.');
  protected readonly connectionMessage = computed(() =>
    this.isOnline()
      ? 'Online: refresh will request the configured LMS AI/QC review endpoint.'
      : 'Offline: showing cached AI/QC alerts. Refresh is available when connectivity returns.',
  );
  protected readonly highSeverityCount = computed(
    () =>
      this.cache().alerts.filter(
        (alert) => alert.severity === 'high' || alert.severity === 'critical',
      ).length,
  );

  protected async refreshAlerts(): Promise<void> {
    if (!this.isOnline()) {
      this.message.set('Device is offline. Cached LMS AI/QC alerts remain available.');
      return;
    }

    this.refreshing.set(true);
    try {
      await this.qcAlertService.refreshAlerts();
      this.message.set('LMS AI/QC review alerts refreshed from the backend.');
    } catch (error) {
      this.message.set(this.mobileApiService.getErrorMessage(error));
    } finally {
      this.refreshing.set(false);
    }
  }

  protected async setReviewStatus(alertId: string, status: QcAlertReviewStatus): Promise<void> {
    await this.qcAlertService.updateAlertReviewStatus(alertId, status);
    this.message.set('Review action saved locally and will remain available offline.');
  }

  protected sourceLabel(source: string): string {
    return source === 'lms-ai-qc-review' ? 'Backend LMS AI/QC' : 'Offline cached alert';
  }
}
