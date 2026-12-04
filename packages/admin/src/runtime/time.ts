// Dates as people say them: "3 hours ago", "in 2 days".
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31536e6], ['month', 2592e6], ['week', 6048e5], ['day', 864e5], ['hour', 36e5], ['minute', 6e4]]

/** `iso` relative to now in `language` ("3 hours ago", "in 2 days"); "now" under a minute. */
export function ago(iso: string, language = 'en', now = Date.now()): string {
  const diff = new Date(iso).getTime() - now
  const [unit, ms] = UNITS.find(([, ms]) => Math.abs(diff) >= ms) ?? ['second', 1e3]
  return new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(unit === 'second' ? 0 : Math.round(diff / ms), unit)
}
