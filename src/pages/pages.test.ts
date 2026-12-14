import { expect, test, describe } from "bun:test"
import { defaultStats, getData, populateGoalieStatsAggregates } from "../data/load"
import { gameDate, pacificDay } from "../utils/dates"
import { LeaguePage } from "./LeaguePage"
import { PlayerPage } from "./PlayerPage"
import { AllPlayersPage } from "./AllPlayersPage"
import { HomePage, upcomingPendingGames } from "./HomePage"
import { OpponentPage } from "./OpponentPage"

const data = getData()

async function html(res: Response | unknown) {
  if (!(res instanceof Response)) throw new Error("expected Response")
  return await res.text()
}

describe("LeaguePage", () => {
  test("uses each current team's official rink feed for webcal, ICS, and Google subscriptions", async () => {
    for (const [league, uid] of [["rec", "3235421"], ["cc", "3235401"]]) {
      const page = await html(LeaguePage(data, `2026/fall/${league}`))
      const section = page.match(/<ul class="schedule-links">([\s\S]*?)<\/ul>/)![1]
      const links = [...section.matchAll(/href="([^"]+)"/g)].map(m => m[1])
      const feed = `https://ezleagues.ezfacility.com/WebServices/TeamCalendar?UID=${uid}`
      expect(links).toHaveLength(3)
      expect(links).toContain(feed)
      expect(links).toContain(feed.replace("https:", "webcal:"))
      const google = new URL(links.find(link => link.startsWith("https://calendar.google.com/"))!)
      expect(google.searchParams.get("cid")).toBe(feed)
      expect(section).not.toContain("benchapp")
    }
  })

  test("points old seasons to the current team schedule", async () => {
    const page = await html(LeaguePage(data, "2026/spring/rec"))
    expect(page).toContain('<a href="/seasons/2026/fall/rec">View the current Rec schedule</a>')
    expect(page).not.toContain("ics.benchapp.com")
  })

  test("renders the Spring 2026 Rec season", async () => {
    const season = data.seasons.find((s) => s.year === 2026 && s.seasonName === "Spring" && s.leagueName === "Rec")!
    expect(season).toBeDefined()
    const slug = season.url.split("/").slice(2).join("/")
    const page = await html(LeaguePage(data, slug))

    expect(page).toContain("2026 Spring Rec")
    expect(page).toContain("Liquid Gold")
    expect(page).toContain("Thundersticks")
    // PIM column header
    expect(page).toContain(">PIM<")
    expect(page).toContain("Penalty minutes")
    expect(page).toContain("lost 4-5")
    expect(page).toContain("Championship game")
    // A known roster member should appear
    expect(page).toContain("Jayden Matson")
  })

  test("renders Fall 2026 Rec reports through December 12 and the arena-confirmed September 19 win", async () => {
    const season = data.seasons.find((s) => s.year === 2026 && s.seasonName === "Fall" && s.leagueName === "Rec")!
    expect(season).toBeDefined()
    const slug = season.url.split("/").slice(2).join("/")
    const page = await html(LeaguePage(data, slug))

    expect(page).toContain("2026 Fall Rec")
    expect(page).toContain("won 5-0")
    expect(page).toContain("Caps N Taps")
    expect(page).toContain("Brenna Matson&#39;s first game as a Poika.")
    expect(page).toContain("won 3-2")
    expect(page).toContain("won 7-0")
    expect(page).toContain("won 7-2")
    expect(page).toContain("won 1-0")
    expect(page).toContain("lost-ot 4-5")
    expect(page).toContain("won 9-0")
    expect(page).toContain("Dominant win.")
    expect(page).toContain("36-9")
    expect(page).toContain("estimated closer to 42-14")
    expect(page).toContain("Only our fourth loss to Caps N Taps all time.")
    expect(page).toContain('<span class="stat-number">93.3%</span>')
    expect(page).toContain("Upcoming")
    expect(page).toContain("9/12/2026")
    expect(season.wins).toBe(14)
    expect(season.losses).toBe(0)
    expect(season.ties).toBe(1)
    const september19 = season.games!.find((g) => g.date?.toISOString().startsWith("2026-09-19"))!
    expect(september19.stats).toBeUndefined()
    expect(september19.shotsUs).toBeUndefined()
    expect(september19.goalie).toBe("Jamon Holmgren")
    expect(september19.sisu).toBeUndefined()
    const october10 = season.games!.find((g) => g.date?.toISOString().startsWith("2026-10-10"))!
    expect(october10.goalie).toBe("Jamon Holmgren")
    const october31 = season.games!.find((g) => g.date?.toISOString().startsWith("2026-10-31"))!
    expect(october31).toMatchObject({
      vs: "Pinecones", us: 9, them: 0, result: "won", shotsUs: 38, shotsThem: 17, sisu: "Shane Matson",
      stats: {
        "Asa Storm": { goals: 3, assists: 1 }, "Logan Matson": { goals: 2, assists: 1 },
        "Myron Kinnunen": { goals: 1, assists: 2 }, "Cedric Holmgren": { goals: 1 },
        "Joel Mattila": { goals: 1 }, "Levi Estola": { goals: 1 }, "Dan Warren": { assists: 1 },
        "Shane Matson": { assists: 3 }, "Zacharias Snellman": { assists: 2 }, "Daniel Kulla": { penalties: 1 },
      },
    })
    expect(october31.goalie).toBe("Jamon Holmgren")
    const november7 = season.games!.find((g) => g.date?.toISOString().startsWith("2026-11-07"))!
    expect(november7).toMatchObject({
      vs: "Thundersticks", us: 8, them: 0, result: "won", shotsUs: 44, shotsThem: 23,
      goalie: "Jamon Holmgren", sisu: "Mike Kulla", notable: "Another great game by the Poikas!",
      stats: {
        "Levi Estola": { goals: 2 }, "Mike Kulla": { goals: 1 }, "Logan Matson": { goals: 1 },
        "Dan Warren": { goals: 1, assists: 2 }, "Shane Matson": { goals: 2, assists: 1 },
        "Joel Mattila": { goals: 1 }, "Zacharias Snellman": { assists: 3 }, "Asa Storm": { assists: 2, penalties: 1 },
      },
    })
    expect(page).toContain("won 8-0")
    expect(page).toContain("44-23")
    expect(page).toContain("Another great game by the Poikas!")
    const november14 = season.games!.find((g) => g.date?.toISOString().startsWith("2026-11-14"))!
    expect(november14).toMatchObject({
      vs: "Liquid Gold", us: 2, them: 0, result: "won", shotsUs: 33, shotsThem: 17,
      goalie: "Jamon Holmgren", sisu: "Matix Sarkela", notable: "Good game with a slightly shorter bench.",
      stats: {
        "Myron Kinnunen": { goals: 1 }, "Daniel Kulla": { goals: 1 },
        "Zacharias Snellman": { assists: 1, penalties: 1 }, "Peter Tapio": { assists: 2, penalties: 1 },
      },
    })
    expect(page).toContain("won 2-0")
    expect(page).toContain("33-17")
    const november21Games = season.games!.filter(g => g.date?.toISOString().startsWith("2026-11-21"))
    expect(november21Games).toHaveLength(1)
    expect(november21Games[0]).toMatchObject({
      vs: "Caps N Taps", us: 4, them: 2, result: "won", shotsUs: 46, shotsThem: 11,
      goalie: "Jamon Holmgren", sisu: "Shane Matson",
      notable: "10:55 PM — Matix got his first goal! Tough right down to the end.",
      stats: {
        "Matix Sarkela": { goals: 1 }, "Mike Kulla": { goals: 1 }, "Shane Matson": { goals: 1, penalties: 1 },
        "Asa Storm": { goals: 1, assists: 1 }, "Myron Kinnunen": { assists: 2 },
        "Zacharias Snellman": { assists: 1 }, "Joel Mattila": { assists: 1 },
      },
    })
    expect(page).toContain("won 4-2")
    expect(page).toContain("46-11")
    expect(page).toContain("10:55 PM")
    expect(page).toContain("Matix got his first goal!")
    const december5 = season.games!.filter(g => g.date?.toISOString().startsWith("2026-12-05"))
    expect(december5).toHaveLength(1)
    expect(december5[0]).toMatchObject({
      vs: "Pinecones", us: 11, them: 1, result: "won", shotsUs: 43, shotsThem: 15,
      goalie: "Jamon Holmgren", sisu: "Logan Matson",
    })
    expect(december5[0].stats).toEqual({
      "Brenna Matson": { goals: 1, assists: 1 }, "Logan Matson": { goals: 2 },
      "Zacharias Snellman": { goals: 2, assists: 3, penalties: 1 }, "Ethan Kulla": { goals: 1 },
      "Mike Kulla": { goals: 2 }, "Ryan Tapio": { goals: 1 }, "Peter Tapio": { goals: 1 },
      "Joel Mattila": { assists: 2 }, "Levi Estola": { assists: 1 },
      "Dan Warren": { assists: 1 }, "Daniel Kulla": { assists: 1 },
    })
    expect(page).toContain("won 11-1")
    expect(page).toContain("43-15")
    expect(page).toContain("Brenna scored her first goal and won every faceoff. One Poikas goal is uncredited.")
    const december12 = season.games!.filter(g => g.date?.toISOString().startsWith("2026-12-12"))
    expect(december12).toHaveLength(1)
    expect(december12[0]).toMatchObject({
      vs: "Thundersticks", us: 5, them: 3, result: "won", shotsUs: 34, shotsThem: 20,
      goalie: "Jamon Holmgren", sisu: "Cedric Holmgren",
    })
    expect(december12[0].stats).toEqual({
      "Zacharias Snellman": { goals: 1, assists: 1 },
      "Peter Tapio": { goals: 1 },
      "Mike Kulla": { goals: 2, penalties: 1 },
      "Daniel Kulla": { goals: 1 },
      "Cedric Holmgren": { assists: 4 },
      "Logan Matson": { assists: 1 },
    })
    expect(page).toContain("won 5-3")
    expect(page).toContain("34-20")

  })

  test("renders the Summer 2026 Rec exhibition series", async () => {
    const season = data.seasons.find((s) => s.year === 2026 && s.seasonName === "Summer" && s.leagueName === "Rec")!
    expect(season).toBeDefined()
    const slug = season.url.split("/").slice(2).join("/")
    const page = await html(LeaguePage(data, slug))

    expect(page).toContain("2026 Summer Rec")
    expect(page).toContain("won 6-1")
    expect(page).toContain("Reported as a 3-6 loss.")
    expect(page).toContain("<td>lost 3-6</td>")
  })

  test("renders the Fall 2026 CC reports through December 13, including the forfeit", async () => {
    const season = data.seasons.find((s) => s.year === 2026 && s.seasonName === "Fall" && s.leagueName === "CC")!
    expect(season).toBeDefined()
    const slug = season.url.split("/").slice(2).join("/")
    const page = await html(LeaguePage(data, slug))

    expect(page).toContain("2026 Fall CC")
    expect(page).toContain("Forfeited 0-1")
    expect(page).toContain("won 9-4")
    expect(page).toContain("lost 2-6")
    expect(page).toContain("lost 4-5")
    expect(page).toContain("lost 2-3")
    expect(page).toContain("won 3-2")
    expect(page).toContain("25-48")
    expect(page).toContain("won 4-1")
    expect(page).toContain("24-19")
    expect(page).toContain("Treven&#39;s first game back, with three points.")
    expect(page).toContain("Caleb scored a hat trick in his first game in six months.")
    expect(page).toContain("Ward&#39;s truck")
    expect(page).toContain("Gutsy win over a very good team!")
    expect(page).toContain("Brian")
    expect(page).toContain("Upcoming")
    expect(page).toContain("9/13/2026")
    expect(season.wins).toBe(5)
    expect(season.losses).toBe(8)
    expect(season.ties).toBe(2)
    const november8 = season.games!.find((g) => g.date?.toISOString().startsWith("2026-11-08"))!
    expect(november8).toMatchObject({
      vs: "CCCP", us: 2, them: 4, result: "lost", shotsUs: 20, shotsThem: 34,
      goalie: "Jamon Holmgren", notable: "Called up Dan Warren, Oren Matson, and Shane Matson to fill in.",
      stats: {
        "Scott Daniels": { goals: 1, assists: 1 }, "Treven Erickson": { goals: 1 },
        "Caleb Aring": { assists: 1 }, "Jared Matson": { assists: 1, penalties: 1 },
      },
    })
    expect(november8.sisu).toBeUndefined()
    expect(page).toContain("lost 2-4")
    expect(page).toContain("20-34")
    for (const name of ["Dan Warren", "Oren Matson", "Shane Matson"]) expect(season.roster).toContain(name)
    const november15Games = season.games!.filter((g) => g.date?.toISOString().startsWith("2026-11-15"))
    expect(november15Games).toHaveLength(1)
    const november15 = november15Games[0]
    expect(november15).toMatchObject({
      vs: "Local Legends", us: 5, them: 7, result: "lost", shotsUs: 19, shotsThem: 30,
      goalie: "Jamon Holmgren",
      stats: {
        "Sam Balto": { goals: 1, assists: 1 }, "Treven Erickson": { goals: 2 },
        "Scott Daniels": { goals: 1 }, "Caleb Aring": { goals: 1, assists: 1 },
        "Shane Matson": { assists: 1 }, "Asa Storm": { assists: 1 }, "Jared Matson": { assists: 1 },
        "Ryan Schaefer": { penalties: 1 },
      },
    })
    expect(november15.sisu).toBeUndefined()
    for (const name of ["Zacharias Snellman", "Dan Warren", "Shane Matson", "Asa Storm", "Oren Matson"]) expect(november15.notable).toContain(name)
    expect(season.roster).not.toContain("Zacharias Snellman")
    expect(season.roster).not.toContain("Asa Storm")
    expect(page).toContain("lost 5-7")
    expect(page).toContain("19-30")
    const november22Games = season.games!.filter(g => g.date?.toISOString().startsWith("2026-11-22"))
    expect(november22Games).toHaveLength(1)
    expect(november22Games[0]).toMatchObject({
      vs: "Bandits", us: 2, them: 3, result: "lost", shotsUs: 48, shotsThem: 20, goalie: "Jamon Holmgren",
      stats: {
        "Treven Erickson": { goals: 1, assists: 1 }, "Kevin Sarkela": { goals: 1, assists: 1 },
        "Jamon Holmgren": { assists: 1 }, "Russ Tapio": { penalties: 1 }, "Caleb Aring": { penalties: 1 },
      },
    })
    expect(november22Games[0].sisu).toBeUndefined()
    expect(page).toContain("48-20")
    const december6 = season.games!.filter(g => g.date?.toISOString().startsWith("2026-12-06"))
    expect(december6).toHaveLength(1)
    expect(december6[0]).toMatchObject({
      vs: "Jugs", us: 3, them: 10, result: "lost", shotsUs: 35, shotsThem: 24, goalie: "Jamon Holmgren",
      stats: {
        "Zacharias Snellman": { goals: 2 }, "Ryan Tapio": { goals: 1 }, "Asa Storm": { assists: 1 },
        "Nels Tapio": { assists: 1 }, "Kevin Sarkela": { penalties: 1 },
      },
    })
    expect(december6[0].sisu).toBeUndefined()
    expect(season.roster).not.toContain("Ryan Tapio")
    expect(page).toContain("lost 3-10")
    expect(page).toContain("35-24")
    expect(page).toContain("Rec call-ups Zacharias Snellman and Ryan Tapio")
    const december13 = season.games!.filter(g => g.date?.toISOString().startsWith("2026-12-13"))
    expect(december13).toHaveLength(1)
    expect(december13[0]).toMatchObject({
      vs: "Revolution", us: 4, them: 3, result: "won", shotsUs: 48, shotsThem: 18,
      goalie: "Jamon Holmgren", sisu: "Kevin Stepaniuk",
      stats: {
        "Treven Erickson": { goals: 2, assists: 1 }, "Nels Tapio": { goals: 1, assists: 1 },
        "Scott Daniels": { goals: 1 }, "Jared Matson": { assists: 2 }, "Jamon Holmgren": { assists: 1 },
      },
    })
    expect(season.roster).toContain("Kevin Stepaniuk")
    expect(season.roster).toContain("Mike Knowles")
    expect(page).toContain("won 4-3")
    expect(page).toContain("48-18")
    expect(page).toContain("Kevin Stepaniuk returned to the Poikas, and new free agent Mike Knowles joined the team.")
  })

  test("preserves missing CC stats and defaults goalies for played games", () => {
    const season = data.seasons.find((s) => s.year === 2026 && s.seasonName === "Fall" && s.leagueName === "CC")!
    const gameOn = (date: string) => season.games!.find((g) => g.date?.toISOString().startsWith(date))!

    expect(gameOn("2026-09-13").goalie).toBeUndefined()
    for (const date of ["2026-09-20", "2026-10-04", "2026-10-18"]) {
      expect(gameOn(date).goalie).toBe("Jamon Holmgren")
    }
    expect(gameOn("2026-09-13").stats).toBeUndefined()
    expect(gameOn("2026-09-13").shotsThem).toBeUndefined()
    expect(gameOn("2026-09-27").stats).toEqual({ "Russ Tapio": { goals: 1 }, "Scott Daniels": { goals: 1 } })
    expect(gameOn("2026-09-27").goalie).toBe("Jamon Holmgren")
    expect(gameOn("2026-10-11").goalie).toBe("Jamon Holmgren")
    expect(gameOn("2026-11-01")).toMatchObject({
      vs: "Revolution", us: 4, them: 1, result: "won", shotsUs: 24, shotsThem: 19,
      sisu: "AWOL", goalie: "Jamon Holmgren",
      stats: {
        "Treven Erickson": { goals: 2, assists: 1, penalties: 1 },
        "Nels Tapio": { goals: 1, assists: 1 },
        "Russ Tapio": { goals: 1, assists: 2 },
        "Ward Pearson": { assists: 1 },
      },
    })
  })

  test("includes the forfeit in the Jugs opponent record", async () => {
    const games = data.seasons.filter((s) => s.leagueName === "CC").flatMap((s) => s.games || []).filter((g) => g.vs === "Jugs")
    const expectedLosses = games.filter((g) => g.result === "lost").length + 1
    const page = await html(OpponentPage(data, "jugs"))

    expect(page).toMatch(new RegExp(`<th>All Time Losses</th>\\s*<td>${expectedLosses}</td>`))
    expect(page).toContain("forfeited 0-1")
  })

  test("renders the Spring 2026 CC season", async () => {
    const season = data.seasons.find((s) => s.year === 2026 && s.seasonName === "Spring" && s.leagueName === "CC")!
    expect(season).toBeDefined()
    const slug = season.url.split("/").slice(2).join("/")
    const page = await html(LeaguePage(data, slug))

    expect(page).toContain("2026 Spring CC")
    expect(page).toContain("Revolution")
    expect(page).toContain("CCCP")
    expect(page).toContain("Kyle Malstrom")
  })

  test("returns 404 response for unknown slug", () => {
    const res = LeaguePage(data, "not-a-real-slug")
    expect(res).toBeInstanceOf(Response)
    expect((res as Response).status).toBe(404)
  })
})

