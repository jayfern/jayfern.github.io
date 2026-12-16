/* Cover art, shared by the site and scripts/fetch-covers.js. First match wins:
   1. "cover": "url" on the item in books.json
   2. a copy saved by scripts/fetch-covers.js (listed in data/shelf-info.json, with page counts)
   3. a live lookup in the free APIs below
   "media": "show" | "movie" | "album" | "book" on an item overrides which API is used. */
const byline = (b) => b.author || b.artist || b.creator || b.director || "";

const clean = (s) => String(s || "")
  .replace(/^(cr|dir|by)\.?\s+/i, "")        // "cr. Abdullah Saeed" -> "Abdullah Saeed"
  .replace(/,?\s+S\d+(\s*[-–]\s*\d+)?$/i, "") // "Ted Lasso S1-4" or "The Bear, S1-4" -> "The Bear"
  .trim();
const norm = (s) => String(s).toLowerCase().replace(/^the\s+/, "").replace(/[^a-z0-9]+/g, " ").trim();

async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

// Which Wikipedia articles count as each kind of work, judged by the article's short description
// ("2026 film by Francis Lawrence") or else the "(…)" note in its title.
const IS_KIND = {
  "film": /\b(film|movie|documentary)\b(?!\s+(score|soundtrack|series|franchise|director|producer|actor|actress))/i,
  "novel": /^(?!.*\bfilm\b).*\b(novel|novella|book|memoir|autobiography|biography|short stor(y|ies)|essays?|poems?|poetry|play|manga|comics?)\b(?!\s+(series|adaptation))/i,
  "album": /\b(album|EP|mixtape|soundtrack|score)\b/i,
  "TV series": /\b(series|miniseries|sitcom|show|anime)\b/i,
};

// Lead image of the best-matching Wikipedia article of the right kind. An exact title match
// ("Animals (2026 film)" counts for "Animals") beats one that only contains the title, and a "(…)"
// note naming the kind breaks ties. Searches with `by` first, then without it if that finds no exact match.
async function wikipediaMatch(title, by, kind) {
  const first = await wikipediaSearch(title, by, kind);
  if ((first && first.score >= 3) || !by) return first;
  const second = await wikipediaSearch(title, "", kind);
  return [first, second].filter(Boolean).sort((a, b) => b.score - a.score)[0] || null;
}
const wikipediaCover = async (title, by, kind) => (await wikipediaMatch(title, by, kind))?.src || null;

async function wikipediaSearch(title, by, kind) {
  const q = encodeURIComponent(`${title} ${by} ${kind}`.replace(/\s+/g, " ").trim());
  const d = await getJSON(
    `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${q}&gsrlimit=10` +
    `&prop=pageimages|description&piprop=thumbnail&pilimit=max&pithumbsize=500&pilicense=any&format=json&origin=*`
  );
  const want = norm(title);
  let best = null;
  for (const p of Object.values(d.query?.pages || {})) {
    if (!p.thumbnail) continue;
    const note = (p.title.match(/\(([^)]*)\)\s*$/) || [])[1] || "";
    if (!IS_KIND[kind].test(p.description || note)) continue;
    const base = norm(p.title.replace(/\s*\([^)]*\)\s*$/, ""));
    let score = base === want ? 3 : norm(p.title).includes(want) ? 1 : -1;
    if (score < 0) continue;
    if (note.toLowerCase().includes(kind.toLowerCase())) score += 1;
    if (!best || score > best.score || (score === best.score && p.index < best.index)) {
      best = { score, index: p.index, src: p.thumbnail.source, page: p.title };
    }
  }
  return best;
}

const COVER_LOOKUPS = {
  // Apple Books first: large, current covers. Of the exact title matches by this author, the one with
  // the most ratings is the mainstream English edition (picking the newest gets translations and knockoffs).
  async book(title, by) {
    const apple = await getJSON(
      `https://itunes.apple.com/search?media=ebook&entity=ebook&country=us&limit=25&term=${encodeURIComponent(`${title} ${by}`)}`
    );
    const surname = norm(by).split(" ").pop();
    const hit = (apple.results || [])
      .filter((r) => norm(r.trackName) === norm(title) && norm(r.artistName).includes(surname))
      .sort((a, b) => (b.userRatingCount || 0) - (a.userRatingCount || 0))[0];
    if (hit) return hit.artworkUrl100.replace("100x100bb", "600x900bb");
    const d = await getJSON(
      `https://openlibrary.org/search.json?title=${encodeURIComponent(title)}` +
      `&author=${encodeURIComponent(by)}&limit=5&fields=cover_i`
    );
    const id = d.docs?.find((doc) => doc.cover_i)?.cover_i;
    return id ? `https://covers.openlibrary.org/b/id/${id}-L.jpg` : wikipediaCover(title, by, "novel");
  },
  async show(title) {
    const d = await getJSON(`https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(title)}`);
    // not "original": those redirect to plain http, which an https page blocks
    return d.image?.medium || wikipediaCover(title, "", "TV series");
  },
  async movie(title, by) {
    return wikipediaCover(title, by, "film");
  },
  async album(title, by) {
    const d = await getJSON(
      `https://itunes.apple.com/search?term=${encodeURIComponent(`${title} ${by}`)}&entity=album&limit=5`
    );
    const hit = d.results?.find((r) => norm(r.collectionName).includes(norm(title)));
    return hit ? hit.artworkUrl100.replace("100x100bb", "600x600bb") : wikipediaCover(title, by, "album");
  },
};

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
  if (!found) return null;
  const saved = (await loadShelfInfo())[found.key]?.cover;
  return saved || lookupCover(item, found);
}

const coverCache = new Map();
function lookupCover(item, { key, media, title }) {
  if (!coverCache.has(key)) {
    const lookup = COVER_LOOKUPS[media] || COVER_LOOKUPS.book;
    coverCache.set(key, lookup(title, clean(byline(item))).catch((err) => {
      console.warn("Cover lookup failed:", err.message);
      return null;
    }));
  }
  return coverCache.get(key);
}

if (typeof module === "object") module.exports = { byline, clean, coverKey, lookupCover, wikipediaMatch };
