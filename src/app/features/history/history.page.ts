import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { ObservationStoreService } from '../../core/services/observation-store.service';

@Component({
  selector: 'app-history-page',
  imports: [CommonModule, DatePipe, FormsModule],
  templateUrl: './history.page.html',
  styleUrl: './history.page.scss',
})
export class HistoryPage {
  private readonly observationStoreService = inject(ObservationStoreService);

  protected readonly observations = this.observationStoreService.observations;
  protected readonly filter = signal<'all' | 'synced' | 'pending_sync' | 'sync_failed'>('all');
  protected readonly filteredObservations = computed(() => {
    const filter = this.filter();
    if (filter === 'all') {
      return this.observations();
    }

    return this.observations().filter((item) => item.syncState === filter);
  });

  protected updateFilter(value: 'all' | 'synced' | 'pending_sync' | 'sync_failed'): void {
    this.filter.set(value);
  }
}
