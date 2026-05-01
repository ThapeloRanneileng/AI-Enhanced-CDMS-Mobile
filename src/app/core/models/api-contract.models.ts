import { ElementOption, SourceOption, StationOption } from './metadata.models';
import { ObservationRecord } from './observation.models';
import { QcAlert, QcAlertDecision, QcAlertSeverity } from './qc-alert.models';

export interface BackendStationResponse {
  id: string;
  name: string;
  description?: string;
  stationObsProcessingMethod?: string;
  status?: string;
  comment?: string;
  latitude?: number;
  longitude?: number;
  elevation?: number;
}

export interface BackendElementResponse {
  id: number;
  abbreviation: string;
  name: string;
  units?: string;
  entryScaleFactor?: number;
  description?: string;
  typeId?: number;
  lowerLimit?: number;
  upperLimit?: number;
}

export interface BackendSourceSpecificationResponse {
  id: number;
  name: string;
  description?: string;
  sourceType: string;
  utcOffset?: number;
  allowMissingValue?: boolean;
  interval?: number;
  elementIds?: number[];
  hours?: number[];
  parameters?: {
    interval?: number;
    elementIds?: number[];
    hours?: number[];
  };
  disabled?: boolean;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoggedInUserResponse {
  id: number;
  name: string;
  email: string;
  username: string;
  isSystemAdmin: boolean;
  role?: string;
  accessToken?: string;
  token?: string;
  permissions: unknown;
  expiresIn: number;
}

export interface ObservationSyncPayload {
  stationId: string;
  elementId: number;
  sourceId: number;
  level: number;
  datetime: string;
  interval: number;
  value: number | null;
  flag: null;
  comment: string | null;
  observer?: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
}

export interface BackendQcAlertResponse {
  id?: string;
  stationId?: string;
  stationName?: string;
  elementId?: number;
  elementName?: string;
  datetime?: string;
  observedAt?: string;
  value?: number;
  unit?: string;
  decision?: string;
  severity?: string;
  explanation?: string;
  recommendedAction?: string;
  action?: string;
  modelName?: string;
  confidence?: number;
  createdAt?: string;
}

export interface BackendReportsStatusResponse {
  observationsToday?: number;
  pendingReviews?: number;
  latestReportAt?: string;
  status?: string;
}

export function toObservationSyncPayload(
  observation: ObservationRecord,
): ObservationSyncPayload {
  return {
    stationId: observation.stationId,
    elementId: observation.elementId,
    sourceId: observation.sourceId,
    level: observation.level,
    datetime: toBackendObservationDatetime(observation.observedAt, observation.sourceUtcOffset ?? 0),
    interval: observation.interval,
    value: observation.value,
    flag: observation.flag,
    comment: observation.notes || null,
    observer: observation.observerName,
    latitude: observation.latitude,
    longitude: observation.longitude,
    accuracy: observation.locationAccuracy,
  };
}

function toBackendObservationDatetime(observedAt: string, utcOffset: number): string {
  const match = observedAt.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);

  if (!match) {
    return observedAt;
  }

  const [, year, month, day, hour, minute, second] = match;
  const utcMilliseconds = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour) - utcOffset,
    Number(minute),
    Number(second ?? '0'),
  );

  return new Date(utcMilliseconds).toISOString();
}

export function mapBackendStationToOption(station: BackendStationResponse): StationOption {
  return {
    id: station.id,
    name: station.name,
    code: station.id,
    region: station.stationObsProcessingMethod ?? 'Unspecified',
    description: station.description,
    latitude: station.latitude,
    longitude: station.longitude,
    elevation: station.elevation,
    stationObsProcessingMethod: station.stationObsProcessingMethod,
    status: station.status,
    comment: station.comment,
  };
}

export function mapBackendElementToOption(element: BackendElementResponse): ElementOption {
  return {
    id: element.id,
    name: element.name,
    code: element.abbreviation,
    unit: element.units ?? '',
    entryScaleFactor: element.entryScaleFactor,
    description: element.description,
    minValue: element.lowerLimit,
    maxValue: element.upperLimit,
    typeId: element.typeId,
  };
}

export function mapBackendSourceToOption(source: BackendSourceSpecificationResponse): SourceOption {
  return {
    id: source.id,
    name: source.name,
    description: source.description,
    sourceType: source.sourceType,
    interval: source.parameters?.interval ?? source.interval ?? 1440,
    elementIds: source.parameters?.elementIds ?? source.elementIds ?? [],
    hours: source.parameters?.hours ?? source.hours ?? [],
    utcOffset: source.utcOffset ?? 0,
    allowMissingValue: source.allowMissingValue,
    disabled: source.disabled,
  };
}

export function mapBackendQcAlertToAlert(alert: BackendQcAlertResponse): QcAlert {
  const decision = normalizeDecision(alert.decision);
  const severity = normalizeSeverity(alert.severity);

  return {
    id: alert.id ?? crypto.randomUUID(),
    stationId: alert.stationId ?? 'UNKNOWN',
    stationName: alert.stationName ?? alert.stationId ?? 'Unknown station',
    elementId: alert.elementId ?? 0,
    elementName: alert.elementName ?? 'Unknown element',
    observedAt: alert.observedAt ?? alert.datetime ?? new Date().toISOString(),
    value: alert.value,
    unit: alert.unit,
    decision,
    severity,
    explanation:
      alert.explanation ??
      'The LMS AI/QC review endpoint did not include an explanation for this alert.',
    recommendedAction:
      alert.recommendedAction ??
      alert.action ??
      'Review the observation against neighboring stations and source records.',
    modelName: alert.modelName ?? 'LMS-trained anomaly detector',
    confidence: alert.confidence,
    source: 'lms-ai-qc-review',
    reviewStatus: 'new',
    createdAt: alert.createdAt ?? new Date().toISOString(),
  };
}

function normalizeDecision(decision?: string): QcAlertDecision {
  if (
    decision === 'suspect' ||
    decision === 'rejected' ||
    decision === 'accepted_with_warning' ||
    decision === 'needs_review'
  ) {
    return decision;
  }

  return 'needs_review';
}

function normalizeSeverity(severity?: string): QcAlertSeverity {
  if (
    severity === 'low' ||
    severity === 'medium' ||
    severity === 'high' ||
    severity === 'critical'
  ) {
    return severity;
  }

  return 'medium';
}
