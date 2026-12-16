/* Saves every shelf cover to assets/covers/ as a 600px-wide WebP, plus each book's page count (for its
   spine width), and lists them in data/shelf-info.json, so the site doesn't have to look anything up.
   Run after editing books.json:  cd scripts && npm run covers   (npm install first, once).
   Only new items are fetched; covers for removed items are deleted. To replace a wrong cover, delete
   its file and its entry in shelf-info.json and run it again. */
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.join(__dirname, "..");
const INFO = path.join(ROOT, "data/shelf-info.json");
const WIDTH = 600;

// must match the types in SHELF_SECTIONS (js/bookshelf.js)
const SECTION_TYPES = { shelf: "book", albums: "cd", shows: "show", movies: "movie" };

// Wikipedia wants a User-Agent and rate-limits fast requests, so pause between them and retry when told to.
const realFetch = globalThis.fetch;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
globalThis.fetch = async (url) => {
  for (let attempt = 0; ; attempt++) {
    await sleep(attempt ? 15000 * attempt : 1000);
    const res = await realFetch(url, { headers: { "User-Agent": "bookshelf-cover-fetcher/1.0" } });
    if (res.status !== 429 || attempt >= 4) return res;
  }
};
const { byline, clean, coverKey, lookupCover, wikipediaMatch } = require("../js/covers.js");

const getJSON = async (url) => (await fetch(url)).json();

// The site's lookups favor small images; here it's worth a few extra requests for sharper ones.
// Movies: IMDb's poster for the film the Wikipedia check picks (via the IMDb ID Wikidata lists for
// that article), since Wikipedia only keeps small posters; with no Wikipedia article, an IMDb title
// search. Shows: TVmaze's full-size image.
async function findSharpCover(item, found) {
  if (found.media !== "movie") {
    const url = await lookupCover(item, found);
    return url && url.replace("/medium_portrait/", "/original_untouched/");
  }
  const match = await wikipediaMatch(found.title, clean(byline(item)), "film");
  if (!match) return imdbSearchPoster(found.title).catch(() => null); // e.g. comedy specials, which Wikipedia skips
  return (await imdbPoster(match.page).catch(() => null)) || match.src;
}

// Search IMDb by title, for films and specials with no Wikipedia article: the poster of the first result
// whose title matches exactly (accents and punctuation aside) and that is a film, TV special or video.
const FILM_KINDS = new Set(["movie", "tvMovie", "tvSpecial", "video", "short"]);
const plain = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
async function imdbSearchPoster(title) {
  const d = await getJSON(`https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(plain(title))}.json`);
  const hit = (d.d || []).find((t) => FILM_KINDS.has(t.qid) && plain(t.l) === plain(title) && t.i?.imageUrl);
  return hit ? sizedPoster(hit.i.imageUrl) : null;
}
const sizedPoster = (url) => url.replace(/\._V1_.*\.jpg$/, `._V1_SX${WIDTH}_.jpg`);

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

async function bookPages(title, by) {
  const d = await getJSON(
    `https://openlibrary.org/search.json?title=${encodeURIComponent(title)}` +
    `&author=${encodeURIComponent(by)}&limit=1&fields=number_of_pages_median`
  );
  return d.docs?.[0]?.number_of_pages_median;
}

async function saveCover(key, url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} downloading ${url}`);
  const file = `assets/covers/${key.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.webp`;
  await sharp(Buffer.from(await res.arrayBuffer()))
    .resize({ width: WIDTH, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toFile(path.join(ROOT, file));
  return file;
}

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

  for (const [key, { item, found }] of wanted) {
    const entry = info[key] || {};
    const hasCover = item.cover || (entry.cover && fs.existsSync(path.join(ROOT, entry.cover)));
    if (!hasCover) {
      try {
        const url = await findSharpCover(item, found);
        if (!url) throw new Error("no cover found");
        entry.cover = await saveCover(key, url);
        console.log(`saved     ${key}`);
      } catch (err) {
        delete entry.cover;
        console.log(`skipped   ${key} (${err.message}; the site will look it up live)`);
      }
    }
    if (found.media === "book" && !entry.pages) {
      const pages = await bookPages(found.title, clean(byline(item))).catch(() => null);
      if (pages) entry.pages = pages;
      else console.log(`no pages  ${key} (add "pages" to it in books.json)`);
    }
    if (Object.keys(entry).length) info[key] = entry;
  }

  const sorted = Object.fromEntries(Object.entries(info).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(INFO, JSON.stringify(sorted, null, 2) + "\n");
}

main();
