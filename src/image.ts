const imageBase = (process.env.POIKAS_IMAGE_BASE || "/images").replace(/\/+$/, "")

export function img(path: string) {
  return `${imageBase}/${path.split("/").map(encodeURIComponent).join("/")}`
}
