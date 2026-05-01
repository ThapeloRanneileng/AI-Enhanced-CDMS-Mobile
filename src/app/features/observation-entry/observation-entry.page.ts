import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { mobileEnvironment } from '../../core/config/mobile-environment';
import { SourceOption } from '../../core/models/metadata.models';
import { ElementOption } from '../../core/models/metadata.models';
import { ObservationFormValue, ObservationRecord } from '../../core/models/observation.models';
import { MetadataCacheService } from '../../core/services/metadata-cache.service';
import { MobileApiService } from '../../core/services/mobile-api.service';
import { NetworkStatusService } from '../../core/services/network-status.service';
import { ObservationStoreService } from '../../core/services/observation-store.service';
import { SessionService } from '../../core/services/session.service';
import { SyncService } from '../../core/services/sync.service';
import { getSourceAllowedHours, normalizeObservedAt } from '../../core/utils/observation-time.utils';

function buildInitialFormValue(source?: SourceOption): ObservationFormValue {
  return {
    stationId: '',
    elementId: null,
    sourceId: source?.id ?? mobileEnvironment.defaultObservationSourceId,
    level: mobileEnvironment.defaultObservationLevel,
    interval: source?.interval ?? mobileEnvironment.defaultObservationInterval,
    observedAt: new Date().toISOString().slice(0, 16),
    value: null,
    notes: '',
  };
}

const preferredDefaultSourceNames = [
  'Daily Data Form',
  'Hourly Data Form',
  'LMS Historical Daily CSV',
  'AWS Daily Form',
];

export function getMatchingElementsForSource(
  source: SourceOption | undefined,
  elements: ElementOption[],
): ElementOption[] {
  if (!source?.elementIds.length) {
    return elements;
  }

  return elements.filter((element) => source.elementIds.includes(element.id));
}

export function getSourceElementMatchCount(
  source: SourceOption,
  elements: ElementOption[],
): number {
  return getMatchingElementsForSource(source, elements).length;
}

export function getSourceCompatibilityLabel(
  source: SourceOption,
  elements: ElementOption[],
): string {
  const matchingElementCount = getSourceElementMatchCount(source, elements);

  if (!matchingElementCount) {
    return `${source.name} · no matching elements`;
  }

  return `${source.name} · ${matchingElementCount} ${
    matchingElementCount === 1 ? 'element' : 'elements'
  }`;
}

export function chooseDefaultSource(
  sources: SourceOption[],
  elements: ElementOption[],
): SourceOption | undefined {
  const enabledCompatibleSources = sources.filter(
    (source) => !source.disabled && getSourceElementMatchCount(source, elements) > 0,
  );

  if (!enabledCompatibleSources.length) {
    return sources.find((source) => !source.disabled) ?? sources[0];
  }

  return (
    [...enabledCompatibleSources]
      .sort((left, right) => {
        const leftPriority = preferredDefaultSourceNames.indexOf(left.name);
        const rightPriority = preferredDefaultSourceNames.indexOf(right.name);

        return (
          (leftPriority === -1 ? Number.MAX_SAFE_INTEGER : leftPriority) -
          (rightPriority === -1 ? Number.MAX_SAFE_INTEGER : rightPriority)
        );
      })
      .at(0) ?? enabledCompatibleSources[0]
  );
}

export function validateObservationDraft(
  formValue: ObservationFormValue,
  selectedElement: ElementOption | undefined,
  normalizedObservedAt: string,
  observedHourAllowed: boolean,
  existingObservations: ObservationRecord[],
  now = new Date(),
): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!formValue.stationId) {
    errors.push('Station is required.');
  }
  if (formValue.elementId === null) {
    errors.push('Element is required.');
  } else if (!selectedElement) {
    errors.push('Select a valid element for the selected source/type.');
  }
  if (formValue.sourceId === null) {
    errors.push('Source/type is required.');
  }
  if (formValue.interval === null || formValue.interval <= 0) {
    errors.push('Interval must be a positive number.');
  }
  if (!formValue.observedAt) {
    errors.push('Observation date/time is required.');
  } else if (new Date(formValue.observedAt).getTime() > now.getTime()) {
    errors.push('Observation date/time cannot be in the future.');
  }
  if (formValue.value === null || Number.isNaN(formValue.value)) {
    errors.push('Value must be numeric.');
  }

  if (
    selectedElement &&
    formValue.value !== null &&
    /rain/i.test(`${selectedElement.name} ${selectedElement.code}`) &&
    formValue.value < 0
  ) {
    errors.push('Rainfall cannot be negative.');
  }

  if (selectedElement && formValue.value !== null) {
    if (selectedElement.minValue !== undefined && formValue.value < selectedElement.minValue) {
      warnings.push(
        `Value is below cached ${selectedElement.name} range (${selectedElement.minValue} ${selectedElement.unit}).`,
      );
    }
    if (selectedElement.maxValue !== undefined && formValue.value > selectedElement.maxValue) {
      warnings.push(
        `Value is above cached ${selectedElement.name} range (${selectedElement.maxValue} ${selectedElement.unit}).`,
      );
    }
  }
  if (!observedHourAllowed) {
    errors.push('Selected source/type does not allow this observation hour.');
  }
  if (formValue.elementId !== null && formValue.sourceId !== null && formValue.interval !== null) {
    const compositeKey = [
      formValue.stationId,
      formValue.elementId,
      formValue.sourceId,
      formValue.level,
      formValue.interval,
      normalizedObservedAt,
    ].join('|');

    if (existingObservations.some((observation) => observation.compositeKey === compositeKey)) {
      errors.push(
        'A matching local observation already exists for this station, element, source, and date/time.',
      );
    }
  }

  if (warnings.length && !formValue.notes.trim()) {
    errors.push('Add a reviewer comment before saving an extreme value.');
  }

  return { errors, warnings };
}

