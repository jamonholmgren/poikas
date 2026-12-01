/* Small, phone-first UI. The server owns identity, permissions and every save. */
const app = document.querySelector("#app")
const notice = document.querySelector("#notice")
const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])
let state,
  selectedPlayer = "",
  busy = false
let sharedCode = new URLSearchParams(location.hash.slice(1)).get("code") || ""
if (location.hash) history.replaceState(null, "", location.pathname + location.search)
let period = "upcoming",
  gameTab = "attendance"
const flash = (message, error = false) => {
  notice.textContent = message
  notice.className = error ? "error visible" : "visible"
  clearTimeout(flash.timer)
  flash.timer = setTimeout(() => (notice.className = ""), 6000)
}
async function post(path, value) {
  const res = await fetch("/team/api/" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(value) })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || "Could not save. Please try again.")
  return data
}
async function load() {
  try {
    const res = await fetch("/team/api/state" + location.search, { cache: "no-store" })
    state = await res.json()
    if (!res.ok) throw new Error(state.error)
    render()
    app.setAttribute("aria-busy", "false")
  } catch (e) {
    app.innerHTML = `<section class="panel"><h1>Couldn’t load the locker room</h1><p>${esc(e.message)}</p><button id="retry">Try again</button></section>`
    document.querySelector("#retry").onclick = load
  }
}
function go(path) {
  selectedPlayer = ""
  gameTab = "attendance"
  history.pushState(null, "", path)
  load()
  window.scrollTo(0, 0)
}
window.onpopstate = () => {
  selectedPlayer = ""
  load()
}
const dateLabel = (date) =>
  /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(date + "T12:00:00Z"))
    : "Date unrecorded"
