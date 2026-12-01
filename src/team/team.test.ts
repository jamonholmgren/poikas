import { test, expect, beforeEach, afterEach } from "bun:test"
import { mkdtempSync, rmSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { TeamApp } from "./app"
import { getData } from "../data/load"
import { blankAuth, blankState, gameState, validBackup, digest, JsonStore } from "./store"
import { fixtures, attendance } from "./games"
import { parseSchedule } from "./schedule"
const origin = "http://localhost:5151"
const data = getData()
const hash = Bun.password.hashSync("test-admin-long-password")
const code = "test-shared-team-code"
const codeHash = Bun.password.hashSync(code)
let dir: string, app: TeamApp
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "poikas-team-test-"))
  app = new TeamApp(data, { dir, enabled: true, origin })
  app.store.change("auth", blankAuth, (a) => {
    a.adminHash = hash
    a.teamCodeHash = codeHash
  })
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))
const req = (path: string, body?: any, cookie = "", extra: Record<string, string> = {}) =>
  app.handle(
    new Request(origin + "/team/api/" + path, {
      method: body ? "POST" : "GET",
      headers: { origin, "content-type": "application/json", cookie, ...extra },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
    "test-client",
  )
async function admin() {
  const r = await req("admin-login", { password: "test-admin-long-password" })
  expect(r.status).toBe(200)
  return r.headers.get("set-cookie")!.split(";")[0]
}
async function player(id = "jamon-holmgren") {
  const r = await req("login", { player: id, code })
  expect(r.status).toBe(200)
  return r.headers.get("set-cookie")!.split(";")[0]
}
const future = () => fixtures(data, app.store.state()).find((g) => g.season === "2026-fall-rec" && g.result === "pending")!
const past = () => fixtures(data, app.store.state()).find((g) => g.league === "Rec" && g.date === "2026-11-14")!

test("unauthenticated routes never expose attendance notes, lines, credentials or backups", async () => {
  app.store.change("state", blankState, (s) => {
    gameState(s, future().key).attendance["jamon-holmgren"] = { status: "out", note: "private note", updatedAt: "now" }
  })
  const r = await req("state?game=" + future().key)
  const text = await r.text()
  expect(text).not.toContain("private note")
  expect(text).not.toContain("attendance")
  expect(text).not.toContain(hash)
  expect((await req("backup")).status).toBe(403)
  const shell = await app.handle(new Request(origin + "/team/setup"))
  expect(await shell.text()).not.toContain(hash)
  expect(shell.headers.get("content-security-policy")).toContain("frame-ancestors 'none'")
})
test("admin login is also rate limited", async () => {
  for (let i = 0; i < 8; i++) expect((await req("admin-login", { password: "wrong" })).status).toBe(401)
  expect((await req("admin-login", { password: "test-admin-long-password" })).status).toBe(429)
})
test("cross-origin writes and player impersonation are prevented", async () => {
  const p = await player()
  expect((await req("attendance", { game: future().key, status: "in", note: "" }, p, { origin: "https://other.example" })).status).toBe(403)
  await req("attendance", { game: future().key, player: "peter-tapio", status: "in", note: "my note" }, p)
  expect(app.store.state().games[future().key].attendance["jamon-holmgren"].status).toBe("in")
  expect(app.store.state().games[future().key].attendance["peter-tapio"]).toBeUndefined()
  expect((await req("team-code", { code: "other-team-code" }, p)).status).toBe(403)
})
test("In/Out and private notes survive a new server instance and atomic saves", async () => {
  const p = await player()
  await req("attendance", { game: future().key, status: "out", note: "Running late" }, p)
  app = new TeamApp(data, { dir, enabled: true, origin })
  const s = await (await req("state?game=" + future().key, undefined, p)).json()
  expect(s.game.attendance.find((x: any) => x.id === "jamon-holmgren")).toMatchObject({ status: "out", note: "Running late" })
  expect(JSON.parse(readFileSync(join(dir, "state.json"), "utf8")).version).toBe(1)
})
test("past games use the same record and recorded stats force In over an old Out", async () => {
  const p = await player("peter-tapio"),
    key = past().key
  app.store.change("state", blankState, (s) => {
    gameState(s, key).attendance["peter-tapio"] = { status: "out", note: "original note", updatedAt: "now" }
  })
  expect(attendance(data, app.store.state(), past()).find((p) => p.id === "peter-tapio")?.status).toBe("in")
  expect((await req("attendance", { game: key, status: "out", note: "" }, p)).status).toBe(400)
  expect((await req("attendance", { game: key, status: "in", note: "Played" }, p)).status).toBe(200)
})
test("players without recorded stats can mark a past game Out", async () => {
  const p = await player("brenna-matson")
  expect((await req("attendance", { game: past().key, status: "out", note: "Missed this one" }, p)).status).toBe(200)
})
test("admin can add a one-game fill-in without adding them to both rosters", async () => {
  const a = await admin()
  const r = await req("add-player", { game: future().key, name: "Test Fill In" }, a)
  const { player: id } = await r.json()
  expect(attendance(data, app.store.state(), future()).some((p) => p.id === id)).toBe(true)
  expect(attendance(data, app.store.state(), past()).some((p) => p.id === id)).toBe(false)
  expect((await req("attendance", { game: future().key, player: id, status: "in", note: "" }, a)).status).toBe(200)
})
test("one-game guest names are private and scheduled guests can sign in", async () => {
  const game = "mvia-123456"
  app.store.change("state", blankState, (s) => {
    s.schedule.push({ id: "123456", key: game, league: "Rec", season: "2026-fall-rec", date: "2099-12-01", time: "9:00 PM", vs: "Test opponent", cancelled: false })
  })
  const a = await admin()
  expect((await req("add-player", { game, name: "Test Mystery Guest" }, a)).status).toBe(200)
  expect(await (await req("state")).text()).not.toContain("Test Mystery Guest")
  for (const guestName of ["Test Mystery Guest", "Missing Guest"]) {
    expect((await req("login", { player: "guest", guestName, code: "wrong-code" })).status).toBe(401)
  }
  expect((await req("login", { player: "guest", guestName: "Test Mystery Guest", code })).status).toBe(200)
})
test("adding an existing canonical player to another roster never duplicates identity", async () => {
  const a = await admin()
  await req("add-player", { league: "CC", name: "Peter Tapio" }, a)
  const s = await (await req("state", undefined, a)).json()
  expect(s.players.filter((p: any) => p.id === "peter-tapio")).toHaveLength(1)
})
test("lines require admin, available players, unique positions, and detect concurrent edits", async () => {
  const a = await admin(),
    p = await player()
  await req("attendance", { game: future().key, status: "in", note: "" }, p)
  const body = { game: future().key, lines: { G: "jamon-holmgren" }, revision: 0 }
  expect((await req("lines", body, p)).status).toBe(403)
  expect((await req("lines", body, a)).status).toBe(200)
  expect((await req("lines", body, a)).status).toBe(409)
  expect((await req("lines", { ...body, revision: 1, lines: { G: "jamon-holmgren", "F1-C": "jamon-holmgren" } }, a)).status).toBe(400)
})
test("private backups restore state, keep live credentials, and reject malformed backups", async () => {
  const a = await admin()
  const backup = await (await req("backup", undefined, a)).json()
  expect(validBackup(backup)).toBe(true)
  expect(validBackup({ ...backup, state: { ...backup.state, games: { oops: {} } } })).toBe(false)
  expect((await req("restore", { backup: { oops: true } }, a)).status).toBe(400)
  app.store.change("state", blankState, (s) => {
    s.extraPlayers.test = { name: "Test User", teams: ["2026-fall-rec"] }
  })
  const unsafe = JSON.parse(JSON.stringify(backup).replace('"extraPlayers":{}', '"extraPlayers":{"__proto__":{"name":"Invalid","teams":[]}}'))
  expect((await req("restore", { backup: unsafe }, a)).status).toBe(400)
  expect(app.store.state().extraPlayers.test.name).toBe("Test User")
  expect((await req("restore", { backup: { ...backup, auth: blankAuth() } }, a)).status).toBe(200)
  expect(app.store.state().extraPlayers.test).toBeUndefined()
  expect(app.store.auth().teamCodeHash).toBe(codeHash)
  expect((await (await req("state", undefined, a)).json()).me.admin).toBe(true)
})
test("live writes stay disabled until persistent hosting is configured", async () => {
  app = new TeamApp(data, { dir, enabled: false, origin })
  expect((await req("admin-login", { password: "test-admin-long-password" })).status).toBe(503)
})
const html = (date = "11/21/2026", time = "10:30 PM") =>
  `<table><tr><td data-th="Date"><a href="../../schedule.aspx?facility_id=2042&amp;d=${date}">Date</a></td><td data-th="Home"><a>Suomi Poikas</a></td><td data-th="Away"><a>Caps N Taps</a></td><td data-th="Time/Status"><a href="../../games/99901/game.aspx">${time}</a></td></tr><tr><td data-th="Date"><a href="?d=12/5/2026">Date</a></td><td data-th="Home">Suomi Poikas</td><td data-th="Away">Pinecones</td><td data-th="Time/Status"><a href="/games/99902/game.aspx">9:00 PM</a></td></tr></table>`
test("MVIA parser reads game identity, Pacific date/time and refuses broken HTML", () => {
  expect(parseSchedule(html(), "Rec", "2026-fall-rec")[0]).toMatchObject({ id: "99901", date: "2026-11-21", time: "10:30 PM", vs: "Caps N Taps" })
  expect(() => parseSchedule("<html>broken</html>", "Rec", "x")).toThrow()
})
test("rescheduling preserves check-ins, lines and original game links", async () => {
  const original = globalThis.fetch
  try {
    let moved = false
    globalThis.fetch = (async () => new Response(html(moved ? "11/22/2026" : "11/21/2026", moved ? "9:00 PM" : "10:30 PM"))) as typeof fetch
    const key = fixtures(data, app.store.state()).find(g => g.league === "Rec" && g.date === "2026-11-21")!.key
    // Test with only the current Rec source; parser results for CC are irrelevant here.
    const subset = { ...data, seasons: data.seasons.filter((s) => s.leagueName === "Rec") } as typeof data
    const { ScheduleSync } = await import("./schedule")
    const sync = new ScheduleSync(app.store, subset)
    await sync.run()
    app.store.change("state", blankState, (s) => {
      gameState(s, key).attendance["jamon-holmgren"] = { status: "in", note: "Same game", updatedAt: "now" }
      gameState(s, key).lines = { G: "jamon-holmgren" }
    })
    moved = true
    await sync.run()
    const f = fixtures(subset, app.store.state()).find((f) => f.key === key)!
    expect(f.date).toBe("2026-11-22")
    expect(f.time).toBe("9:00 PM")
    expect(f.changedAt).toBeTruthy()
    expect(app.store.state().games[key].lines.G).toBe("jamon-holmgren")
    expect(app.store.state().games[key].attendance["jamon-holmgren"].note).toBe("Same game")
  } finally {
    globalThis.fetch = original
  }
})
test("a partial rink refresh preserves the other schedule and flags a removed future fixture", async () => {
  const original = globalThis.fetch
  const { ScheduleSync } = await import("./schedule")
  const syncedDate = "2099-12-05"
  const schedule = html("12/1/2099").replace("12/5/2026", "12/5/2099")
  let removed = false
  try {
    globalThis.fetch = (async (url) => {
      if (String(url).includes("3235401")) return new Response(null, { status: 503 })
      return new Response(removed ? schedule.replace("99902", "99903").replace("Pinecones", "Liquid Gold") : schedule)
    }) as typeof fetch
    const sync = new ScheduleSync(app.store, data)
    await sync.run()
    const first = app.store.state().schedule.find(f => f.id === "99902")!
    expect(first.date).toBe(syncedDate)
    expect(app.store.state().sync.error).toContain("CC")
    removed = true
    await sync.run()
    const state = app.store.state()
    expect(state.schedule.find(f => f.id === "99902")).toMatchObject({ key: first.key, unconfirmed: true })
    expect(state.schedule.some(f => f.id === "99903")).toBe(true)
  } finally {
    globalThis.fetch = original
  }
})
test("daily JSON backup remains valid and private on disk", () => {
  app.store.dailyBackup()
  const b = JSON.parse(readFileSync(join(dir, "backups", new Date().toISOString().slice(0, 10) + ".json"), "utf8"))
  expect(validBackup(b)).toBe(true)
})

test("player sessions persist and renew, while admin sessions expire after 12 hours", async () => {
  const playerCookie = await player()
  const adminCookie = await admin()
  expect((await req("state", undefined, playerCookie)).headers.get("set-cookie")).toContain("Max-Age=34560000")
  expect((await req("state", undefined, adminCookie)).headers.get("set-cookie")).toBeNull()
  expect(app.store.auth().sessions[digest(playerCookie.split("=")[1])].expires).toBeNull()
  const restarted = new TeamApp(data, { dir, enabled: true, origin })
  const realNow = Date.now
  try {
    Date.now = () => realNow() + 13 * 3600000
    expect(restarted.session(new Request(origin + "/team", { headers: { cookie: adminCookie } }))).toBeUndefined()
    expect(restarted.session(new Request(origin + "/team", { headers: { cookie: playerCookie } }))).toBeTruthy()
  } finally {
    Date.now = realNow
  }
})

test("one hashed team code signs in any selected roster player without individual enrollment", async () => {
  for (const id of ["jamon-holmgren", "mike-kulla", "peter-tapio"]) {
    const r = await req("login", { player: id, code })
    expect(r.status).toBe(200)
    const cookie = r.headers.get("set-cookie")!.split(";")[0]
    const state = await (await req("state", undefined, cookie)).json()
    expect(state.me.player).toBe(id)
  }
  expect(app.store.auth().pins).toEqual({})
  expect(readFileSync(join(dir, "auth.json"), "utf8")).not.toContain(code)
  expect(await Bun.password.verify(code, app.store.auth().teamCodeHash!)).toBe(true)
})

test("wrong shared codes are rejected and attempts remain limited after restart", async () => {
  for (let i = 0; i < 12; i++) {
    const player = i % 2 ? "jamon-holmgren" : "peter-tapio"
    expect((await req("login", { player, code: "wrong-code" })).status).toBe(401)
  }
  app = new TeamApp(data, { dir, enabled: true, origin })
  expect((await req("login", { player: "jamon-holmgren", code })).status).toBe(429)
})

test("admin can copy one prefilling team link; changing the code revokes old player sessions", async () => {
  const a = await admin(),
    p = await player()
  const r = await req("team-link", { code }, a)
  expect((await r.json()).link).toBe(origin + "/team#code=" + encodeURIComponent(code))
  expect((await req("team-link", { code: "wrong-code" }, a)).status).toBe(400)
  expect((await req("team-code", { code: "new-shared-code" }, a)).status).toBe(200)
  expect((await (await req("state", undefined, p)).json()).me).toBeNull()
  expect((await (await req("state", undefined, a)).json()).me.admin).toBe(true)
  expect((await req("login", { player: "jamon-holmgren", code })).status).toBe(401)
  expect((await req("login", { player: "jamon-holmgren", code: "new-shared-code" })).status).toBe(200)
})

test("individual PINs and setup links no longer log anyone in", async () => {
  expect((await req("login", { player: "jamon-holmgren", pin: "123" })).status).toBe(400)
  expect((await req("setup", { token: "a".repeat(64), pin: "123" })).status).not.toBe(200)
})
