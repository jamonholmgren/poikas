import { serve } from "bun"
import { join, extname, resolve, sep } from "node:path"
import { realpath } from "node:fs/promises"
import { isIP } from "node:net"
import { escapeHtml } from "./utils/strings"
import { HomePage } from "./pages/HomePage"
import { getData } from "./data/load"
import { images } from "./data/images"
import { OpponentPage } from "./pages/OpponentPage"
import { PlayerPage } from "./pages/PlayerPage"
import { AllPlayersPage } from "./pages/AllPlayersPage"
import { AboutPage } from "./pages/AboutPage"
import { PhotosPage } from "./pages/PhotosPage"
import { LeaguePage } from "./pages/LeaguePage"

import { TeamApp } from "./team/app"

export const serverStart = Date.now()

function startServer() {
  // Grab all the data on server start
  const data = getData()
  const team = new TeamApp(data)
  team.start()

  const server = serve({
    port: 5151,
    async fetch(req, server) {
      const url = new URL(req.url)
      if (url.pathname === "/team" || url.pathname.startsWith("/team/")) {
        const ip = server.requestIP(req)?.address || "unknown"
        const forwarded = req.headers.get("x-real-ip") || ""
        const localProxy = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(ip)
        return team.handle(req, localProxy && isIP(forwarded) ? forwarded : ip)
      }
      const path = url.pathname.replace(/\/+$/, "") || "/"
      const parts = path.split("/").slice(1)
      if (path === "/styles.css") return routeStatic("styles.css", "text/css")
      if (path === "/sort.js") return routeStatic("sort.js", "text/javascript")
      if (path === "/") return HomePage(data)
      if (parts[0] === "vs" && parts.length === 2) return OpponentPage(data, parts[1])
      if (parts[0] === "players" && parts.length === 2) return PlayerPage(data, parts[1])
      if (path === "/players") return AllPlayersPage(data)
      if (path === "/join") return new Response(null, { status: 301, headers: { location: "/about" + url.search + "#join" } })
      if (path === "/about") return AboutPage(data)
      if (parts[0] === "seasons" && parts.length === 4) return LeaguePage(data, parts.slice(1).join("/"))
      if (path === "/photos") return PhotosPage(images)
      if (path === "/favicon.ico") return routeStatic("images/finland-flag-icon.png", "image/png")
      if (path === "/robots.txt") return new Response("User-agent: *\nDisallow: /team\nSitemap: https://suomipoikas.com/sitemap.xml\n", { headers: { "content-type": "text/plain; charset=utf-8" } })
      if (path === "/sitemap.xml") {
        const paths = ["/", "/about", "/players/", "/photos/", ...data.seasons.map(season => season.url), ...data.players.map(player => player.profileURL)]
        const entries = [...new Set(paths)].map(path => `<url><loc>https://suomipoikas.com${escapeHtml(path)}</loc></url>`).join("")
        return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</urlset>`, { headers: { "content-type": "application/xml; charset=utf-8" } })
      }
      if (parts[0] === "images" && parts.length > 1) {
        let name: string
        try { name = decodeURIComponent(parts.slice(1).join("/")) } catch { return new Response("Not Found", { status: 404 }) }
        const type = imageTypes[extname(name).toLowerCase()]
        if (type) return routeStatic(name, type, join(staticRoot, "images"))
      }

      return new Response("Not Found", { status: 404 })
    },
  })

  console.log(`Server running at http://localhost:${server.port}`)
}

const staticRoot = resolve(import.meta.dir, "static")
const imageTypes: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp" }

async function routeStatic(path: string, contentType: string, root = staticRoot) {
  const candidate = resolve(root, path)
  if (!candidate.startsWith(root + sep)) return new Response("Not Found", { status: 404 })
  const actual = await realpath(candidate).catch(() => undefined)
  if (!actual || !actual.startsWith(root + sep)) return new Response("Not Found", { status: 404 })
  const file = Bun.file(actual)
  if (!(await file.exists())) return new Response("Not Found", { status: 404 })

  return new Response(file, {
    headers: { "content-type": contentType, "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" },
  })
}

if (import.meta.main) startServer()
