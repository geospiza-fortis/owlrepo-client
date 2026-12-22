import moment from "moment";

// This is not in prices.ts, because Home does not need the statistics library

/** The age of a price in days, or -1 if it is from today. */
export function daysSinceUpdate(timestamp: string): number {
  return moment().diff(moment(timestamp), "days") || -1;
}
