/**
 * Display formatting. Dates are formatted in UTC on purpose: the same string is produced on
 * the server and in the browser (no hydration mismatch), and `appliedAt` is a calendar date
 * stored as UTC midnight, so UTC is also the correct zone for it.
 */
const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});

export function formatDate(date: Date): string {
  return dateFormatter.format(date);
}

export function formatDateTime(date: Date): string {
  return dateTimeFormatter.format(date);
}

/** Date → "YYYY-MM-DD", the value format of <input type="date">. */
export function toDateInputValue(date: Date | null): string {
  return date ? date.toISOString().slice(0, 10) : "";
}

/**
 * 60000 → "€60K". The K/M suffix is added by hand rather than with `notation: "compact"`:
 * ICU versions disagree on compact output ("€60K" vs "€60k"), so Node and the browser could
 * render different strings for the same value (hydration mismatch, flaky tests).
 */
function formatMoney(amount: number, currency: string): string {
  // The unit is picked on the value as it will be displayed (one decimal): 999,950 rounds to
  // 1,000.0K, so it must already be shown as "1M", not "€1,000K".
  const [value, suffix] =
    Math.abs(amount) >= 999_950
      ? [amount / 1_000_000, "M"]
      : Math.abs(amount) >= 1_000
        ? [amount / 1_000, "K"]
        : [amount, ""];
  const formatted = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(value);
  return `${formatted}${suffix}`;
}

export function formatSalaryRange(
  min: number | null,
  max: number | null,
  currency: string,
): string | null {
  if (min !== null && max !== null) {
    return min === max
      ? formatMoney(min, currency)
      : `${formatMoney(min, currency)} – ${formatMoney(max, currency)}`;
  }
  if (min !== null) return `from ${formatMoney(min, currency)}`;
  if (max !== null) return `up to ${formatMoney(max, currency)}`;
  return null;
}

const shortDateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** "10 Nov": compact axis labels. */
export function formatShortDate(date: Date): string {
  return shortDateFormatter.format(date);
}

/** 0.4231 → "42%"; null (no data) → "—". */
export function formatPercent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

/** 1 → "1 day", 3.5 → "3.5 days". */
export function formatDays(days: number): string {
  return `${days} day${days === 1 ? "" : "s"}`;
}
