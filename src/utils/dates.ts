export const RINK_TIME_ZONE = "America/Los_Angeles"

export function pacificDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: RINK_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date)
}

// Game dates in the archive are date-only values stored at midnight UTC.
export function gameDate(date?: Date) {
  return date?.toLocaleDateString("en-US", { timeZone: "UTC" }) ?? "-"
}
