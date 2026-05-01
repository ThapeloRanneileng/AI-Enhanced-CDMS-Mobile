import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { MobileApiService } from '../../core/services/mobile-api.service';
import { ObservationStoreService } from '../../core/services/observation-store.service';
import { QcAlertService } from '../../core/services/qc-alert.service';
import { SyncService } from '../../core/services/sync.service';
import { AppSettingsService } from '../../core/services/app-settings.service';

@Component({
  selector: 'app-reports-page',
  imports: [CommonModule, DatePipe, RouterLink],
  templateUrl: './reports.page.html',
  styleUrl: './reports.page.scss',
})
export class ReportsPage {
  private readonly observationStoreService = inject(ObservationStoreService);
  private readonly syncService = inject(SyncService);
  private readonly qcAlertService = inject(QcAlertService);
  private readonly mobileApiService = inject(MobileApiService);
  private readonly appSettingsService = inject(AppSettingsService);

  protected readonly observations = this.observationStoreService.observations;
  protected readonly syncQueue = this.syncService.syncQueue;
  protected readonly alertCache = this.qcAlertService.alertCache;
  protected readonly settings = this.appSettingsService.settings;
  protected readonly backendMessage = signal('Backend status has not been refreshed in this session.');
  protected readonly refreshing = signal(false);
  protected readonly todaysObservations = computed(() => {
    const today = new Date().toISOString().slice(0, 10);
    return this.observations().filter((observation) => observation.observedAt.startsWith(today));
  });
  protected readonly pendingCount = computed(
    () => this.syncQueue().filter((item) => item.status === 'pending').length,
  );
  protected readonly failedCount = computed(
    () => this.syncQueue().filter((item) => item.status === 'failed').length,
  );
  protected readonly syncedTodayCount = computed(() => {
    const today = new Date().toISOString().slice(0, 10);
    return this.syncQueue().filter(
      (item) => item.status === 'synced' && item.updatedAt.startsWith(today),
    ).length;
  });
  protected readonly alertsBySeverity = computed(() => {
    const counts = { critical: 0, high: 0, medium: 0, low: 0 };

    for (const alert of this.alertCache().alerts) {
      counts[alert.severity] += 1;
    }

    return counts;
  });

  protected async refreshBackendStatus(): Promise<void> {
    this.refreshing.set(true);
    try {
      const status = await this.mobileApiService.fetchReportsStatus();
      this.backendMessage.set(
        `Backend status: ${status.status ?? 'available'} · today ${status.observationsToday ?? 'n/a'} · reviews ${status.pendingReviews ?? 'n/a'}`,
      );
    } catch (error) {
      this.backendMessage.set(this.mobileApiService.getErrorMessage(error));
    } finally {
      this.refreshing.set(false);
    }
  }

  protected statusLabel(status: string): string {
    return status.replace('_', ' ').toUpperCase();
  }
}