@Component({
  selector: 'app-observation-entry-page',
  imports: [CommonModule, FormsModule],
  templateUrl: './observation-entry.page.html',
  styleUrl: './observation-entry.page.scss',
})
export class ObservationEntryPage {
  private readonly metadataCacheService = inject(MetadataCacheService);
  private readonly mobileApiService = inject(MobileApiService);
  private readonly networkStatusService = inject(NetworkStatusService);
  private readonly observationStoreService = inject(ObservationStoreService);
  private readonly sessionService = inject(SessionService);
  private readonly syncService = inject(SyncService);

  protected readonly metadata = this.metadataCacheService.metadata;
  protected readonly session = this.sessionService.session;
  protected readonly isOnline = this.networkStatusService.isOnline;
  protected readonly saveMessage = signal('Observation entries are saved locally first, then synced when possible.');
  protected readonly refreshMessage = signal('Metadata refresh is available whenever the backend session is online.');
  protected readonly locationMessage = signal('GPS location is optional for field context.');
  protected readonly locating = signal(false);
  protected readonly refreshingMetadata = signal(false);
  protected readonly attemptedSave = signal(false);
  private readonly sourceTouched = signal(false);
  protected readonly formValue = signal<ObservationFormValue>(buildInitialFormValue());
  protected readonly sourceOptions = computed(() => this.metadata().sources);
  protected readonly selectedSource = computed(() =>
    this.sourceOptions().find((item) => item.id === this.formValue().sourceId),
  );
  protected readonly elementOptions = computed(() => {
    const source = this.selectedSource();

    return getMatchingElementsForSource(source, this.metadata().elements);
  });
  protected readonly sourceCompatibilityWarning = computed(() => {
    const source = this.selectedSource();

    if (source?.elementIds.length && !this.elementOptions().length) {
      return 'Selected source has no matching backend elements. Choose another source/type.';
    }

    return '';
  });
  protected readonly sourceLabel = (source: SourceOption): string =>
    getSourceCompatibilityLabel(source, this.metadata().elements);
  protected readonly selectedUnit = computed(() => {
    const selectedElement = this.elementOptions().find(
      (item) => item.id === this.formValue().elementId,
    );

    return selectedElement?.unit ?? '';
  });
  protected readonly observedHourAllowed = computed(() => {
    const source = this.selectedSource();
    const observedAt = this.formValue().observedAt;

    if (!observedAt) {
      return true;
    }

    const allowedHours = getSourceAllowedHours(source);

    if (!allowedHours.length) {
      return true;
    }

    return allowedHours.includes(
      Number(
        normalizeObservedAt(observedAt, {
          source,
          interval: this.formValue().interval ?? source?.interval,
        }).slice(11, 13),
      ),
    );
  });
  protected readonly normalizedObservedAt = computed(() =>
    normalizeObservedAt(this.formValue().observedAt, {
      source: this.selectedSource(),
      interval: this.formValue().interval ?? this.selectedSource()?.interval,
    }),
  );
  protected readonly selectedElement = computed(() =>
    this.elementOptions().find((item) => item.id === this.formValue().elementId),
  );
  protected readonly validationSummary = computed(() =>
    validateObservationDraft(
      this.formValue(),
      this.selectedElement(),
      this.normalizedObservedAt(),
      this.observedHourAllowed(),
      this.observationStoreService.observations(),
    ),
  );
  protected readonly canSaveObservation = computed(
    () => !this.validationSummary().errors.length && !this.sourceCompatibilityWarning(),
  );
  protected readonly visibleValidationMessages = computed(() => {
    const formValue = this.formValue();
    const hasStartedEntry =
      !!formValue.stationId ||
      formValue.elementId !== null ||
      formValue.value !== null ||
      formValue.notes.trim().length > 0;

    if (!this.attemptedSave() && !hasStartedEntry) {
      return [];
    }

    return this.validationSummary().errors.slice(0, 3);
  });
  protected readonly visibleWarningMessages = computed(() => {
    const formValue = this.formValue();
    const hasStartedEntry =
      !!formValue.stationId ||
      formValue.elementId !== null ||
      formValue.value !== null ||
      formValue.notes.trim().length > 0;

    if (!this.attemptedSave() && !hasStartedEntry) {
      return [];
    }

    return this.validationSummary().warnings.slice(0, 3);
  });
  protected readonly submitLabel = computed(() => {
    if (!this.isOnline()) {
      return 'Save Offline';
    }

    if (!this.session().isAuthenticated) {
      return 'Save Locally';
    }

    return 'Submit to Climsoft backend';
  });

