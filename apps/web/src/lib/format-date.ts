const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const dateOnlyFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

/** Format an ISO date string to a human-readable date+time (e.g., "Apr 6, 2026, 10:30 PM"). */
export function formatDateTime(iso: string): string {
  return dateFormatter.format(new Date(iso));
}

/** Format an ISO date string to a date only (e.g., "Apr 6, 2026"). */
export function formatDate(iso: string): string {
  return dateOnlyFormatter.format(new Date(iso));
}
