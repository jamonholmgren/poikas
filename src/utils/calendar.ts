import settings from "../data/poikas.json"
import { escapeHtml } from "./strings"

const feeds: Record<string, string> = settings.calendarFeeds

export function calendarLinks(seasonUrl: string) {
  const feed = feeds[seasonUrl]
  if (!feed) return ""
  const webcal = feed.replace(/^https:/, "webcal:")
  return `<ul class="schedule-links">
    <li><a href="${escapeHtml(webcal)}">Apple Calendar (Webcal)</a></li>
    <li><a href="https://calendar.google.com/calendar/render?cid=${encodeURIComponent(feed)}">Google Calendar</a></li>
    <li><a href="${escapeHtml(feed)}">iCal feed for Outlook and other calendars</a></li>
  </ul>`
}