describe("HomePage", () => {
  test("keeps the double-champions photo and shows current season news instead of the old championship preview", async () => {
    const page = await html(HomePage(data))

    expect(page).toContain("Fall/Winter 2026</h1>")
    expect(page).toContain("poikas-rec-and-cc-2025-fall-double-championship.jpg")
    expect(page).toContain("Rec and CC teams celebrating their Fall 2025 championships")
    expect(page).toContain("Fall 2026 Rec team</a> is 14-0-1")
    expect(page).toContain("Fall 2026 CC team</a> is 5-8-2")
    expect(page).toContain("December 12 — won 5-3 vs Thundersticks")
    expect(page).toContain("December 13 — won 4-3 vs Revolution")
    expect(page).not.toContain("Championship Bound")
    expect(page).not.toContain("Spring Rec is headed")
    expect(page).not.toContain("Updated June 3, 2026")
    expect(page).not.toContain("Rec: #1 Seed")
  })

  test("keeps the latest CC result visible alongside Rec", async () => {
    const page = await html(HomePage(data))

    expect(page).toContain("December 13 — won 4-3 vs Revolution")
    expect(page).toContain("5-8-2")
  })

  test("shows the latest Fall Rec result and updated win rate", async () => {
    const page = await html(HomePage(data))

    expect(page).toContain("2026 Fall Rec")
    expect(page).toContain('<span class="mini-stat-number">93.3%</span>')
    expect(page).toContain("14-0-1")
    expect(page).toContain("Dec 12, won 5-3")
    expect(page).toContain("Sisu Cup: Cedric Holmgren")
  })

  test("skips pending games from before today", () => {
    const games = [
      { vs: "Old Pending", result: "pending" as const, date: new Date("2026-04-26") },
      { vs: "Today Pending", result: "pending" as const, date: new Date("2026-04-28") },
      { vs: "Future Pending", result: "pending" as const, date: new Date("2026-05-03") },
      { vs: "Finished", result: "won" as const, date: new Date("2026-05-10") },
    ]

    expect(upcomingPendingGames(games, new Date("2026-04-28T12:00:00-07:00")).map((g) => g.vs)).toEqual(["Today Pending", "Future Pending"])
  })
})

