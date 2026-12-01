import { escapeHtml } from "../utils/strings"
import type { Game, Player, PoikasData, PoikasDataRaw, PlayerSeason, ArenaSeasonStats, ArenaGoalieSeasonStats, SeasonName, LeagueName, Season, PlayerStats, PlayerGameStats } from "../types"
import { poikasData } from "./poikas"
import { img } from "../image"

const seasonsOrder: SeasonName[] = ["Spring", "Summer", "Fall"]
const levelsOrder: LeagueName[] = ["Rec", "CC"]

// Import historical data, parsed from MVIA website
import historicalRecStats from "./historical/hockey_stats_rec.json"
import historicalCStats from "./historical/hockey_stats_c.json"

const historicalSeasons: ArenaSeasonStats[] = Object.values(historicalRecStats).concat(Object.values(historicalCStats))

let _data: PoikasData
export function getData(): PoikasData {
  if (!_data) _data = processPoikasData(poikasData)
  return _data
}

function processPoikasData(dataRaw: PoikasDataRaw): PoikasData {
  const data: PoikasData = dataRaw as PoikasData
  data.players.sort(sortPlayers)
  data.seasons.sort(sortSeasons)
  data.seasons.forEach((season) => populateSeasonData(season, data))
  populateLeagueData(data)
  data.players.forEach((player) => populatePlayerData(player, data))
  // Only show players who have played in at least one season
  data.players = data.players.filter((p) => p.seasons.Rec.length > 0 || p.seasons.CC.length > 0)
  return data
}

function populateLeagueData(data: PoikasData) {
  const recSeasons: Season[] = data.seasons.filter((s) => s.leagueName === "Rec")
  const ccSeasons: Season[] = data.seasons.filter((s) => s.leagueName === "CC")
  data.leagues = {
    Rec: {
      name: "Rec",
      seasons: recSeasons,
      current: recSeasons.findLast((s) => s.current),
    },
    CC: {
      name: "CC",
      seasons: ccSeasons,
      current: ccSeasons.findLast((s) => s.current),
    },
  }
}

// Sort players by name
function sortPlayers(a: Player, b: Player): number {
  return a.name.localeCompare(b.name)
}

// Sort leagues by year, season, and level
function sortSeasons(a: Season, b: Season): number {
  if (a.year !== b.year) return a.year - b.year
  if (a.seasonName !== b.seasonName) return seasonsOrder.indexOf(a.seasonName) - seasonsOrder.indexOf(b.seasonName)
  return levelsOrder.indexOf(a.leagueName) - levelsOrder.indexOf(b.leagueName)
}

export function isPlayed(game: Game) {
  return game.result === "won" || game.result === "lost" || game.result === "lost-ot" || game.result === "tied"
}

export function resolveScoring(goals: number, assists: number, arena?: { goals: number; assists: number }) {
  return arena && arena.goals + arena.assists >= goals + assists ? { goals: arena.goals, assists: arena.assists } : { goals, assists }
}

function populateSeasonData(season: Season, data: PoikasData) {
  const players: Player[] = data.players

  // the "pending" playoffs status mean it's a current season
  season.current = season.playoffs === "pending"

  // url for the league page
  season.url = `/seasons/${season.year}/${season.seasonName.toLowerCase()}/${season.leagueName.toLowerCase()}`
  season.link = `<a href="${season.url}">${season.leagueName} ${season.year} ${season.seasonName}</a>`

  // Add historical data to the league
  season.arenaReportedStats = historicalSeasons.find((h) => h.year === season.year && h.season === season.seasonName && arenaLeagueMatchesSeason(h.league, season.leagueName))

  // Add all roster players
  if (!season.players) season.players = []
  season.roster.forEach((playerName: string) => {
    const player: Player | undefined = players.find((p) => p.name === playerName)
    if (!player) return
    season.players!.push(player)
  })

  // for leagues with games listed, calculate w/l/t
  if (season.games) {
    season.wins = season.games.filter((g) => g.result === "won").length
    season.losses = season.games.filter((g) => g.result === "lost" || g.result === "forfeited").length
    season.ties = season.games.filter((g) => g.result === "tied" || g.result === "lost-ot").length

    // populate game data for this season
    season.games.forEach((game) => populateGameData(game, season, data))
  }
}

