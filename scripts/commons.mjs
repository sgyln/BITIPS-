// Node helper used to write migration 0013 and its tests: builds Wikimedia Commons thumbnail URLs.
// Commons stores file X under thumb/{md5(X)[0]}/{md5(X)[0:2]}/X/{width}px-X (MediaWiki hashed upload paths).
import { createHash } from "node:crypto";
// Same escaping as MediaWiki wfUrlencode: these characters stay as they are in file URLs.
const wfEnc = (n) => encodeURIComponent(n).replace(/%(3B|40|24|21|2A|28|29|2C|2F|7E|3A)/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
export function commonsThumb(name, width = 1280) {
  const n = String(name).normalize("NFC").replace(/ /g, "_"), h = createHash("md5").update(n).digest("hex"), e = wfEnc(n);
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${h[0]}/${h.slice(0, 2)}/${e}/${width}px-${e}`;
}
export const commonsPage = (name) => `https://commons.wikimedia.org/wiki/File:${wfEnc(String(name).normalize("NFC").replace(/ /g, "_"))}`;
