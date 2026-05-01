import { Injectable, signal } from '@angular/core';

import { ObservationFormValue, ObservationRecord } from '../models/observation.models';
import { normalizeObservedAt } from '../utils/observation-time.utils';
import { IndexedDbService } from './indexed-db.service';
import { MetadataCacheService } from './metadata-cache.service';
import { SessionService } from './session.service';

@Injectable({ providedIn: 'root' })
export class ObservationStoreService {
  readonly observations = signal<ObservationRecord[]>([]);

  constructor(
    private readonly indexedDbService: IndexedDbService,
    private readonly metadataCacheService: MetadataCacheService,
    private readonly sessionService: SessionService,
  ) {}

  async initialize(): Promise<void> {
    const observations = await this.indexedDbService.getAll<ObservationRecord>('observations');
    this.observations.set(this.sortDescending(observations));
  }

  async createObservation(
    formValue: ObservationFormValue,
    options?: {
      syncState?: ObservationRecord['syncState'];
      syncError?: string;
      validationWarnings?: string[];
    },
  ): Promise<ObservationRecord> {
    const metadata = this.metadataCacheService.metadata();
    const station = metadata.stations.find((item) => item.id === formValue.stationId);
    const element = metadata.elements.find((item) => item.id === formValue.elementId);
    const source = metadata.sources.find((item) => item.id === formValue.sourceId);
    const interval = formValue.interval ?? source?.interval;
    const session = this.sessionService.session();

    if (!station || !element || !source || !interval || formValue.value === null) {
      throw new Error('Observation metadata is incomplete.');
    }

    const normalizedObservedAt = normalizeObservedAt(formValue.observedAt, {
      source,
      interval,
    });

    const compositeKey = buildObservationCompositeKey({
      stationId: station.id,
      elementId: element.id,
      sourceId: source.id,
      level: formValue.level,
      interval,
      observedAt: normalizedObservedAt,
    });

    if (this.observations().some((item) => item.compositeKey === compositeKey)) {
      throw new Error('This observation already exists in local history.');
    }

    const record: ObservationRecord = {
      id: crypto.randomUUID(),
      compositeKey,
      stationId: station.id,
      stationName: station.name,
      elementId: element.id,
      elementCode: element.code,
      elementName: element.name,
      observedAt: normalizedObservedAt,
      sourceId: source.id,
      sourceName: source.name,
      sourceType: source.sourceType,
      sourceUtcOffset: source.utcOffset,
      level: formValue.level,
      interval,
      value: formValue.value,
      unit: element.unit,
      notes: formValue.notes.trim(),
      observerName: session.userName,
      observerUserId: session.userId,
      latitude: formValue.latitude,
      longitude: formValue.longitude,
      locationAccuracy: formValue.locationAccuracy,
      photoEvidencePending: false,
      flag: null,
      createdAt: new Date().toISOString(),
      syncState: options?.syncState ?? 'saved_offline',
      syncError: options?.syncError,
      validationWarnings: options?.validationWarnings ?? [],
    };

    await this.indexedDbService.put('observations', record);
    this.observations.update((items) => this.sortDescending([record, ...items]));
    return record;
  }

  async updateSyncState(
    observationId: string,
    syncState: ObservationRecord['syncState'],
    syncError?: string,
  ): Promise<void> {
    const observation = this.observations().find((item) => item.id === observationId);

    if (!observation) {
      return;
    }

    const updatedRecord: ObservationRecord = {
      ...observation,
      syncState,
      syncError,
      submittedAt: syncState === 'synced' ? new Date().toISOString() : observation.submittedAt,
    };

    await this.indexedDbService.put('observations', updatedRecord);
    this.observations.update((items) =>
      this.sortDescending(items.map((item) => (item.id === observationId ? updatedRecord : item))),
    );
  }

  async clearLocalObservations(): Promise<void> {
    await this.indexedDbService.clear('observations');
    this.observations.set([]);
  }

  private sortDescending(observations: ObservationRecord[]): ObservationRecord[] {
    return [...observations].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  }
}

export function buildObservationCompositeKey(input: {
  stationId: string;
  elementId: number;
  sourceId: number;
  level: number;
  interval: number;
  observedAt: string;
}): string {
  return [
    input.stationId,
    input.elementId,
    input.sourceId,
    input.level,
    input.interval,
    input.observedAt,
  ].join('|');
}