// Attach all the data for a particular game
function populateGameData(game: Game, season: Season, data: PoikasData) {
  if (!season.players) throw new Error("Season requires players to be populated before games")

  // attach the current season to each game in that season
  game.season = season
  // attach the sisu player, if found
  game.sisuPlayer = data.players.find((p) => p.name === game.sisu)
  // attach the goalie player, if found
  game.goaliePlayer = data.players.find((p) => p.name === game.goalie)
  // link to opponent page
  game.vsURL = `/vs/${opponentSlug(game.vs)}`
  game.vsLink = `<a href="${game.vsURL}">${escapeHtml(game.vs)}</a>`
}

// Add all the data for a particular player
const arenaNameAliases: Record<string, string> = {
  "matthew bromley": "matt bromley",
  "gabriel estola": "gabe estola",
  "trevoen erickson": "treven erickson",
}

export function findArenaSkaterStats(player: Player, season: Season) {
  return season.arenaReportedStats?.players.find(entry => {
    const name = entry.name.trim().toLowerCase()
    return (arenaNameAliases[name] || name) === player.name.toLowerCase()
  })
}

function populatePlayerData(player: Player, data: PoikasData) {
  // attach seasons to each player for convenience
  player.seasons = { Rec: [], CC: [] }
  player.activeSeasons = {}
  player.championships = 0

  if (!player.careerStats) player.careerStats = defaultStats()
  const cs: PlayerStats = player.careerStats

  data.seasons.forEach((season) => {
    const rostered = season.roster.includes(player.name)
    const appeared = season.games?.some(game => isPlayed(game) && (game.goalie === player.name || Object.hasOwn(game.stats || {}, player.name)))
    if (!rostered && !appeared) return

    // create a player season object for this player and season
    const playerSeason: PlayerSeason = {
      year: season.year,
      seasonName: season.seasonName,
      leagueName: season.leagueName,
      season: season,
      stats: defaultStats(),
    }

    // Shortcut for season stats
    const ss: PlayerStats = playerSeason.stats

    // add the player season to the player's seasons
    player.seasons[season.leagueName].push(playerSeason)

    // if this is a current season, mark the player as active and add to active seasons
    if (rostered && season.current) {
      player.active = true
      player.activeSeasons[season.leagueName] = playerSeason
    }

    // did we win a championship this season?
    if (rostered && season.playoffs === "champions") player.championships += 1

    // calculate the player's stats for this season
    let seasonGoals: number = 0
    let seasonAssists: number = 0
    let seasonPenalties: number = 0

    season.games?.forEach((game) => {
      if (!isPlayed(game)) return
      // did the player play goalie in this game?
      if (game.goalie === player.name) {
        ss.goalieGamesPlayed += 1
        if (game.them !== undefined) ss.goalieGamesWithScore += 1
        if (game.shotsThem !== undefined && game.them !== undefined) {
          ss.goalieGamesWithShots += 1
          ss.shotsFor += game.shotsUs || 0
          ss.shotsAgainst += game.shotsThem
          ss.goalsAgainstWithShots += game.them - (game.goalsAgainstEmptyNetters || 0)
        }
        ss.goalsAgainstEmptyNetters += game.goalsAgainstEmptyNetters || 0
        ss.goalsAgainst += game.them || 0
        if (game.them === 0) ss.shutouts += 1
        if (game.result === "won") ss.goalieWins += 1
        if (game.result === "lost") ss.goalieLosses += 1
        if (game.result === "lost-ot" || game.result === "tied") ss.goalieTies += 1
      }

      if (!game.stats) return

      // get the player's stats for this game
      const pgs: PlayerGameStats = game.stats[player.name]
      if (!pgs) return

      // add to the season totals
      seasonGoals += pgs?.goals || 0
      seasonAssists += pgs?.assists || 0
      seasonPenalties += pgs?.penalties || 0
    })

    cs.teamWins += playerSeason.season.wins || 0
    cs.teamLosses += playerSeason.season.losses || 0
    cs.teamTies += playerSeason.season.ties || 0

    // Find the historical data for this season
    const arenaStats = findArenaSkaterStats(player, season)
    playerSeason.arenaPlayerSeasonStats = arenaStats

    const scoring = resolveScoring(seasonGoals, seasonAssists, arenaStats)
    ss.goals = scoring.goals
    ss.assists = scoring.assists
    ss.points = ss.goals + ss.assists
    ss.penalties = seasonPenalties
    ss.pim = seasonPenalties * 3

    const arenaGoalie = findArenaGoalieStats(player, season)
    if (arenaGoalie) playerSeason.arenaGoalieSeasonStats = arenaGoalie
    if (arenaGoalie && ss.goalieGamesWithShots === 0) applyArenaGoalieStats(ss, arenaGoalie)

    populateGoalieStatsAggregates(ss)

    // Add totals for player's career
    cs.goals += ss.goals
    cs.assists += ss.assists
    cs.points += ss.points
    cs.penalties += ss.penalties
    cs.pim += ss.pim
    if (season.ignoreGoalieStats) return
    cs.goalieGamesPlayed += ss.goalieGamesPlayed
    cs.goalieGamesWithScore += ss.goalieGamesWithScore
    cs.goalieGamesWithShots += ss.goalieGamesWithShots
    cs.shotsFor += ss.shotsFor
    cs.shotsAgainst += ss.shotsAgainst
    cs.goalsAgainst += ss.goalsAgainst
    cs.goalsAgainstWithShots += ss.goalsAgainstWithShots
    cs.goalsAgainstEmptyNetters += ss.goalsAgainstEmptyNetters
    cs.shutouts += ss.shutouts
    cs.goalieWins += ss.goalieWins
    cs.goalieLosses += ss.goalieLosses
    cs.goalieTies += ss.goalieTies
  })

  populateGoalieStatsAggregates(cs)

  cs.record = `${cs.teamWins}-${cs.teamLosses}-${cs.teamTies}`

  // how many active calendar years has this player played?
  const activeYears = [...new Set(Object.values(player.seasons).flatMap((seasons) => seasons.map((s) => s.year)))]

  player.years = activeYears.length
  player.startYear = activeYears[0]
  player.endYear = activeYears[activeYears.length - 1]

  player.age = ageFunction

  player.shortName = player.name.split(" ")[0] + " " + (player.name.split(" ")[1]?.charAt(0) || "")

  // player slug (for URLs)
  player.slug = slugify(player.name)

  // player image URL and HTML
  player.imageURL = img(`players/${player.slug}.jpg`)
  player.imageHTML = `<img src="${player.imageURL}" alt="${escapeHtml(player.name)}" loading="lazy" data-fallback="${img("000-placeholder.jpg")}">`

  // player profile URL
  player.profileURL = `/players/${player.slug}`
  player.profileLink = `<a href="${player.profileURL}">${escapeHtml(player.name)}</a>`
  player.shortProfileLink = `<a href="${player.profileURL}">${escapeHtml(player.shortName)}</a>`
}

