import type { Game, Player, PlayerStats, PoikasData, Season } from "../types"
import { routePage } from "../route"
import { calendarLinks } from "../utils/calendar"
import { gameDate } from "../utils/dates"
import { img } from "../image"
import { renderRosterTable } from "../utils/renderRosterTable"
import { escapeHtml, fullPlayoffs, fullRecord, notableAbbr, shortenName } from "../utils/strings"

export function LeaguePage(data: PoikasData, slug: string) {
  const league = data.seasons.find((l) => l.url === "/seasons/" + slug.replace(/\/$/, ""))
  if (!league) return new Response(`League not found: ${slug}`, { status: 404 })

  const allSeasons = data.leagues[league.leagueName].seasons
  const { url, schedule, year, seasonName, leagueName, description, photos, wins, losses, ties, playoffs, videos, games, players, sidebar } = league
  const metaImage = img(photos?.[0] || "finland-flag-icon.png")
  const leagueStandingsHTML = schedule ? `<a href="${escapeHtml(schedule)}" target="_blank" rel="noopener noreferrer">MVIA</a>` : "-"
  const currentSeason = data.leagues[leagueName].current || allSeasons.at(-1)

  const statsFor = (player: Player) => player.seasons[leagueName]?.find((s) => s.season === league)?.stats
  const getValueCustom = (prop: keyof PlayerStats) => (player: Player) => {
    if (league.ignoreGoalieStats && goalieStatNeedsReliableSource(prop)) return "-"
    const seasonStats = statsFor(player)
    const s = seasonStats && seasonStats[prop]
    if (s === undefined || s === null) return "-"
    if (typeof s === "string") return s || "-"
    if (typeof s === "number" && isNaN(s)) return "-"
    return s
  }

  const getAgeCustom = (season: Season) => (player: Player) => {
    if (!player.born) return "-"
    return player.age(season.year) || "-"
  }

  const record = `${wins || 0}-${losses || 0}${ties ? `-${ties}` : ""}`
  const gamesPlayed = (wins || 0) + (losses || 0) + (ties || 0)
  const winPercentage = gamesPlayed ? (((wins || 0) / gamesPlayed) * 100).toFixed(1) : "0.0"

  return routePage({
    path: url,
    title: `${year} ${seasonName} ${leagueName}`,
    description: `Suomi Poikas league ${year} ${seasonName} ${leagueName}`,
    metaImage,
    sidebar: ``,
    main: `
      <!-- Hero Section -->
      <div class="league-hero page-hero">
        <div class="page-hero-content">
          <div class="page-hero-image">
            <a href="${metaImage}" target="_blank" rel="noopener noreferrer">
              <img
                src="${metaImage}"
                alt="${year} ${seasonName} ${leagueName} - League Photo"
                data-fallback="${img("000-placeholder.jpg")}"
              />
            </a>
          </div>
          <div class="page-hero-info">
            <h1 class="page-hero-name">${year} ${seasonName} ${leagueName}</h1>
            <div class="page-hero-details">
              <div class="stat-item">
                <span class="stat-number">${record}</span>
                <span class="stat-label">Record</span>
              </div>
              <div class="stat-item">
                <span class="stat-number">${winPercentage}%</span>
                <span class="stat-label">Win %</span>
              </div>
              <div class="stat-item">
                <span class="stat-number">${players?.length || 0}</span>
                <span class="stat-label">Players</span>
              </div>
            </div>
            <div class="page-hero-description">${escapeHtml(description || "")}</div>
          </div>
        </div>
      </div>

      <!-- Season Info Section -->
      <div class="content-section">
        <div class="content-grid">
          <div class="content-card">
            <h3>Season Results</h3>
            <div class="table-container">
              <table class="statsheet">
                <tr>
                  <th>Standings/Schedule</th>
                  <td>${leagueStandingsHTML || "-"}</td>
                </tr>
                <tr>
                  <th>Wins</th>
                  <td>${wins || "0"}</td>
                </tr>
                <tr>
                  <th>Losses</th>
                  <td>${losses || "0"}</td>
                </tr>
                <tr>
                  <th>Ties/OT Losses</th>
                  <td>${ties || "0"}</td>
                </tr>
                <tr>
                  <th>Playoffs Result</th>
                  <td>${playoffs || "-"}</td>
                </tr>
              </table>
            </div>
          </div>

          <div class="content-card">
            <h3>Team Schedule</h3>
            <p>Subscribe to our ${leagueName} schedule:</p>
            ${calendarLinks(url) || (currentSeason && currentSeason.url !== url ? `<p><a href="${currentSeason.url}">View the current ${leagueName} schedule</a></p>` : "<p>No calendar feed is available for this season.</p>")}
          </div>
        </div>
      </div>

      <!-- Videos Section -->
      ${
        videos && videos.length
          ? `
            <div class="videos-section">
              <h2>Videos</h2>
              <div class="videos">
                ${videos
                  .map(
                    (video) => `
                  <iframe
                    src="${video}"
                    title="YouTube video player"
                    frameborder="0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowfullscreen
                  ></iframe>
                `
                  )
                  .join("\n")}
              </div>
            </div>
          `
          : ""
      }

      <!-- Roster Section -->
      <div class="roster-section">
        <h2>Roster</h2>
        ${renderRosterTable({
          id: "roster",
          className: "roster",
          columns: [
            { th: "Photo", val: "imageHTML", width: 50, alt: "Player photo" },
            { th: "Name", val: "profileLink", alt: "Player name" },
            { th: "#", val: "number", width: 30, alt: "Jersey number" },
            { th: "Pos", val: "pos", width: 30, alt: "Position" },
            { th: "G", getValue: getValueCustom("goals"), width: 30, alt: "Goals" },
            { th: "A", getValue: getValueCustom("assists"), width: 30, alt: "Assists" },
            { th: "P", getValue: getValueCustom("points"), width: 30, xtra: true, alt: "Points" },
            { th: "PIM", getValue: getValueCustom("pim"), width: 30, xtra: true, alt: "Penalty minutes" },
            { th: "Ht", val: "ht", width: 30, xtra: true, alt: "Height" },
            { th: "Wt", val: "wt", width: 30, xtra: true, alt: "Weight" },
            { th: "Sh", val: "shoots", width: 30, xtra: true, alt: "Shoots left or right" },
            { th: "Yrs", val: "years", width: 30, xtra: true, alt: "Years with team" },
            { th: "Age", getValue: getAgeCustom(league), width: 30, xtra: true, alt: "Player age" },
          ],
          players: players?.filter((player) => player.pos !== "G") || [],
        })}

        <h3>Goalies</h3>
        <p>Save percentage and shots against per game use games with recorded shots.</p>
        ${renderRosterTable({
          id: "goalies",
          className: "roster",
          columns: [
            { th: "Photo", val: "imageHTML", width: 50, alt: "Player photo" },
            { th: "Name", val: "profileLink", alt: "Player name" },
            { th: "#", val: "number", width: 30, alt: "Jersey number" },
            { th: "Pos", val: "pos", width: 30, alt: "Position" },
            { th: "GP", width: 30, alt: "Games played as goalie", getValue: getValueCustom("goalieGamesPlayed") },
            { th: "WLT", width: 30, alt: "WLT", getValue: getValueCustom("goalieRecord") },
            { th: "GAA", width: 30, alt: "Goals against average", getValue: getValueCustom("goalsAgainstAverageFormatted") },
            { th: "SV%", width: 30, alt: "Save percentage", getValue: getValueCustom("savePercentageFormatted") },
            { th: "SA/G", width: 30, alt: "Shots against per game", getValue: getValueCustom("averageShotsAgainstFormatted") },
            { th: "SO", width: 30, alt: "Shutouts", getValue: getValueCustom("shutouts") },
            { th: "Shot data", alt: "Games with shot data", getValue: player => {
              const stats = statsFor(player)
              return !league.ignoreGoalieStats && stats?.goalieGamesPlayed ? `${stats.goalieGamesWithShots} of ${stats.goalieGamesPlayed}` : "-"
            } },
            { th: "Ht", val: "ht", width: 30, xtra: true, alt: "Height" },
            { th: "Wt", val: "wt", width: 30, xtra: true, alt: "Weight" },
            { th: "Sh", val: "shoots", width: 30, xtra: true, alt: "Shoots left or right" },
            { th: "Yrs", val: "years", width: 30, xtra: true, alt: "Years with team" },
            { th: "Age", getValue: getAgeCustom(league), width: 30, xtra: true, alt: "Player age" },
          ],
          players: players?.filter((player) => isGoaliePosition(player.pos)) || [],
        })}
      </div>

      <!-- Games Section -->
      <div class="games-section">
        <h2>Games</h2>
        <div class="table-container">
          <table id="games" class="roster">
            <thead>
              <tr>
                <th>Date</th>
                <th>Opponent</th>
                <th>Score</th>
                <th>Shots</th>
                <th>Sisu Cup</th>
                <th>Goalie</th>
                <th class="extra">Notable</th>
              </tr>
            </thead>
            <tbody>
              ${
                games?.length
                  ? games
                      .map(
                        (game) => `
                      <tr>
                        <td>${gameDate(game.date)}</td>
                        <td>${game.vsLink}</td>
                        <td>${gameScore(game)}</td>
                        <td>${gameShots(game)}</td>
                        <td>${(game.sisu && (players?.find((p) => p.name === game.sisu)?.shortProfileLink || shortenName(game.sisu))) || "-"}</td>
                        <td>${game.goaliePlayer?.shortProfileLink || shortenName(game.goalie)}</td>
                        <td class="extra notable">${notableAbbr(game.notable, 60)}</td>
                      </tr>
                    `
                      )
                      .join("\n")
                  : "<tr><td colspan='7'>No game data available for this season</td></tr>"
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- Previous Seasons Section -->
      <div class="previous-seasons-section">
        <h2>Previous Seasons</h2>
        <div class="table-container">
          <table id="previous-seasons" class="roster">
            <thead>
              <tr>
                <th>Season</th>
                <th>Record</th>
                <th>Playoffs</th>
              </tr>
            </thead>
            <tbody>
              ${allSeasons
                .map(
                  (season) => `
                      <tr>
                        <td><a href="${season.url}" class="${season.year === year && season.seasonName === seasonName ? "current" : ""}">${season.year} ${
                    season.seasonName
                  }</a></td>
                        <td>${fullRecord(season.wins, season.losses, season.ties)}</td>
                        <td>${fullPlayoffs(season.playoffs) || "-"}</td>
                      </tr>
                    `
                )
                .join("\n")}
            </tbody>
          </table>
        </div>
      </div>
    `,
  })
}

function goalieStatNeedsReliableSource(prop: keyof PlayerStats): boolean {
  return prop === "goalsAgainstAverageFormatted" || prop === "savePercentageFormatted" || prop === "averageShotsAgainstFormatted" || prop === "shutouts"
}

function isGoaliePosition(pos?: string): boolean {
  return !!pos?.split("/").includes("G")
}

function gameScore(game: Game) {
  if (game.result === "pending") return "Upcoming"
  if (game.result === "forfeited") return game.us !== undefined && game.them !== undefined ? `Forfeited ${game.us}-${game.them}` : "Forfeited"
  if (game.result === "cancelled") return "Cancelled"
  if (game.us !== undefined && game.them !== undefined) return `${game.result} ${game.us}-${game.them}`
  return game.result || "-"
}

function gameShots(game: Game) {
  if (game.shotsUs === undefined || game.shotsThem === undefined) return "-"
  return `${game.shotsUs}-${game.shotsThem}`
}
