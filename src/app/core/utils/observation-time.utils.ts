import { SourceOption } from '../models/metadata.models';

type SourceWithParameters = Pick<SourceOption, 'interval' | 'hours'> & {
  parameters?: {
    hours?: number[];
  };
};

const OBSERVED_AT_PATTERN =
  /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?$/;

export function getSourceAllowedHours(source?: SourceWithParameters): number[] {
  const hours = source?.hours?.length ? source.hours : source?.parameters?.hours ?? [];

  return [...new Set(hours)]
    .map((hour) => Number(hour))
    .filter((hour) => Number.isInteger(hour) && hour >= 0 && hour <= 23)
    .sort((left, right) => left - right);
}

export function normalizeObservedAt(
  observedAt: string,
  options: {
    source?: SourceWithParameters;
    interval?: number | null;
  },
): string {
  const match = observedAt.match(OBSERVED_AT_PATTERN);

  if (!match) {
    return observedAt;
  }

  const [, datePart, hourValue, minuteValue, secondValue] = match;
  const hour = Number(hourValue);
  const minute = Number(minuteValue);
  const second = Number(secondValue ?? '0');
  const allowedHours = getSourceAllowedHours(options.source);

  if (allowedHours.length) {
    const selectedHour = allowedHours.reduce((bestHour, candidateHour) => {
      const bestDistance = Math.abs(bestHour * 3600 - (hour * 3600 + minute * 60 + second));
      const candidateDistance = Math.abs(
        candidateHour * 3600 - (hour * 3600 + minute * 60 + second),
      );

      if (candidateDistance === bestDistance) {
        return candidateHour < bestHour ? candidateHour : bestHour;
      }

      return candidateDistance < bestDistance ? candidateHour : bestHour;
    });

    return `${datePart}T${String(selectedHour).padStart(2, '0')}:00`;
  }

  if (options.interval === 1440) {
    return `${datePart}T08:00`;
  }

  return observedAt;
}
