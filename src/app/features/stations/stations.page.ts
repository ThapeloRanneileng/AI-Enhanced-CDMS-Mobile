import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { StationOption } from '../../core/models/metadata.models';
import { MetadataCacheService } from '../../core/services/metadata-cache.service';
import { MobileApiService } from '../../core/services/mobile-api.service';
import { NetworkStatusService } from '../../core/services/network-status.service';
import { SessionService } from '../../core/services/session.service';

@Component({
  selector: 'app-stations-page',
  imports: [CommonModule, DatePipe, FormsModule],
  templateUrl: './stations.page.html',
  styleUrl: './stations.page.scss',
})
export class StationsPage {
  private readonly metadataCacheService = inject(MetadataCacheService);
  private readonly mobileApiService = inject(MobileApiService);
  private readonly networkStatusService = inject(NetworkStatusService);
  private readonly sessionService = inject(SessionService);

  protected readonly metadata = this.metadataCacheService.metadata;
  protected readonly session = this.sessionService.session;
  protected readonly isOnline = this.networkStatusService.isOnline;
  protected readonly searchTerm = signal('');
  protected readonly selectedStationId = signal<string | null>(null);
  protected readonly refreshMessage = signal('Cached station metadata is available offline.');
  protected readonly refreshing = signal(false);
  protected readonly connectionMessage = computed(() =>
    this.isOnline()
      ? 'Online: backend metadata can be refreshed from stations, elements, and source specifications.'
      : 'Offline: showing cached metadata. Refresh is available when connectivity returns.',
  );
  protected readonly filteredStations = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();

    if (!term) {
      return this.metadata().stations;
    }

    return this.metadata().stations.filter((station) =>
      [station.code, station.name, station.region, station.status ?? '']
        .join(' ')
        .toLowerCase()
        .includes(term),
    );
  });
  protected readonly selectedStation = computed<StationOption | undefined>(() => {
    const selectedId = this.selectedStationId() ?? this.filteredStations()[0]?.id;
    return this.metadata().stations.find((station) => station.id === selectedId);
  });

  protected selectStation(stationId: string): void {
    this.selectedStationId.set(stationId);
  }

  protected updateSearchTerm(value: string): void {
    this.searchTerm.set(value);
  }

  protected async refreshMetadata(): Promise<void> {
    if (!this.isOnline()) {
      this.refreshMessage.set('Device is offline. Cached station metadata remains available.');
      return;
    }

    this.refreshing.set(true);
    try {
      await this.metadataCacheService.refreshMetadata();
      this.refreshMessage.set('Backend metadata refreshed from stations, elements, and source specifications.');
    } catch (error) {
      this.refreshMessage.set(this.mobileApiService.getErrorMessage(error));
    } finally {
      this.refreshing.set(false);
    }
  }

  protected metadataSourceLabel(): string {
    return this.metadataCacheService.getMetadataSourceLabel();
  }

  protected isOfflineDemoMetadataActive(): boolean {
    return this.metadataCacheService.isOfflineDemoMetadataActive();
  }

  protected metadataError(): string {
    return this.metadata().lastError ?? 'No metadata sync errors recorded.';
  }
}
