import moment from "moment";

// This is not in prices.ts, because Home does not need the statistics library

/** The age of a price in days, or -1 if it is from today. */
export function daysSinceUpdate(timestamp: string): number {
  return moment().diff(moment(timestamp), "days") || -1;
}

/** A short age, like 6w or 5mo. */
export function formatAge(days: number): string {
  if (days < 14) return `${days}d`;
  if (days < 60) return `${Math.floor(days / 7)}w`;
  if (days < 365) return `${Math.floor(days / 30)}mo`;
  return `${Math.floor(days / 365)}y`;
}
