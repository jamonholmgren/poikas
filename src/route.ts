import { escapeHtml } from "./utils/strings"
import { getData } from "./data/load"
import { img } from "./image"
import { serverStart } from "./server"

type LayoutOptions = {
  path: string
  title: string
  description: string
  sidebar: string
  main: string
  footer?: string
  metaImage?: string
}

function layout(options: LayoutOptions) {
  const { path, title, description, sidebar, main, footer, metaImage } = options

  const data = getData()

  let currentRecSeason = data.seasons.find((l) => l.current && l.leagueName === "Rec")
  let currentCCSeason = data.seasons.find((l) => l.current && l.leagueName === "CC")

  if (!currentRecSeason) {
    // grab last rec season
    currentRecSeason = data.seasons.filter((l) => l.leagueName === "Rec").pop()
    if (!currentRecSeason) throw new Error("No rec season found")
  }

  if (!currentCCSeason) {
    // grab last cc season
    currentCCSeason = data.seasons.filter((l) => l.leagueName === "CC").pop()
    if (!currentCCSeason) throw new Error("No cc season found")
  }

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)} - Suomi Poikas Hockey Club</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="stylesheet" href="/styles.css?c=${serverStart}" />
    <link rel="icon" type="image/png" href="${img("finland-flag-icon.png")}" />
    <script src="/sort.js?c=${serverStart}"></script>

    <!-- OG stuff -->
    <meta property="og:title" content="${escapeHtml(title)} - Suomi Poikas Hockey Club" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:type" content="website" />
    <meta property="og:image" content="${escapeHtml(new URL(metaImage || img("finland-flag-icon.png"), "https://suomipoikas.com").href)}" />
    <meta property="og:image:alt" content="${escapeHtml(title)}" />
    <meta property="og:url" content="https://suomipoikas.com${escapeHtml(path)}" />
  </head>
  <body>
    <a class="skip-link" href="#main-content">Skip to content</a>
    <header class="header">
      <a class="site-title" href="/">Suomi Poikas Hockey Club</a>
    </header>
    <nav id="nav">
      <ul>
        <li><a href="/" class="${active("/", path)}"${active("/", path) ? ' aria-current="page"' : ""}>Home</a></li>
        <li><a href="${currentRecSeason!.url}" class="${active(currentRecSeason!.url, path)}"${active(currentRecSeason!.url, path) ? ' aria-current="page"' : ""}>Rec</a></li>
        <li><a href="${currentCCSeason!.url}" class="${active(currentCCSeason!.url, path)}"${active(currentCCSeason!.url, path) ? ' aria-current="page"' : ""}>CC</a></li>
        ${process.env.POIKAS_WRITES_ENABLED === "1" ? '<li><a href="/team">Check in / Lines</a></li>' : ""}
        <li><a href="/players/" class="${active("/players/", path)}"${active("/players/", path) ? ' aria-current="page"' : ""}>All Players</a></li>
        <li><a href="/photos/" class="${active("/photos/", path)}"${active("/photos/", path) ? ' aria-current="page"' : ""}>Photos</a></li>
        <li><a href="/about" class="${active("/about", path)}"${active("/about", path) ? ' aria-current="page"' : ""}>About</a></li>
      </ul>
    </nav>
    <div class="container">
      ${
        Boolean(sidebar)
          ? `
        <div class="sidebar">
          ${sidebar}
        </div>
      `
          : ""
      }
      <main id="main-content" tabindex="-1">
        ${main}
      </main>
    </div>
    <footer>
      ${footer || ""}
      <p>
        Website by
        <a href="https://jamon.dev" target="_blank" rel="noopener noreferrer">Jamon Holmgren</a>.
      </p>
    </footer>
    <!-- Google tag (gtag.js) -->
    <script
      async
      src="https://www.googletagmanager.com/gtag/js?id=G-T6M8LZYF5Q"
    ></script>
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag() {
        dataLayer.push(arguments);
      }
      gtag("js", new Date());

      gtag("config", "G-T6M8LZYF5Q");
    </script>
  </body>
</html>
  `
}

export function routePage(options: LayoutOptions) {
  const contents = layout(options)
  return new Response(contents, {
    headers: {
      "content-type": "text/html; charset=UTF-8",
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "x-frame-options": "SAMEORIGIN",
      "content-security-policy": "base-uri 'self'; object-src 'none'; frame-ancestors 'self'",
    },
  })
}

function active(path: string, itemPath: string) {
  return path === itemPath ? "active" : ""
}