describe("PlayerPage", () => {
  test("Mike Kulla and Myron Kinnunen play right wing and defense", async () => {
    for (const name of ["Mike Kulla", "Myron Kinnunen"]) {
      const player = data.players.find(p => p.name === name)!
      expect(player.pos).toBe("RW/D")
      const page = await html(PlayerPage(data, player.slug))
      expect(page).toContain('<span class="page-hero-position">RW/D</span>')
    }
  })

  test("includes Brad's reported Fall CC goal and penalty", () => {
    const brad = data.players.find((p) => p.name === "Brad Wuori")!
    const fall2026 = brad.seasons.CC.find((s) => s.year === 2026 && s.seasonName === "Fall")!

    expect(fall2026.stats.goals).toBe(1)
    expect(fall2026.stats.penalties).toBe(1)
  })

  test("counts Jamon's Fall CC starts", () => {
    const jamon = data.players.find((p) => p.name === "Jamon Holmgren")!
    const fall2026 = jamon.seasons.CC.find((s) => s.year === 2026 && s.seasonName === "Fall")!

    expect(fall2026.stats.goalieGamesPlayed).toBe(14)
    expect(fall2026.stats.goalieRecord).toBe("5-7-2")
    expect(fall2026.stats.shotsAgainst).toBe(382)
    expect(fall2026.stats.goalsAgainst).toBe(58)
  })

  test("preserves alternate goalies, documented absences, and unplayed games", () => {
    const season = (year: number, seasonName: string, leagueName: string) => data.seasons.find((s) => s.year === year && s.seasonName === seasonName && s.leagueName === leagueName)!
    const game = (s: typeof data.seasons[number], date: string) => s.games!.find((g) => g.date?.toISOString().startsWith(date))!
    expect(game(season(2026, "Spring", "Rec"), "2026-02-14").goalie).toBe("Jamie Dugger")
    expect(game(season(2024, "Spring", "Rec"), "2024-04-13").goalie).toBeFalsy()
    expect(game(season(2026, "Spring", "CC"), "2026-02-08").goalie).toBe("Kyle Malstrom")
    expect(game(season(2026, "Fall", "CC"), "2027-01-03").goalie).toBeUndefined()
  })

  test("does not count missing scores as shutouts or zero-goal games", () => {
    const jamon = data.players.find((p) => p.name === "Jamon Holmgren")!
    const season = jamon.seasons.Rec.find((s) => s.year === 2019 && s.seasonName === "Fall")!
    expect(season.stats.goalieGamesPlayed).toBe(13)
    expect(season.stats.goalieGamesWithScore).toBe(6)
    expect(season.stats.shutouts).toBe(0)
    expect(season.stats.goalsAgainstAverage).toBe(2.33)
  })

  test("renders Joel Mattila's profile with career stats and PIM", async () => {
    const joel = data.players.find((p) => p.name === "Joel Mattila")!
    expect(joel).toBeDefined()
    const page = await html(PlayerPage(data, joel.slug))

    expect(page).toContain("Joel Mattila")
    expect(page).toContain("Career Goals")
    expect(page).toContain("Career PIM")
    // Season stats table header
    expect(page).toContain(">PIM<")
  })

  test("renders goalie-specific columns for Jamon Holmgren", async () => {
    const jamon = data.players.find((p) => p.name === "Jamon Holmgren")!
    expect(jamon).toBeDefined()
    const page = await html(PlayerPage(data, jamon.slug))

    expect(page).toContain("Jamon Holmgren")
    // goalie columns
    expect(page).toContain("GAA")
    expect(page).toContain("SV%")
  })

  test("renders goalie career stats for goalie player pages", async () => {
    const jamon = data.players.find((p) => p.name === "Jamon Holmgren")!
    const page = await html(PlayerPage(data, jamon.slug))

    expect(page).toContain("<th>Career GP</th>")
    expect(page).toContain("<th>Career WLT</th>")
    expect(page).toContain("<th>Career SV%</th>")
    expect(page).toContain("<th>Career SA/G</th>")
    expect(page).toContain("<th>Skater G-A-P</th>")
    expect(page).not.toContain("<th>Career Goals</th>")
  })

  test("counts Jamon's Fall 2026 Rec starts", () => {
    const jamon = data.players.find((p) => p.name === "Jamon Holmgren")!
    const fall2026 = jamon.seasons.Rec.find((s) => s.year === 2026 && s.seasonName === "Fall")!

    expect(fall2026.season.wins).toBe(14)
    expect(fall2026.stats.goalieGamesPlayed).toBe(14)
    expect(fall2026.stats.goalieRecord).toBe("13-0-1")
    expect(fall2026.stats.shotsAgainst).toBe(188)
    expect(fall2026.stats.goalsAgainst).toBe(17)
  })

  test("renders Rec, CC, and Career aggregate rows for goalie player pages", async () => {
    const jamon = data.players.find((p) => p.name === "Jamon Holmgren")!
    const page = await html(PlayerPage(data, jamon.slug))
    const careerTable = page.slice(page.indexOf("<h3>Career League Seasons</h3>"))

    expect(careerTable).toMatch(/<td>Rec<\/td>[\s\S]*?<td>90\.1%<\/td>[\s\S]*?<td>17\.4<\/td>/)
    expect(careerTable).toMatch(/<td>CC<\/td>[\s\S]*?<td>83\.7%<\/td>[\s\S]*?<td>28\.7<\/td>/)
    expect(careerTable).toMatch(/<td>Career<\/td>[\s\S]*?<td>87\.1%<\/td>[\s\S]*?<td>21\.4<\/td>/)
  })

  test("keeps skater career stats for non-goalie player pages", async () => {
    const joel = data.players.find((p) => p.name === "Joel Mattila")!
    const page = await html(PlayerPage(data, joel.slug))

    expect(page).toContain("<th>Career Goals</th>")
    expect(page).not.toContain("<th>Career GP</th>")
  })

  test("renders Rec, CC, and Career aggregate rows for skater player pages", async () => {
    const joel = data.players.find((p) => p.name === "Joel Mattila")!
    const page = await html(PlayerPage(data, joel.slug))
    const careerTable = page.slice(page.indexOf("<h3>Career League Seasons</h3>"))

    expect(careerTable).toMatch(/<td>Rec<\/td>[\s\S]*?<td>58<\/td>[\s\S]*?<td>60<\/td>[\s\S]*?<td>118<\/td>/)
    expect(careerTable).toMatch(/<td>CC<\/td>[\s\S]*?<td>13<\/td>[\s\S]*?<td>13<\/td>[\s\S]*?<td>26<\/td>/)
    expect(careerTable).toMatch(/<td>Career<\/td>[\s\S]*?<td>71<\/td>[\s\S]*?<td>73<\/td>[\s\S]*?<td>144<\/td>/)
  })

  test("uses arena goalie stats when game shot counts are missing", () => {
    const jamon = data.players.find((p) => p.name === "Jamon Holmgren")!
    const spring2023 = jamon.seasons.Rec.find((s) => s.year === 2023 && s.seasonName === "Spring")!
    expect(spring2023.stats.savePercentageFormatted).toBe("86.2%")
    expect(spring2023.stats.averageShotsAgainstFormatted).toBe("20.3")
    expect(spring2023.arenaGoalieSeasonStats?.save_percentage).toBe(0.862)
  })

  test("uses arena goalie stats for older Rec and CC seasons", () => {
    const jamon = data.players.find((p) => p.name === "Jamon Holmgren")!

    const recFall2021 = jamon.seasons.Rec.find((s) => s.year === 2021 && s.seasonName === "Fall")!
    expect(recFall2021.stats.savePercentageFormatted).toBe("90.2%")
    expect(recFall2021.stats.averageShotsAgainstFormatted).toBe("16.1")

    const ccFall2021 = jamon.seasons.CC.find((s) => s.year === 2021 && s.seasonName === "Fall")!
    expect(ccFall2021.stats.savePercentageFormatted).toBe("81.9%")
    expect(ccFall2021.stats.averageShotsAgainstFormatted).toBe("30.2")

    const ccSpring2022 = jamon.seasons.CC.find((s) => s.year === 2022 && s.seasonName === "Spring")!
    expect(ccSpring2022.stats.savePercentageFormatted).toBe("84.5%")
    expect(ccSpring2022.stats.averageShotsAgainstFormatted).toBe("27.4")
  })

  test("uses Kyle as the Spring 2026 CC default and preserves arena shot totals", () => {
    const kyle = data.players.find((p) => p.name === "Kyle Malstrom")!
    const spring2026 = kyle.seasons.CC.find((s) => s.year === 2026 && s.seasonName === "Spring")!

    expect(spring2026.season.games!.filter((g) => g.goalie === "Kyle Malstrom")).toHaveLength(17)
    expect(spring2026.stats.goalieGamesPlayed).toBe(17)
    expect(spring2026.stats.goalieRecord).toBe("12-3-2")
    expect(spring2026.stats.savePercentageFormatted).toBe("89.9%")
    expect(spring2026.stats.shutouts).toBe(1)
    expect(spring2026.arenaGoalieSeasonStats?.name).toBe("Kyle Malstrom")
  })

  test("keeps Fall 2022 CC goalie stats with Erik Benton", () => {
    const jamon = data.players.find((p) => p.name === "Jamon Holmgren")!
    const jamonFall2022 = jamon.seasons.CC.find((s) => s.year === 2022 && s.seasonName === "Fall")
    expect(jamonFall2022).toBeUndefined()

    const erik = data.players.find((p) => p.name === "Erik Benton")!
    const erikFall2022 = erik.seasons.CC.find((s) => s.year === 2022 && s.seasonName === "Fall")!
    expect(erikFall2022.stats.savePercentageFormatted).toBe("86.9%")
    expect(`${erikFall2022.arenaGoalieSeasonStats?.name} ${erikFall2022.arenaGoalieSeasonStats?.number}`).toContain("Erik Benton")
  })

  test("does not render fake goalie percentages for ignored seasons", async () => {
    const jamon = data.players.find((p) => p.name === "Jamon Holmgren")!
    const page = await html(PlayerPage(data, jamon.slug))

    expect(page).toMatch(/Rec 2020 Spring[\s\S]*?<td>1<\/td>\s*<td>1-0-0<\/td>\s*<td>-<\/td>\s*<td>-<\/td>\s*<td>-<\/td>/)
  })

  test("returns 404 for unknown player slug", () => {
    const res = PlayerPage(data, "no-such-player")
    expect(res).toBeInstanceOf(Response)
    expect((res as Response).status).toBe(404)
  })
})

