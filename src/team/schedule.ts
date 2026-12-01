import type { PoikasData } from "../types"
import { JsonStore, blankState, type Fixture } from "./store"
import { fixtures, seasonKey, pacificDay } from "./games"
import { opponentSlug } from "../data/load"
const text = (s: string) =>
  s
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim()
export function parseSchedule(html: string, league: string, season: string): Fixture[] {
  const output: Fixture[] = []
  for (const row of html.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || []) {
    const cells = [...row.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)]
    const cell = (name: string) => cells.find((c) => new RegExp(`data-th="${name}"`, "i").test(c[1]))?.[2] || ""
    const dateMatch = cell("Date").match(/[?&](?:amp;)?d=(\d{1,2})(?:\/|%2f)(\d{1,2})(?:\/|%2f)(\d{4})/i)
    const game = row.match(/href="[^\"]*\/games\/(\d+)\/[^\"]*"/i)
    const home = text(cell("Home")),
      away = text(cell("Away"))
    if (!dateMatch || !game || !home || !away) continue
    if (!/Suomi Poikas/i.test(home + away)) continue
    const date = `${dateMatch[3]}-${dateMatch[1].padStart(2, "0")}-${dateMatch[2].padStart(2, "0")}`
    const status = text(cell("Time/Status")),
      time = status.match(/\d{1,2}:\d{2}\s*[AP]M/i)?.[0] || ""
    output.push({ id: game[1], key: `mvia-${game[1]}`, league, season, date, time, vs: /Suomi Poikas/i.test(home) ? away : home, cancelled: /cancelled|canceled/i.test(status) })
  }
  if (output.length < 2 || new Set(output.map((f) => f.id)).size !== output.length) throw new Error(`Could not read the ${league} schedule. The saved schedule is still available.`)
  return output
}
async function readSchedule(response: Response) {
  const reader = response.body?.getReader()
  if (!reader) throw new Error("MVIA returned an empty schedule.")
  const decoder = new TextDecoder()
  let html = ""
  let bytes = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) return html + decoder.decode()
    bytes += value.byteLength
    if (bytes > 2_000_000) {
      await reader.cancel()
      throw new Error("MVIA schedule is too large.")
    }
    html += decoder.decode(value, { stream: true })
  }
}

export class ScheduleSync {
  running = false
  constructor(
    readonly store: JsonStore,
    readonly data: PoikasData,
  ) {}
  async run() {
    if (this.running) throw new Error("Schedule refresh is already running.")
    this.running = true
    const now = new Date().toISOString()
    try {
      const current = this.data.seasons.filter((s) => s.current && s.schedule)
      const fetched = await Promise.allSettled(
        current.map(async (s) => {
          const url = new URL(s.schedule!)
          if (url.protocol !== "https:" || url.hostname !== "mountainview.ezleagues.ezfacility.com") throw new Error("Unexpected schedule source")
          const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(25000) })
          if (!res.ok) throw new Error("MVIA is unavailable. The saved schedule is still available.")
          return parseSchedule(await readSchedule(res), s.leagueName, seasonKey(s))
        }),
      )
      if (!fetched.length) throw new Error("No current MVIA schedules are configured.")
      const failed = current.filter((_, i) => fetched[i].status === "rejected")
      this.store.change("state", blankState, (state) => {
        const base = fixtures(this.data, { ...state, schedule: [] })
        const used = new Set<string>()
        for (const [i, result] of fetched.entries()) {
          if (result.status !== "fulfilled") continue
          const season = seasonKey(current[i])
          const ids = new Set(result.value.map(f => f.id))
          for (const fresh of result.value) {
            const sameGame = (f: { key: string; season: string; date: string; vs: string }) =>
              f.season === fresh.season && f.date === fresh.date && opponentSlug(f.vs) === opponentSlug(fresh.vs) && !used.has(f.key)
            const previous = state.schedule.find(f => f.id === fresh.id)
              || state.schedule.find(f => !ids.has(f.id) && sameGame(f))
            const match = previous || base.find(sameGame)
            if (match) fresh.key = match.key
            used.add(fresh.key)
            fresh.time ||= previous?.time || match?.time || ""
            fresh.changedAt = previous?.changedAt
            if (match && (match.date !== fresh.date || match.time !== fresh.time || match.cancelled !== fresh.cancelled || previous?.unconfirmed)) fresh.changedAt = now
            const index = state.schedule.findIndex((f) => f.key === fresh.key)
            if (index < 0) state.schedule.push(fresh)
            else state.schedule[index] = fresh
          }
          for (const saved of state.schedule) {
            if (saved.season !== season || saved.date < pacificDay() || ids.has(saved.id)) continue
            if (!base.some(f => f.key === saved.key && f.result !== "pending")) saved.unconfirmed = true
          }
        }
        state.sync = failed.length
          ? { ...state.sync, lastAttempt: now, error: failed.map(s => s.leagueName).join(" and ") + " schedule could not refresh." }
          : { lastAttempt: now, lastSuccess: now, day: pacificDay() }
      })
      if (failed.length === fetched.length) throw new Error("MVIA could not refresh. Using the last saved schedule.")
    } catch (e: any) {
      this.store.change("state", blankState, (s) => {
        s.sync = { ...s.sync, lastAttempt: now, error: String(e.message).slice(0, 240) }
      })
      throw e
    } finally {
      this.running = false
    }
  }
  tick() {
    const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", hourCycle: "h23" }).format(new Date()))
    const sync = this.store.state().sync
    if (!this.running && (!sync.lastAttempt || (hour >= 10 && (sync.error ? Date.now() - Date.parse(sync.lastAttempt) >= 30 * 60_000 : sync.day !== pacificDay())))) this.run().catch((e) => console.error("MVIA schedule:", e.message))
    try {
      this.store.dailyBackup()
    } catch (e: any) {
      console.error("Team backup:", e.message)
    }
  }
}
