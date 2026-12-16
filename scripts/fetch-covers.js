/* Finds and saves a cover for everything on the shelf: each one goes into assets/covers/ as a 600px-wide
   WebP and is listed in data/shelf-info.json, with each book's page count (for its spine width). The site
   only ever shows these saved covers (or a "cover" url set on the item in books.json); it looks nothing up.

   Runs by itself before each commit that changes data/books.json (see .githooks/pre-commit), or by hand:
     cd scripts && npm run covers        (npm install first, once)
   Only new items are looked up; covers for removed items are deleted. If an item gets no cover, the script
   says so and exits with an error: add "cover": "<image url>" to the item in books.json, or fix its title.
   To replace a wrong cover, delete its file and its entry in shelf-info.json and run it again. */
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { byline, clean, coverKey } = require("../js/covers.js");

const ROOT = path.join(__dirname, "..");
const INFO = path.join(ROOT, "data/shelf-info.json");
const WIDTH = 600;

// must match the types in SHELF_ROWS (js/bookshelf.js)
const SECTION_TYPES = { shelf: "book", albums: "cd", shows: "show", movies: "movie" };

// Wikipedia wants a User-Agent and rate-limits fast requests, so pause between requests and retry when told to.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  for (let attempt = 0; ; attempt++) {
    await sleep(attempt ? 15000 * attempt : 1000);
    const res = await fetch(url, { headers: { "User-Agent": "bookshelf-cover-fetcher/1.0" } });
    if (res.status !== 429 || attempt >= 4) return res;
  }
}
async function getJSON(url) {
  const res = await get(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

// titles compared without accents, punctuation, case or a leading "the"
const norm = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/^the\s+/, "").replace(/[^a-z0-9]+/g, " ").trim();
// how alike two titles are, 0 to 1, so other spellings still match ("Velaiyilla Pattathari" and
// "Velaiilla Pattadhari" are 0.9)
function likeness(a, b) {
  a = norm(a); b = norm(b);
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length, 1);
}
const CLOSE = 0.85;

/* ---------- where covers come from ---------- */

// Which Wikipedia articles count as each kind of work, judged by the article's short description
// ("2026 film by Francis Lawrence") or else the "(…)" note in its title.
const IS_KIND = {
  "film": /\b(film|movie|documentary)\b(?!\s+(score|soundtrack|series|franchise|director|producer|actor|actress))/i,
  "novel": /^(?!.*\bfilm\b).*\b(novel|novella|book|memoir|autobiography|biography|short stor(y|ies)|essays?|poems?|poetry|play|manga|comics?)\b(?!\s+(series|adaptation))/i,
  "album": /\b(album|EP|mixtape|soundtrack|score)\b/i,
  "TV series": /\b(series|miniseries|sitcom|show|anime)\b/i,
};

// The best-matching Wikipedia article of the right kind, with its lead image. An exact title match
// ("Animals (2026 film)" counts for "Animals") beats a close spelling, which beats one that only contains
// the title; a "(…)" note naming the kind breaks ties. Searches with `by` first, then without it if that
// finds no exact match.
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
    `&prop=pageimages|description&piprop=thumbnail&pilimit=max&pithumbsize=${WIDTH}&pilicense=any&format=json&origin=*`
  );
  const want = norm(title);
  let best = null;
  for (const p of Object.values(d.query?.pages || {})) {
    if (!p.thumbnail) continue;
    const note = (p.title.match(/\(([^)]*)\)\s*$/) || [])[1] || "";
    if (!IS_KIND[kind].test(p.description || note)) continue;
    const base = p.title.replace(/\s*\([^)]*\)\s*$/, "");
    let score = norm(base) === want ? 3 : likeness(base, title) >= CLOSE ? 2 : norm(p.title).includes(want) ? 1 : -1;
    if (score < 0) continue;
    if (note.toLowerCase().includes(kind.toLowerCase())) score += 0.5;
    if (!best || score > best.score || (score === best.score && p.index < best.index)) {
      best = { score, index: p.index, src: p.thumbnail.source, page: p.title };
    }
  }
  return best;
}

// IMDb posters, resized by IMDb to WIDTH
const sizedPoster = (url) => url.replace(/\._V1_.*\.jpg$/, `._V1_SX${WIDTH}_.jpg`);

// the poster for a Wikipedia film article, via the IMDb ID Wikidata lists for it
async function imdbPoster(wikipediaPage) {
  const wp = await getJSON(
    "https://en.wikipedia.org/w/api.php?action=query&prop=pageprops&ppprop=wikibase_item&redirects=1&format=json" +
    `&titles=${encodeURIComponent(wikipediaPage)}`
  );
  const qid = Object.values(wp.query.pages)[0].pageprops?.wikibase_item;
  if (!qid) return null;
  const wd = await getJSON(`https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${qid}&property=P345&format=json`);
  const imdbId = wd.claims?.P345?.[0]?.mainsnak?.datavalue?.value;
  if (!imdbId) return null;
  const imdb = await getJSON(`https://v3.sg.media-imdb.com/suggestion/x/${imdbId}.json`);
  const url = imdb.d?.find((t) => t.id === imdbId)?.i?.imageUrl;
  return url && sizedPoster(url);
}

