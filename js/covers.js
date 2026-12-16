/* Cover art for the shelf, shared by the site and scripts/fetch-covers.js. The site never looks covers up
   itself: an item shows
   1. "cover": "url" from its entry in books.json, or
   2. the copy scripts/fetch-covers.js saved to assets/covers/ (listed in data/shelf-info.json, with page counts),
   or else a colored block with its title.
   "media": "show" | "movie" | "album" | "book" on an item overrides which kind the script searches for. */
const byline = (b) => b.author || b.artist || b.creator || b.director || "";

const clean = (s) => String(s || "")
  .replace(/^(cr|dir|by)\.?\s+/i, "")        // "cr. Abdullah Saeed" -> "Abdullah Saeed"
  .replace(/,?\s+S\d+(\s*[-–]\s*\d+)?$/i, "") // "Ted Lasso S1-4" or "The Bear, S1-4" -> "The Bear"
  .trim();

// e.g. "movie|Sunrise on the Reaping"; null for placeholder items
function coverKey(item, type) {
  const title = clean(item.title);
  if (!title || title === "...") return null;
  const media = item.media || (type === "cd" ? "album" : type);
  return { key: `${media}|${title}`, media, title };
}

// { "book|Ulysses": { "cover": "assets/covers/book-ulysses.webp", "pages": 736 }, ... }
let shelfInfo = null;
function loadShelfInfo() {
  shelfInfo ??= fetch("data/shelf-info.json")
    .then((res) => (res.ok ? res.json() : {}))
    .catch(() => ({}));
  return shelfInfo;
}

async function findCover(item, type) {
  if (item.cover) return item.cover;
  const found = coverKey(item, type);
  return found ? (await loadShelfInfo())[found.key]?.cover || null : null;
}

if (typeof module === "object") module.exports = { byline, clean, coverKey };