export function findArenaGoalieStats(player: Player, season: Season): ArenaGoalieSeasonStats | undefined {
  if (season.ignoreGoalieStats) return undefined
  return season.arenaReportedStats?.goalies.find((g) => arenaGoalieMatchesPlayer(g, player))
}

function arenaLeagueMatchesSeason(arenaLeague: string, seasonLeague: LeagueName): boolean {
  return arenaLeague === seasonLeague || (arenaLeague === "C" && seasonLeague === "CC")
}

export function arenaGoalieMatchesPlayer(arena: ArenaGoalieSeasonStats, player: Player): boolean {
  if (arena.name === player.name) return true
  const [first, ...rest] = player.name.split(" ")
  const last = rest.join(" ")
  if (!first || arena.name !== first) return false
  if (!last) return true
  const label = `${arena.name} ${arena.number}`.toLowerCase()
  return label.includes(last.split(" ")[0].toLowerCase())
}

function applyArenaGoalieStats(stats: PlayerStats, arena: ArenaGoalieSeasonStats) {
  const shotsOnGoal = arena.saves + arena.goals_against
  if (stats.goalieGamesPlayed === 0) stats.goalieGamesPlayed = arena.games_played
  if (stats.goalieWins === 0 && stats.goalieLosses === 0 && stats.goalieTies === 0) {
    stats.goalieWins = arena.wins
    stats.goalieLosses = arena.losses
    stats.goalieTies = arena.ot_losses
  }
  if (stats.goalsAgainst === 0) stats.goalsAgainst = arena.goals_against
  if (stats.goalieGamesWithScore === 0) stats.goalieGamesWithScore = arena.games_played
  stats.shotsAgainst = shotsOnGoal
  stats.goalsAgainstWithShots = arena.goals_against
  stats.goalieGamesWithShots = arena.games_played
  stats.shutouts = Math.max(stats.shutouts, arena.shutouts)
}

