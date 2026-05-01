import {
  mapBackendElementToOption,
  mapBackendSourceToOption,
  mapBackendStationToOption,
  toObservationSyncPayload,
} from './api-contract.models';
import { ObservationRecord } from './observation.models';

function buildObservation(overrides: Partial<ObservationRecord> = {}): ObservationRecord {
  return {
    id: 'local-1',
    compositeKey: 'MSS001|1|10|0|1440|2026-04-21T08:00',
    stationId: 'MSS001',
    stationName: 'Maseru Airport',
    elementId: 1,
    elementCode: 'TMP',
    elementName: 'Temperature',
    observedAt: '2026-04-21T08:00',
    sourceId: 10,
    sourceName: 'Manual form',
    sourceType: 'form',
    sourceUtcOffset: 2,
    level: 0,
    interval: 1440,
    value: 21.5,
    unit: 'C',
    notes: 'mobile field check',
    observerName: 'Field observer',
    flag: null,
    createdAt: '2026-04-21T08:05:00.000Z',
    syncState: 'pending_sync',
    ...overrides,
  };
}

describe('toObservationSyncPayload', () => {
  it('converts source-local observation time to backend UTC time', () => {
    const payload = toObservationSyncPayload(buildObservation());

    expect(payload.datetime).toBe('2026-04-21T06:00:00.000Z');
  });

  it('keeps the observation source, level, interval, and comment in the sync payload', () => {
    const payload = toObservationSyncPayload(buildObservation());

    expect(payload.stationId).toBe('MSS001');
    expect(payload.elementId).toBe(1);
    expect(payload.sourceId).toBe(10);
    expect(payload.level).toBe(0);
    expect(payload.interval).toBe(1440);
    expect(payload.value).toBe(21.5);
    expect(payload.flag).toBeNull();
    expect(payload.comment).toBe('mobile field check');
  });
});

describe('backend metadata mapping', () => {
  it('maps real station response fields used by the Climsoft backend', () => {
    expect(
      mapBackendStationToOption({
        id: 'LESQUT01',
        name: 'QUTHING',
        description: 'Quthing LMS station',
        stationObsProcessingMethod: 'manual',
        status: 'operational',
        comment: 'Real backend metadata',
      }),
    ).toEqual(
      expect.objectContaining({
        id: 'LESQUT01',
        code: 'LESQUT01',
        name: 'QUTHING',
        description: 'Quthing LMS station',
        stationObsProcessingMethod: 'manual',
        status: 'operational',
        comment: 'Real backend metadata',
      }),
    );
  });

  it('maps real element response fields used by the Climsoft backend', () => {
    expect(
      mapBackendElementToOption({
        id: 2,
        abbreviation: 'TMAX',
        name: 'Maximum Temperature',
        units: 'C',
        entryScaleFactor: 10,
        description: 'Maximum daily temperature',
      }),
    ).toEqual(
      expect.objectContaining({
        id: 2,
        code: 'TMAX',
        name: 'Maximum Temperature',
        unit: 'C',
        entryScaleFactor: 10,
        description: 'Maximum daily temperature',
      }),
    );
  });

  it('maps real source specification parameters used by the Climsoft backend', () => {
    expect(
      mapBackendSourceToOption({
        id: 5,
        name: 'LMS Historical Daily CSV',
        description: 'Historical import source',
        sourceType: 'form',
        utcOffset: 2,
        allowMissingValue: true,
        parameters: {
          hours: [8],
          interval: 1440,
          elementIds: [1, 2, 3],
        },
        disabled: false,
      }),
    ).toEqual(
      expect.objectContaining({
        id: 5,
        name: 'LMS Historical Daily CSV',
        description: 'Historical import source',
        sourceType: 'form',
        utcOffset: 2,
        allowMissingValue: true,
        hours: [8],
        interval: 1440,
        elementIds: [1, 2, 3],
        disabled: false,
      }),
    );
  });
});