describe("AllPlayersPage", () => {
  test("renders the all-players table with PIM column", async () => {
    const page = await html(AllPlayersPage(data))

    expect(page).toContain("All Players")
    expect(page).toContain(">PIM<")
    expect(page).toContain("Career penalty minutes")
    // Includes at least one well-known player
    expect(page).toContain("Joel Mattila")
    // Total player count rendered in stats card
    expect(page).toMatch(/<span class="stat-number">\d+<\/span>/)
  })
})

test("date-only games retain their date and upcoming games use the rink day", () => {
  expect(gameDate(new Date("2026-11-21"))).toBe("11/21/2026")
  expect(pacificDay(new Date("2026-11-22T06:55:00Z"))).toBe("2026-11-21")
})

test("goalie stats distinguish saving every recorded shot from missing shot data", () => {
  const stats = defaultStats()
  populateGoalieStatsAggregates(stats)
  expect(stats.savePercentageFormatted).toBe("-")
  Object.assign(stats, { goalsAgainst: 1, goalsAgainstEmptyNetters: 1, shotsAgainst: 17, goalieGamesWithShots: 1, goalieGamesWithScore: 2 })
  populateGoalieStatsAggregates(stats)
  expect(stats.savePercentageFormatted).toBe("100.0%")
  expect(stats.saves).toBe(17)
})