// Goalie stats aggregates based on totals
export function populateGoalieStatsAggregates(stats: PlayerStats) {
  const gp: number = stats.goalieGamesWithScore
  const gws: number = stats.goalieGamesWithShots
  const sa: number = stats.shotsAgainst
  const ga: number = stats.goalsAgainst - stats.goalsAgainstEmptyNetters
  const gaw = stats.goalsAgainstWithShots
  const gw: number = stats.goalieWins
  const gl: number = stats.goalieLosses
  const gt: number = stats.goalieTies
  stats.savePercentage = sa > 0 ? Number((((sa - gaw) / sa) * 100).toFixed(1)) : 0
  if (gws > 0) stats.averageShotsAgainst = parseFloat((sa / gws).toFixed(1))
  stats.goalsAgainstAverage = gp > 0 ? parseFloat((ga / gp).toFixed(2)) : 0
  stats.goalieRecord = `${gw}-${gl}-${gt}`
  stats.saves = sa - gaw

  stats.goalsAgainstAverageFormatted = gp > 0 ? stats.goalsAgainstAverage.toFixed(2) : "-"
  stats.savePercentageFormatted = sa > 0 ? stats.savePercentage.toFixed(1) + "%" : "-"
  stats.averageShotsAgainstFormatted = gws > 0 ? stats.averageShotsAgainst.toFixed(1) : "-"
}

export function gamesAgainstOpponent(data: PoikasData, slug: string) {
  // Find all the games against that opponent across rec and C seasons
  const recGames: Game[] = []
  const cGames: Game[] = []
  data.seasons.forEach((league) => {
    if (!league.games) return

    league.games?.forEach((game) => {
      if (game.vs && opponentSlug(game.vs) === opponentSlug(slug)) {
        if (league.leagueName === "Rec") recGames.push(game)
        if (league.leagueName === "CC") cGames.push(game)
      }
    })
  })
  return [recGames, cGames]
}

export function opponentSlug(name: string) {
  const slug = slugify(name)
  if (slug === "cap-taps") return "caps-n-taps"
  if (slug === "deadguys") return "dead-guys"
  if (slug === "pinecones-cc") return "pinecones"
  return slug
}

export function slugify(text: string) {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-") // replace spaces with -
    .replace(/[^\w-]+/g, "") // remove all non-word chars
    .replace(/--+/g, "-") // replace multiple - with single -
}

function ageFunction(this: Player, inYear?: number | undefined) {
  if (!this.born) return undefined
  if (!inYear) inYear = new Date().getFullYear()
  let age = inYear - this.born - 1
  // We have to decide whether to round up or down since we don't have the exact date.
  // For most, we round down. But for the younger guys, we round up.
  if (age < 24) age += 1
  return age
}

export function defaultStats(): PlayerStats {
  return {
    goals: 0,
    assists: 0,
    points: 0,
    penalties: 0,
    pim: 0,
    goalieGamesPlayed: 0,
    goalieGamesWithScore: 0,
    goalieGamesWithShots: 0,
    goalieWins: 0,
    goalieLosses: 0,
    goalieTies: 0,
    goalieRecord: "",
    shotsFor: 0,
    shotsAgainst: 0,
    goalsAgainst: 0,
    goalsAgainstWithShots: 0,
    goalsAgainstEmptyNetters: 0,
    savePercentage: 0,
    goalsAgainstAverage: 0,
    averageShotsAgainst: 0,
    shutouts: 0,
    saves: 0,
    goalsAgainstAverageFormatted: "",
    savePercentageFormatted: "",
    averageShotsAgainstFormatted: "",
    teamWins: 0,
    teamLosses: 0,
    teamTies: 0,
    record: "",
  }
}