  constructor() {
    effect(() => {
      const sources = this.sourceOptions();
      const elements = this.metadata().elements;
      const current = this.formValue();
      const currentSource = sources.find((source) => source.id === current.sourceId);

      if (!sources.length) {
        return;
      }

      if (
        !currentSource ||
        (!this.sourceTouched() && getSourceElementMatchCount(currentSource, elements) === 0)
      ) {
        const defaultSource = chooseDefaultSource(sources, elements);

        if (!defaultSource) {
          return;
        }

        this.formValue.set({
          ...current,
          sourceId: defaultSource.id,
          interval: defaultSource.interval,
        });
      }
    });

    effect(() => {
      const elements = this.elementOptions();
      const current = this.formValue();

      if (current.elementId !== null && !elements.some((element) => element.id === current.elementId)) {
        this.formValue.set({
          ...current,
          elementId: null,
        });
      }
    });
  }

  protected updateField<K extends keyof ObservationFormValue>(
    field: K,
    value: ObservationFormValue[K],
  ): void {
    this.formValue.update((current) => ({ ...current, [field]: value }));
  }

  protected updateSource(sourceId: number | null): void {
    const source = this.sourceOptions().find((item) => item.id === sourceId);

    this.sourceTouched.set(true);
    this.formValue.update((current) => ({
      ...current,
      sourceId,
      interval: source?.interval ?? current.interval,
    }));
  }

  protected metadataSourceLabel(): string {
    return this.metadataCacheService.getMetadataSourceLabel();
  }

  protected isOfflineDemoMetadataActive(): boolean {
    return this.metadataCacheService.isOfflineDemoMetadataActive();
  }

  protected captureLocation(): void {
    if (!navigator.geolocation) {
      this.locationMessage.set('Location is unavailable on this device or browser.');
      return;
    }

    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        this.formValue.update((current) => ({
          ...current,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          locationAccuracy: position.coords.accuracy,
        }));
        this.locationMessage.set('GPS location attached to this local observation.');
        this.locating.set(false);
      },
      () => {
        this.locationMessage.set('Location unavailable. You can still save the observation offline.');
        this.locating.set(false);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  protected async refreshMetadata(): Promise<void> {
    if (!this.isOnline()) {
      this.refreshMessage.set('Device is offline. Cached metadata remains available.');
      return;
    }

    this.refreshingMetadata.set(true);
    try {
      await this.metadataCacheService.refreshMetadata();
      this.refreshMessage.set('Metadata refreshed from stations, elements, and source specifications.');
    } catch (error) {
      this.refreshMessage.set(this.mobileApiService.getErrorMessage(error));
    } finally {
      this.refreshingMetadata.set(false);
    }
  }

  protected async saveObservation(): Promise<void> {
    const formValue = this.formValue();
    this.attemptedSave.set(true);

    if (this.validationSummary().errors.length) {
      this.saveMessage.set(this.validationSummary().errors[0]);
      return;
    }

    if (this.sourceCompatibilityWarning()) {
      this.saveMessage.set(this.sourceCompatibilityWarning());
      return;
    }

    try {
      const observation = await this.observationStoreService.createObservation(formValue, {
        syncState: 'pending_sync',
        validationWarnings: this.validationSummary().warnings,
      });
      await this.syncService.enqueueObservation(observation);

      if (this.isOnline() && this.session().isAuthenticated) {
        await this.syncService.runSync();
        const latest = this.observationStoreService
          .observations()
          .find((item) => item.id === observation.id);

        if (latest?.syncState === 'synced') {
          this.saveMessage.set('Submitted to Climsoft backend.');
        } else if (latest?.syncError) {
          this.saveMessage.set(`Saved locally and queued for retry. ${latest.syncError}`);
        } else {
          this.saveMessage.set('Saved locally and queued for sync.');
        }
      } else if (!this.isOnline()) {
        this.saveMessage.set('Saved offline and added to the sync queue.');
      } else {
        this.saveMessage.set('Saved locally. Sign in to submit this observation to the backend.');
      }
    } catch (error) {
      this.saveMessage.set(
        error instanceof Error ? error.message : 'Observation could not be saved locally.',
      );
      return;
    }

    const defaultSource = chooseDefaultSource(this.sourceOptions(), this.metadata().elements);
    this.sourceTouched.set(false);
    this.formValue.set(buildInitialFormValue(defaultSource));
    this.attemptedSave.set(false);
  }
}
