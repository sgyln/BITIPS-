// Image helpers. Catalog photos come from Wikimedia Commons (free licences) or from the admin's own uploads
// to the Supabase "destination-images" bucket. Every row that shows a photo keeps ImageCredit + ImageSourceURL.
const THUMB_RE = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/[0-9a-f]\/[0-9a-f]{2}\/[^/]+\/)(\d+)px-([^/]+)$/;

/**
 * Next URL to try after a Commons thumbnail fails: the same picture at 500px, then the original file.
 * (A thumbnail wider than the original upload is refused by Commons, so smaller sizes are the safe retry.)
 * Returns null for any other address.
 */
export function smallerThumb(url, width = 500) {
  const m = THUMB_RE.exec(url || "");
  if (!m) return null;
  if (Number(m[2]) > width) return `${m[1]}${width}px-${m[3]}`;
  return m[1].replace("/commons/thumb/", "/commons/").replace(/\/$/, "");
}
/** Ordered candidate URLs for one listing: its own photo, then its place's, then the parent destination's. */
export function imageChain(db, row, place) {
  const out = [], push = (u) => { if (typeof u === "string" && u.startsWith("https://") && !out.includes(u)) out.push(u); };
  push(row?.ImageURL);
  push(place?.ImageURL);
  const parent = place?.ParentDestinationID && (db?.destination || []).find((d) => d.DestinationID === place.ParentDestinationID);
  push(parent?.ImageURL);
  return out;
}
/** Credit line source for the first image in the chain. */
export function creditFor(db, row, place) {
  const parent = place?.ParentDestinationID && (db?.destination || []).find((d) => d.DestinationID === place.ParentDestinationID);
  for (const r of [row, place, parent]) if (r?.ImageURL) return r.ImageCredit ? { credit: r.ImageCredit, url: r.ImageSourceURL || null } : null;
  return null;
}
