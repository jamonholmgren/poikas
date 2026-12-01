import { escapeHtml } from "../utils/strings"
import type { PoikasImage } from "../types"
import { routePage } from "../route"
import { img } from "../image"

export function PhotosPage(images: PoikasImage[]) {
  return routePage({
    path: "/photos/",
    title: "Suomi Poikas Photos",
    description: "Photos of the Suomi Poikas Hockey Club",
    metaImage: img("000-placeholder.jpg"),
    sidebar: `
      <img src="${img("poikas-2019-rec-faceoff-brenden.jpg")}" alt="Suomi Poikas" />
      <span class="caption">Suomi Poikas</span>
      <p><em>Photo credit <a href="/players/jared-paben">Jared Paben</a></em></p>
    `,
    main: `
      <article>
        <h1>Photos</h1>
        <div id="photos" class="photos">
          ${images
            .map(
              (im) => `
              <div class="photo-item">
                <a href="${img(im.path)}" target="_blank" rel="noopener noreferrer">
                  <img src="${img(im.path)}" alt="${escapeHtml(im.caption)}" title="${escapeHtml(im.caption)}"
                      data-fallback="${img("000-placeholder.jpg")}" />
                  <span class="caption">${escapeHtml(im.caption)}</span>
                </a>
              </div>
            `
            )
            .join("")}
        </div>
      </article>
    `,
  })
}