const gameLink = (key) => "/team?game=" + encodeURIComponent(key)
const displayTime = (game) => (game.time ? game.time + " Pacific" : "Time not listed — check MVIA")
const rowName = (id) => state.game?.attendance.find((p) => p.id === id)?.name || id
function render() {
  if (!state.enabled) {
    app.innerHTML = '<section class="login panel"><h1>Locker Room</h1><p role="status">The Locker Room isn’t open yet.</p><p><a href="/">View scores and schedules</a></p></section>'
    return
  }
  if (!state.me) {
    const admin = location.pathname === "/team/admin"
    if (admin ? !state.adminReady : !state.teamReady) {
      app.innerHTML = `<section class="login panel"><h1>${admin ? "Admin Sign In" : "Locker Room Sign In"}</h1><p role="status">${admin ? "Admin sign-in isn’t set up yet." : "The team code isn’t set up yet."}</p><p>${admin ? '<a href="/team" data-nav>Player sign in</a>' : '<a href="/team/admin" data-nav>Admin sign in</a>'}</p></section>`
      bind()
      return
    }
    app.innerHTML = `<section class="login panel"><h1>${admin ? "Admin Sign In" : "Locker Room Sign In"}</h1><p>${admin ? "Manage attendance, lines, and the team code." : "Check in and see who’s playing."}</p>
    <form id="${admin ? "admin-login" : "login"}">${admin ? '<label>Admin password<input name="password" type="password" autocomplete="current-password" required></label>' : `<label>Your player<select name="player" required><option value="">Choose your name</option>${state.players.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}<option value="guest">I’m filling in</option></select></label><label id="guest-name" hidden>Your name as listed by the team admin<input name="guestName" maxlength="80" autocomplete="name"></label><label>Team code<input name="code" type="password" minlength="4" maxlength="32" autocomplete="current-password" value="${esc(sharedCode)}" required></label>`}<button>Sign in</button></form>
    <p class="muted">${admin ? '<a href="/team" data-nav>Player sign in</a>' : "Choose your name and enter the shared team code. Your phone will remember you."}</p>${admin ? "" : '<a class="quiet" href="/team/admin" data-nav>Admin sign in</a>'}</section>`
    bind()
    return
  }
  const nav = `<div class="account"><span>${esc(state.me.name)}</span><div>${state.me.admin ? '<a href="/team/admin" data-nav>Admin</a> · ' : ""}<button class="text-button" data-logout>Sign out</button></div></div>`
  if (location.pathname === "/team/admin" && state.me.admin) {
    app.innerHTML = nav + adminPage()
    bind()
    return
  }
  if (state.game) {
    app.innerHTML = nav + gamePage()
    bind()
    return
  }
  const season = state.seasons.find((s) => s.key === state.selectedSeason)
  let games = state.games.filter((g) =>
    period === "upcoming" ? g.date >= state.today && g.result === "pending" && !g.cancelled : g.date < state.today || g.result !== "pending" || g.cancelled,
  )
  if (period === "past") games = games.toReversed()
  app.innerHTML =
    nav +
    `<section class="intro"><p class="eyebrow">REC AND CC</p><h1>Games</h1><p>Let the team know you’re coming.</p></section><div class="filters"><div class="segmented">${["Rec", "CC"].map((l) => `<button class="${season?.league === l ? "active" : ""}" data-team="${l}" aria-pressed="${season?.league === l}">${l}</button>`).join("")}</div><label class="season-picker"><span class="sr-only">Season</span><select id="season">${state.seasons
      .filter((s) => s.league === season?.league)
      .map((s) => `<option value="${esc(s.key)}" ${s.key === state.selectedSeason ? "selected" : ""}>${esc(s.name)}</option>`)
      .join(
        "",
      )}</select></label></div><div class="tabs"><button data-period="upcoming" aria-pressed="${period === "upcoming"}" class="${period === "upcoming" ? "active" : ""}">Upcoming</button><button data-period="past" aria-pressed="${period === "past"}" class="${period === "past" ? "active" : ""}">Past games</button></div><div class="game-list">${games.length ? games.map((g) => `<a class="game-card" href="${gameLink(g.key)}" data-nav><div><p class="eyebrow">${esc(g.league)} · ${esc(dateLabel(g.date))}</p><h2>vs ${esc(g.vs)}</h2><p>${g.cancelled ? "Cancelled" : esc(displayTime(g))}${g.score ? " · " + esc(g.score) : ""}</p>${g.unconfirmed ? '<span class="change">Confirm with team</span>' : g.changedAt ? '<span class="change">Schedule updated</span>' : ""}</div><div class="game-count"><strong>${g.in}</strong><span>IN</span><small>${g.unknown} unanswered</small></div><span class="arrow">↗</span></a>`).join("") : '<section class="panel"><h2>No games here yet.</h2><p>Try the other team or season.</p></section>'}</div>${syncInfo()}`
  bind()
}
function syncInfo() {
  return `<p class="sync">Times are Pacific · MVIA refreshes daily at 10 a.m.<br>${state.sync.lastSuccess ? "Last refreshed " + esc(new Date(state.sync.lastSuccess).toLocaleString("en-US", { timeZone: "America/Los_Angeles" })) + " Pacific" : "Using the saved schedule."}${state.sync.error ? " · Refresh unavailable; keeping the saved schedule." : ""}</p>`
}
function gamePage() {
  const g = state.game,
    me = g.attendance.find((p) => p.id === state.me.player),
    inPlayers = g.attendance.filter((p) => p.status === "in"),
    myNote = me?.note || ""
  return `<a class="back" href="/team?season=${esc(state.selectedSeason)}" data-nav>← All games</a><section class="game-hero"><p class="eyebrow">${esc(g.league)} · ${esc(dateLabel(g.date))}</p><h1>Poikas <span>vs</span><br>${esc(g.vs)}</h1><p class="time">${g.cancelled ? "Cancelled" : esc(displayTime(g))}${g.score ? " · " + esc(g.score) : ""}</p>${g.unconfirmed ? '<p class="alert">This game is missing from the rink schedule. Confirm with the team before heading out.</p>' : g.changedAt ? '<p class="alert">MVIA has updated this game’s schedule. The time above is the latest saved time.</p>' : ""}<button class="secondary" id="reminder">Copy reminder & link</button></section><div class="tabs"><button data-game-tab="attendance" aria-pressed="${gameTab === "attendance"}" class="${gameTab === "attendance" ? "active" : ""}">Attendance</button><button data-game-tab="lines" aria-pressed="${gameTab === "lines"}" class="${gameTab === "lines" ? "active" : ""}">Lines</button></div><div ${gameTab === "attendance" ? "" : "hidden"}>
  ${me ? `<section class="panel my-response"><div class="section-heading"><h2>You’re ${me.status === "unknown" ? "not checked in yet" : me.status === "in" ? "in ✓" : "out"}.</h2>${me.recorded ? '<span class="pill">Stats recorded</span>' : ""}</div><form id="attendance"><div class="answer-buttons"><button name="status" value="in" class="${me.status === "in" ? "chosen-in" : "secondary"}" ${g.cancelled ? "disabled" : ""}>✓ I’m in</button><button name="status" value="out" class="${me.status === "out" ? "chosen-out" : "secondary"}" ${me.recorded || g.cancelled ? "disabled" : ""}>I’m out</button></div><label>Optional note<textarea name="note" maxlength="300" placeholder="Running late, need a ride…">${esc(myNote)}</textarea></label><p class="muted">${me.recorded ? "Your game stats count you as In." : "Tap In or Out to save your response and note."}</p></form></section>` : state.me.admin ? "" : '<p class="alert">You’re not on this game’s roster. Ask the admin to add you as a fill-in.</p>'}
  <section class="panel"><div class="section-heading"><h2>The roster</h2><span class="pill">${inPlayers.filter((p) => !p.goalie).length} skaters · ${inPlayers.filter((p) => p.goalie).length} goalies in</span></div><div class="roster-summary"><span><b>${g.in}</b> In</span><span><b>${g.out}</b> Out</span><span><b>${g.unknown}</b> No answer</span></div>${[
    "in",
    "unknown",
    "out",
  ]
    .map(
      (status) =>
        `<h3 class="group-label">${{ in: "IN", out: "OUT", unknown: "NOT ANSWERED" }[status]}</h3><div class="roster-rows">${
          g.attendance
            .filter((p) => p.status === status)
            .map(
              (p) =>
                `<div class="player-row"><div><strong>${esc(p.name)}</strong>${p.goalie ? '<span class="badge">G</span>' : ""}${p.recorded ? '<small class="recorded">Stats recorded</small>' : ""}${p.note ? `<p class="player-note">${esc(p.note)}</p>` : ""}</div>${state.me.admin ? `<button class="small secondary" data-edit="${esc(p.id)}">Edit</button>` : ""}</div>`,
            )
            .join("") || '<p class="muted">None</p>'
        }</div>`,
    )
    .join(
      "",
    )}${state.me.admin ? '<form id="guest" class="inline-form"><label>Add a fill-in for this game<input name="name" list="known-players" maxlength="80" placeholder="Player’s full name" required></label><button class="secondary">Add</button></form>' : ""}</section>
  </div><section class="panel" ${gameTab === "lines" ? "" : "hidden"}><div class="section-heading"><h2>Lines</h2><button class="small secondary" id="copy-lines">Copy lines</button></div>${
    state.me.admin
      ? `<p class="muted">Tap a player, then a spot. Tap a filled spot to return them to the bench. Changes save immediately.</p><div class="bench">${
          inPlayers
            .filter((p) => !Object.values(g.lines).includes(p.id))
            .map((p) => `<button class="player-chip ${selectedPlayer === p.id ? "selected" : ""}" data-pick="${esc(p.id)}">${esc(p.name)}</button>`)
            .join("") || '<p class="muted">Everyone is assigned, or no players are in yet.</p>'
        }</div>`
      : ""
  }
  <h3 class="group-label">FORWARDS</h3>${Array.from({ length: 4 }, (_, i) => `<div class="line-row"><span class="line-label">${i + 1}</span>${["LW", "C", "RW"].map((p) => lineSlot(`F${i + 1}-${p}`, p)).join("")}</div>`).join("")}<h3 class="group-label">DEFENSE</h3>${Array.from({ length: 3 }, (_, i) => `<div class="line-row defense"><span class="line-label">${i + 1}</span>${["LD", "RD"].map((p) => lineSlot(`D${i + 1}-${p}`, p)).join("")}</div>`).join("")}<h3 class="group-label">GOALIE</h3><div class="goalie-slot">${lineSlot("G", "G")}</div></section><datalist id="known-players">${(state.players || []).map((p) => `<option value="${esc(p.name)}"></option>`).join("")}</datalist>${syncInfo()}`
}
function lineSlot(slot, label) {
  const id = state.game.lines[slot],
    p = state.game.attendance.find((p) => p.id === id)
  return `<button class="line-slot ${p ? "filled" : ""} ${p && p.status !== "in" ? "unavailable" : ""}" data-slot="${slot}" ${!state.me.admin ? "disabled" : ""}><small>${label}</small><span>${p ? esc(p.name) : "—"}</span>${p && p.status !== "in" ? "<small>Not checked in</small>" : ""}</button>`
}
function adminPage() {
  return `<a class="back" href="/team" data-nav>← Games & lines</a><section class="intro"><p class="eyebrow">LOCKER ROOM</p><h1>Team Admin</h1></section><section class="panel"><h2>Team sign-in link</h2><p>One link for both teams. It fills in the team code; players just choose their name and sign in.</p><form id="team-link"><label>Current team code<input name="code" type="password" minlength="4" maxlength="32" autocomplete="off" required></label><button>Copy team sign-in link</button></form><div id="copy-fallback"></div></section><section class="panel"><h2>Change team code</h2><p>Changing the code signs players out. Share a new sign-in link afterward.</p><form id="team-code"><label>New shared code<input name="code" type="password" minlength="4" maxlength="32" autocomplete="new-password" required></label><button class="secondary">Save team code</button></form></section><section class="panel"><h2>Add a roster player</h2><p>For a one-game fill-in, open that game and use “Add a fill-in.”</p><form id="roster"><label>Team<select name="league"><option>Rec</option><option>CC</option></select></label><label>Player’s full name<input name="name" list="admin-player-names" maxlength="80" required></label><button class="secondary">Add to roster</button></form><datalist id="admin-player-names">${state.players.map((p) => `<option value="${esc(p.name)}"></option>`).join("")}</datalist></section><section class="panel"><h2>Schedule</h2><p>Refreshes every day at 10 a.m. Pacific. Existing check-ins and lines stay with a rescheduled game.</p><button class="secondary" id="sync">Refresh from MVIA now</button>${syncInfo()}</section><section class="panel"><h2>Private backups</h2><p>Download one file with attendance, notes, lines, and login settings. Keep it private. The server keeps 30 daily backups.</p><a class="button" href="/team/api/backup" download>Download backup</a><form id="restore"><label>Restore a downloaded backup<input type="file" name="backup" accept="application/json,.json" required></label><p class="muted">Restoring replaces attendance, lines, and schedules. Sign-in settings and game stats stay the same.</p><button class="secondary">Restore backup</button></form></section><section class="panel"><h2>Admin password</h2><form id="password"><label>New password · at least 16 characters<input name="password" type="password" minlength="16" maxlength="200" autocomplete="new-password" required></label><button class="secondary">Change password</button></form></section>`
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
    flash("Copied. Ready to paste into your text.")
  } catch {
    const box = document.createElement("textarea")
    box.value = text
    box.readOnly = true
    box.className = "copy-box"
    ;(document.querySelector("#copy-fallback") || app).append(box)
    box.select()
    flash("Select and copy the text shown.")
  }
}
function bind() {
  document.querySelectorAll("[data-nav]").forEach(
    (a) =>
      (a.onclick = (e) => {
        e.preventDefault()
        go(a.getAttribute("href"))
      }),
  )
  document.querySelectorAll("[data-logout]").forEach(
    (b) =>
      (b.onclick = () =>
        act(async () => {
          await post("logout", {})
          go("/team")
        })),
  )
  document.querySelectorAll("[data-team]").forEach((b) => (b.onclick = () => go("/team?league=" + b.dataset.team)))
  document.querySelectorAll("[data-game-tab]").forEach(
    (b) =>
      (b.onclick = () => {
        gameTab = b.dataset.gameTab
        render()
        app.querySelector(`[data-game-tab="${gameTab}"]`)?.focus()
      }),
  )
  document.querySelectorAll("[data-period]").forEach(
    (b) =>
      (b.onclick = () => {
        period = b.dataset.period
        render()
        app.querySelector(`[data-period="${period}"]`)?.focus()
      }),
  )
  const season = document.querySelector("#season")
  if (season) season.onchange = () => go("/team?season=" + encodeURIComponent(season.value))
  const form = (id, fn) => {
    const el = document.getElementById(id)
    if (el)
      el.onsubmit = (e) => {
        e.preventDefault()
        const data = Object.fromEntries(new FormData(el))
        act(() => fn(data, e, el))
      }
  }
  const picker = app.querySelector('#login select[name="player"]')
  if (picker) picker.onchange = () => {
    const guest = app.querySelector("#guest-name")
    guest.hidden = picker.value !== "guest"
    guest.querySelector("input").required = !guest.hidden
  }
  form("login", async (b) => {
    await post("login", b)
    sharedCode = ""
    await load()
  })
  form("admin-login", async (b) => {
    await post("admin-login", b)
    await load()
  })
  form("attendance", async (b, e) => {
    await post("attendance", { game: state.game.key, note: b.note, status: e.submitter.value })
    flash("Saved.")
    await load()
  })
  form("guest", async (b) => {
    await post("add-player", { name: b.name, game: state.game.key })
    flash("Fill-in added. Mark them In or Out with Edit.")
    await load()
  })
  form("roster", async (b) => {
    await post("add-player", b)
    flash("Player added.")
    await load()
  })
  form("password", async (b) => {
    await post("admin-password", b)
    flash("Password changed.")
    await load()
  })
  form("restore", async (b, e, el) => {
    const file = el.querySelector("input").files[0]
    if (!confirm("Replace attendance, lines, and schedules with this backup?")) return
    await post("restore", { backup: JSON.parse(await file.text()) })
    flash("Backup restored.")
    go("/team/admin")
  })
  const on = (id, fn) => {
    const b = document.getElementById(id)
    if (b) b.onclick = () => act(fn)
  }
  form("team-link", async (b) => {
    const r = await post("team-link", b)
    await copy(r.link)
  })
  form("team-code", async (b) => {
    await post("team-code", b)
    flash("Team code saved. Share a new sign-in link.")
    await load()
  })
  on("sync", async () => {
    flash("Refreshing MVIA…")
    await post("sync", {})
    await load()
    flash(state.sync?.error || "Schedule refreshed.", Boolean(state.sync?.error))
  })
  on("reminder", async () => {
    const g = state.game
    await copy(`Poikas ${g.league} vs ${g.vs} — ${dateLabel(g.date)}, ${displayTime(g)}. Please check In or Out: ${location.origin}${gameLink(g.key)}`)
  })
  on("copy-lines", async () => {
    const g = state.game
    const order = [...Array.from({ length: 4 }, (_, i) => ["LW", "C", "RW"].map(p => `F${i + 1}-${p}`)).flat(), ...Array.from({ length: 3 }, (_, i) => ["LD", "RD"].map(p => `D${i + 1}-${p}`)).flat(), "G"]
    const rows = order.filter(slot => g.lines[slot]).map(slot => {
      const player = g.attendance.find(p => p.id === g.lines[slot])
      return `${slot}: ${rowName(g.lines[slot])}${player?.status === "in" ? "" : " (not checked in)"}`
    })
    await copy(`Poikas ${g.league} vs ${g.vs} · ${dateLabel(g.date)}\n${rows.join("\n") || "Lines not set yet."}\n${location.origin}${gameLink(g.key)}`)
  })
  document.querySelectorAll("[data-pick]").forEach(
    (b) =>
      (b.onclick = () => {
        selectedPlayer = selectedPlayer === b.dataset.pick ? "" : b.dataset.pick
        render()
      }),
  )
  document.querySelectorAll("[data-slot]").forEach(
    (b) =>
      (b.onclick = () =>
        act(async () => {
          const available = state.game.attendance.filter((p) => p.status === "in").map((p) => p.id)
          const lines = Object.fromEntries(Object.entries(state.game.lines).filter(([, id]) => available.includes(id)))
          if (selectedPlayer) {
            for (const key of Object.keys(lines)) if (lines[key] === selectedPlayer) delete lines[key]
            lines[b.dataset.slot] = selectedPlayer
          } else delete lines[b.dataset.slot]
          await post("lines", { game: state.game.key, lines, revision: state.game.revision })
          selectedPlayer = ""
          await load()
          flash("Lines saved.")
        })),
  )
  document.querySelectorAll("[data-edit]").forEach(
    (b) =>
      (b.onclick = () => {
        const p = state.game.attendance.find((p) => p.id === b.dataset.edit)
        const dialog = document.createElement("dialog")
        dialog.innerHTML = `<form id="admin-attendance"><h2>${esc(p.name)}</h2><label>Status<select name="status"><option value="in" ${p.status === "in" ? "selected" : ""}>In</option><option value="out" ${p.status === "out" ? "selected" : ""} ${p.recorded ? "disabled" : ""}>Out</option></select></label><label>Optional note<textarea name="note" maxlength="300">${esc(p.note)}</textarea></label><div class="answer-buttons"><button>Save</button><button type="button" class="secondary" id="close-dialog">Cancel</button></div></form>`
        document.body.append(dialog)
        dialog.onclose = () => dialog.remove()
        dialog.showModal()
        dialog.querySelector("#close-dialog").onclick = () => dialog.close()
        dialog.querySelector("form").onsubmit = (e) => {
          e.preventDefault()
          act(async () => {
            const data = Object.fromEntries(new FormData(e.target))
            await post("attendance", { ...data, game: state.game.key, player: p.id })
            dialog.remove()
            await load()
            flash("Saved.")
          })
        }
      }),
  )
}
async function act(fn) {
  if (busy) return
  busy = true
  try {
    await fn()
  } catch (e) {
    flash(e.message, true)
  } finally {
    busy = false
  }
}
load()