// IMDb title search, for films and specials with no Wikipedia article (comedy specials, say): the poster of
// the closest-titled film, TV special or video
const FILM_KINDS = new Set(["movie", "tvMovie", "tvSpecial", "video", "short"]);
async function imdbSearchPoster(title) {
  const d = await getJSON(`https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(norm(title))}.json`);
  const hit = (d.d || [])
    .filter((t) => FILM_KINDS.has(t.qid) && t.i?.imageUrl && likeness(t.l, title) >= CLOSE)
    .sort((a, b) => likeness(b.l, title) - likeness(a.l, title))[0];
  return hit ? sizedPoster(hit.i.imageUrl) : null;
}

const FIND = {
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
    const d = await getJSON(`https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(title)}`).catch(() => null);
    return d?.image?.original || wikipediaCover(title, "", "TV series");
  },
  // Wikipedia picks the film (its posters are small, so IMDb's is used); with no article, IMDb's own search
  async movie(title, by) {
    const match = await wikipediaMatch(title, by, "film");
    if (!match) return imdbSearchPoster(title);
    return (await imdbPoster(match.page).catch(() => null)) || match.src;
  },
  async album(title, by) {
    const d = await getJSON(
      `https://itunes.apple.com/search?term=${encodeURIComponent(`${title} ${by}`)}&entity=album&limit=5`
    );
    const hit = d.results?.find((r) => norm(r.collectionName).includes(norm(title)));
    return hit ? hit.artworkUrl100.replace("100x100bb", "1200x1200bb") : wikipediaCover(title, by, "album");
  },
};

async function bookPages(title, by) {
  const d = await getJSON(
    `https://openlibrary.org/search.json?title=${encodeURIComponent(title)}` +
    `&author=${encodeURIComponent(by)}&limit=1&fields=number_of_pages_median`
  );
  return d.docs?.[0]?.number_of_pages_median;
}

async function saveCover(key, url) {
  const res = await get(url);
  if (!res.ok) throw new Error(`${res.status} downloading ${url}`);
  const slug = key.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const file = `assets/covers/${slug}.webp`;
  await sharp(Buffer.from(await res.arrayBuffer()))
    .resize({ width: WIDTH, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toFile(path.join(ROOT, file));
  return file;
}

/* ---------- the run ---------- */

async function main() {
  const books = JSON.parse(fs.readFileSync(path.join(ROOT, "data/books.json"), "utf8"));
  const info = fs.existsSync(INFO) ? JSON.parse(fs.readFileSync(INFO, "utf8")) : {};
  fs.mkdirSync(path.join(ROOT, "assets/covers"), { recursive: true });

  const wanted = new Map();
  for (const [section, items] of Object.entries(books)) {
    for (const item of Array.isArray(items) ? items : []) {
      const found = coverKey(item, SECTION_TYPES[section] || "book");
      if (found) wanted.set(found.key, { item, found });
    }
  }

  for (const [key, entry] of Object.entries(info)) {
    if (wanted.has(key)) continue;
    if (entry.cover) fs.rmSync(path.join(ROOT, entry.cover), { force: true });
    delete info[key];
    console.log(`removed   ${key}`);
  }

  const missing = [];
  for (const [key, { item, found }] of wanted) {
    const entry = info[key] || {};
    const hasCover = item.cover || (entry.cover && fs.existsSync(path.join(ROOT, entry.cover)));
    if (!hasCover) {
      try {
        const find = FIND[found.media] || FIND.book;
        const url = await find(found.title, clean(byline(item)));
        if (!url) throw new Error("no cover found");
        entry.cover = await saveCover(key, url);
        console.log(`saved     ${key}`);
      } catch (err) {
        delete entry.cover;
        missing.push(`${key} (${err.message})`);
      }
    }
    if (found.media === "book" && !item.pages && !entry.pages) {
      const pages = await bookPages(found.title, clean(byline(item))).catch(() => null);
      if (pages) entry.pages = pages;
      else console.log(`no pages  ${key} (add "pages" to it in books.json for its spine width)`);
    }
    if (Object.keys(entry).length) info[key] = entry;
    else delete info[key];
  }

  const sorted = Object.fromEntries(Object.entries(info).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(INFO, JSON.stringify(sorted, null, 2) + "\n");

  if (missing.length) {
    console.error(`\nNo cover found for:\n${missing.map((m) => `  ${m}`).join("\n")}`);
    console.error(`Add "cover": "<image url>" to each in data/books.json (or fix the title), then run this again.`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
