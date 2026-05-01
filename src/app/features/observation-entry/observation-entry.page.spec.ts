import { ObservationRecord } from '../../core/models/observation.models';
import {
  chooseDefaultSource,
  getMatchingElementsForSource,
  getSourceCompatibilityLabel,
  validateObservationDraft,
} from './observation-entry.page';
import { normalizeObservedAt } from '../../core/utils/observation-time.utils';

const validDraft = {
  stationId: 'MSS001',
  elementId: 1,
  sourceId: 1,
  level: 0,
  interval: 1440,
  observedAt: '2026-04-28T08:00',
  value: 20,
  notes: '',
};

const temperatureElement = {
  id: 1,
  name: 'Temperature',
  code: 'TMP',
  unit: 'C',
  minValue: -20,
  maxValue: 45,
};

const backendElements = [
  {
    id: 2,
    name: 'Rainfall',
    code: 'RFL',
    unit: 'mm',
  },
  {
    id: 8,
    name: 'Maximum Temperature',
    code: 'TMAX',
    unit: 'C',
  },
  {
    id: 9,
    name: 'Minimum Temperature',
    code: 'TMIN',
    unit: 'C',
  },
];

const backendSources = [
  {
    id: 1,
    name: 'Test form',
    sourceType: 'form',
    interval: 1440,
    elementIds: [1],
    hours: [],
    utcOffset: 0,
  },
  {
    id: 2,
    name: 'AWS Daily Form',
    sourceType: 'form',
    interval: 1440,
    elementIds: [1, 2, 0, 3, 4],
    hours: [],
    utcOffset: 0,
  },
  {
    id: 3,
    name: 'Hourly Data Form',
    sourceType: 'form',
    interval: 60,
    elementIds: [2, 8, 9],
    hours: [],
    utcOffset: 0,
  },
  {
    id: 4,
    name: 'Daily Data Form',
    sourceType: 'form',
    interval: 1440,
    elementIds: [2, 8, 9],
    hours: [],
    utcOffset: 0,
  },
  {
    id: 5,
    name: 'LMS Historical Daily CSV',
    sourceType: 'form',
    interval: 1440,
    elementIds: [8, 9, 2],
    hours: [],
    utcOffset: 0,
  },
];

function buildObservation(overrides: Partial<ObservationRecord> = {}): ObservationRecord {
  return {
    id: 'obs-1',
    compositeKey: 'MSS001|1|1|0|1440|2026-04-28T08:00',
    stationId: 'MSS001',
    stationName: 'Maseru Airport',
    elementId: 1,
    elementCode: 'TMP',
    elementName: 'Temperature',
    observedAt: '2026-04-28T08:00',
    sourceId: 1,
    sourceName: 'Manual form',
    sourceType: 'form',
    level: 0,
    interval: 1440,
    value: 20,
    unit: 'C',
    notes: '',
    observerName: 'Field observer',
    flag: null,
    createdAt: '2026-04-28T08:10:00.000Z',
    syncState: 'pending_sync',
    ...overrides,
  };
}

describe('validateObservationDraft', () => {
  it('requires core observation fields', () => {
    const result = validateObservationDraft(
      {
        stationId: '',
        elementId: null,
        sourceId: null,
        level: 0,
        interval: null,
        observedAt: '',
        value: null,
        notes: '',
      },
      undefined,
      '',
      true,
      [],
    );

    expect(result.errors).toContain('Station is required.');
    expect(result.errors).toContain('Element is required.');
    expect(result.errors).toContain('Value must be numeric.');
  });

  it('requires a valid selected element when the element id is unavailable', () => {
    const result = validateObservationDraft(validDraft, undefined, validDraft.observedAt, true, []);

    expect(result.errors).toContain('Select a valid element for the selected source/type.');
  });

  it('treats cached element range breaches as warnings', () => {
    const result = validateObservationDraft(
      { ...validDraft, value: 55, notes: 'Supervisor review requested.' },
      temperatureElement,
      validDraft.observedAt,
      true,
      [],
    );

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual(['Value is above cached Temperature range (45 C).']);
  });

  it('warns about local duplicate drafts', () => {
    const result = validateObservationDraft(
      validDraft,
      temperatureElement,
      validDraft.observedAt,
      true,
      [buildObservation()],
    );

    expect(result.errors).toEqual([
      'A matching local observation already exists for this station, element, source, and date/time.',
    ]);
  });

  it('uses normalized time for duplicate detection', () => {
    const source = {
      id: 4,
      name: 'Daily Data Form',
      sourceType: 'form',
      interval: 1440,
      elementIds: [1],
      hours: [8, 14],
      utcOffset: 0,
    };
    const result = validateObservationDraft(
      { ...validDraft, sourceId: source.id, observedAt: '2026-04-28T08:06' },
      temperatureElement,
      normalizeObservedAt('2026-04-28T08:06', { source, interval: source.interval }),
      true,
      [
        buildObservation({
          sourceId: source.id,
          compositeKey: 'MSS001|1|4|0|1440|2026-04-28T08:00',
        }),
      ],
    );

    expect(result.errors).toContain(
      'A matching local observation already exists for this station, element, source, and date/time.',
    );
  });

  it('blocks future observation timestamps', () => {
    const result = validateObservationDraft(
      { ...validDraft, observedAt: '2026-04-29T08:00' },
      temperatureElement,
      '2026-04-29T08:00',
      true,
      [],
      new Date('2026-04-28T08:00:00.000Z'),
    );

    expect(result.errors).toEqual(['Observation date/time cannot be in the future.']);
  });

  it('blocks negative rainfall values', () => {
    const result = validateObservationDraft(
      { ...validDraft, value: -2 },
      { ...temperatureElement, name: 'Rainfall', code: 'RF', unit: 'mm', minValue: 0 },
      validDraft.observedAt,
      true,
      [],
    );

    expect(result.errors).toContain('Rainfall cannot be negative.');
  });
});

describe('capture metadata source and element filtering', () => {
  it('normalizes 08:06 to 08:00 when allowed hours are [8, 14]', () => {
    expect(
      normalizeObservedAt('2026-04-28T08:06', {
        source: { ...backendSources[3], hours: [8, 14] },
        interval: backendSources[3].interval,
      }),
    ).toBe('2026-04-28T08:00');
  });

  it('normalizes 14:09 to 14:00 when allowed hours are [8, 14]', () => {
    expect(
      normalizeObservedAt('2026-04-28T14:09', {
        source: { ...backendSources[3], hours: [8, 14] },
        interval: backendSources[3].interval,
      }),
    ).toBe('2026-04-28T14:00');
  });

  it('chooses a default source with matching backend element ids', () => {
    const selectedSource = chooseDefaultSource(backendSources, backendElements);

    expect(selectedSource?.name).toBe('Daily Data Form');
  });

  it('labels Test form as incompatible when its element ids are missing from backend elements', () => {
    const testForm = backendSources[0];

    expect(getMatchingElementsForSource(testForm, backendElements)).toEqual([]);
    expect(getSourceCompatibilityLabel(testForm, backendElements)).toBe(
      'Test form · no matching elements',
    );
  });

  it('shows Daily Data Form backend elements when element ids match', () => {
    const dailyDataForm = backendSources[3];

    expect(
      getMatchingElementsForSource(dailyDataForm, backendElements).map((element) => element.name),
    ).toEqual(['Rainfall', 'Maximum Temperature', 'Minimum Temperature']);
    expect(getSourceCompatibilityLabel(dailyDataForm, backendElements)).toBe(
      'Daily Data Form · 3 elements',
    );
  });
});
