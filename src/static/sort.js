const textOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" })

function sortableValue(text, column) {
  if (column === "Date") return Date.parse(text)
  if (column === "Ht") {
    const height = /^(\d+)-(\d+)$/.exec(text)
    if (height) return Number(height[1]) * 12 + Number(height[2])
  }
  if (/^-?\d+(\.\d+)?%?$/.test(text)) return parseFloat(text)
  return text
}

function loadFallback(image) {
  if (image instanceof HTMLImageElement && image.dataset.fallback) {
    const fallback = image.dataset.fallback
    delete image.dataset.fallback
    image.src = fallback
  }
}

document.addEventListener("error", (event) => loadFallback(event.target), true)
document.addEventListener("DOMContentLoaded", () => {
  for (const image of document.querySelectorAll("img[data-fallback]")) {
    if (image.complete && !image.naturalWidth) loadFallback(image)
  }

  const overflow = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      if (target.scrollWidth > target.clientWidth) {
        target.tabIndex = 0
      } else {
        target.removeAttribute("tabindex")
      }
    }
  })
  for (const container of document.querySelectorAll(".table-container")) {
    let heading = container.previousElementSibling
    while (heading && !heading.matches("h2, h3")) heading = heading.previousElementSibling
    const label = container.querySelector("caption")?.textContent.trim()
      || heading?.textContent.trim()
      || container.parentElement.querySelector("h2, h3")?.textContent.trim()
      || "Scrollable table"
    container.setAttribute("role", "region")
    container.setAttribute("aria-label", label)
    overflow.observe(container)
  }

  for (const table of document.querySelectorAll("table.roster")) {
    const headers = [...(table.tHead?.rows[0]?.cells || [])]
    const body = table.tBodies[0]
    if (!body || !headers.length) continue
    headers.forEach((header, index) => {
      const column = header.textContent.trim()
      if (["Photo", "Img", "Notable"].includes(column)) return

      const button = document.createElement("button")
      button.type = "button"
      button.className = "sort-button"
      button.setAttribute("aria-label", header.title || column)
      button.append(...header.childNodes)
      header.append(button)
      button.addEventListener("click", () => {
        const ascending = header.getAttribute("aria-sort") === "descending"
        for (const other of headers) other.removeAttribute("aria-sort")
        header.setAttribute("aria-sort", ascending ? "ascending" : "descending")
        const rows = [...body.rows]
        rows.sort((a, b) => {
          const aText = a.cells[index]?.textContent.trim() || ""
          const bText = b.cells[index]?.textContent.trim() || ""
          const aMissing = !aText || /^[–—-]$/.test(aText)
          const bMissing = !bText || /^[–—-]$/.test(bText)
          if (aMissing || bMissing) return Number(aMissing) - Number(bMissing)
          const aValue = sortableValue(aText, column)
          const bValue = sortableValue(bText, column)
          const order = typeof aValue === "number" && typeof bValue === "number"
            ? aValue - bValue
            : textOrder.compare(aText, bText)
          return ascending ? order : -order
        })
        body.append(...rows)
      })
    })
  }
})
