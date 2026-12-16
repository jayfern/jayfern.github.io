// Path to your drawn living-room image, e.g. "assets/living-room.png". Leave "" for the plain wall.
const ROOM_BACKGROUND = "";

// Each section reads one array from data/books.json ("shelf" stays the key for books). Each inner list is
// one shelf of the bookcase; sections sharing a shelf sit side by side, each paging through its own items.
// type picks the look (book spine, front-facing CD on a stand, DVD box set, DVD case). Books, shows and
// movies are dealt into pages by how many fit across their shelf (see paginate); albums show perPage at a time. The bookcase is sized to the albums: if you change their perPage, change --across in
// .bookcase (styles.css) too.
const SHELF_ROWS = [
  [{ key: "shelf",  label: "Books",  eyebrow: "Book",  type: "book",  now: "Currently reading" }],
  [{ key: "albums", label: "Albums", eyebrow: "Album", type: "cd",    perPage: 4, now: "Currently listening to" }],
  [
    { key: "shows",  label: "Shows",  eyebrow: "Show",  type: "show",  now: "Currently watching" },
    { key: "movies", label: "Movies", eyebrow: "Movie", type: "movie", now: "Currently watching" },
  ],
];
// a page's padding at each end (in px, as .shelf__page in styles.css): wider when there are paging arrows,
// so they never cover the first or last item
const PAGE_PAD = 8, PAGE_PAD_ARROWS = 22;
const SPINE_GAP = 2;     // between spines, as .shelf__page's gap
const DVD_MAX_W = 36;    // the widest a DVD spine is stretched to fill its shelf

// Spine colors and book heights are picked from these lists rather than set per item.
// The pick is based on the title, so each item keeps the same look on every visit.
const SPINE_COLORS = ["#5e1e29", "#A05263", "#d28388", "#57604b", "#849f8e"];
const BOOK_HEIGHTS = [0.64, 0.72, 0.8, 0.86]; // fraction of the shelf's height
const BOOK_HEIGHT_MAX = 0.94; // only used when a long title needs it (see fitSpineTitles)

// byline() and findCover() come from covers.js, which the page loads first
const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

// the color each item ended up with on the shelf, so the featured card can match it
const spineColors = new WeakMap();
const colorFor = (item) => spineColors.get(item) || SPINE_COLORS[hash(item.title) % SPINE_COLORS.length];

// title-based color, moved along the list when it would match the spine right before it
function pickColor(item, prevColor) {
  let i = hash(item.title) % SPINE_COLORS.length;
  if (SPINE_COLORS[i] === prevColor) i = (i + 1) % SPINE_COLORS.length;
  spineColors.set(item, SPINE_COLORS[i]);
  return SPINE_COLORS[i];
}

// Fills the featured card's cover once the art arrives; the colored block stays if nothing is found.
async function loadCover(mount, item, type) {
  const token = (mount.dataset.coverToken = String(Math.random()));
  const url = await findCover(item, type);
  const box = mount.querySelector(".featured-book__cover");
  if (!url || !box || mount.dataset.coverToken !== token) return; // user already clicked something else
  const img = new Image();
  img.alt = `Cover of ${item.title}`;
  img.className = "featured-book__cover-img";
  img.onload = () => {
    if (mount.dataset.coverToken !== token) return;
    // a cover far from the frame's shape (like a wide study guide) shrinks to fit rather than losing its edges
    const frame = box.clientWidth / box.clientHeight;
    if (Math.abs(img.naturalWidth / img.naturalHeight / frame - 1) > 0.12) box.classList.add("is-shrunk");
    box.classList.add("has-art");
    box.appendChild(img);
  };
  img.src = url;
}

function renderFeatured(mount, b, eyebrow, type = "book") {
  mount.innerHTML = `
    <div class="featured-book__cover featured-book__cover--${type}" style="background:${colorFor(b)}">
      <span class="featured-book__cover-title">${b.title}</span>
    </div>
    <div>
      <span class="featured-book__eyebrow">${eyebrow}</span>
      <h3>${b.title}</h3>
      <p class="featured-book__author">${byline(b)}</p>
      <p>${b.review || "No review yet."}</p>
    </div>
  `;
  loadCover(mount, b, type);
}

async function renderBookshelf() {
  const featuredMount = document.getElementById("featured-book");
  const shelvesMount = document.getElementById("shelf-rows");
  if (!featuredMount && !shelvesMount) return;

  if (ROOM_BACKGROUND) {
    const root = document.documentElement.style;
    root.setProperty("--room-bg", `url("${ROOM_BACKGROUND}")`);
    root.setProperty("--top-space", "14vh"); // wall space above the case for your art
    root.setProperty("--floor-h", "9vh");    // the case stands on this floor line
  }

  try {
    const res = await fetch("data/books.json");
    if (!res.ok) throw new Error("books.json not found");
    const [data, info] = await Promise.all([res.json(), loadShelfInfo()]);
    const pagesOf = (item, type) => item.pages || info[coverKey(item, type)?.key]?.pages;

    function select(spine, item, eyebrow, type) {
      if (!featuredMount) return;
      shelvesMount?.querySelectorAll(".is-selected").forEach((b) => b.classList.remove("is-selected"));
      spine.classList.add("is-selected");
      renderFeatured(featuredMount, item, eyebrow, type);
    }

    if (shelvesMount) {
      shelvesMount.innerHTML = "";
      // one section: its own stretch of shelf and board. Its items are built once; layout() deals them
      // into pages for the shelf's current size
      function buildSection(section, items) {
        const el = document.createElement("div");
        el.className = "shelf-section";
        el.setAttribute("role", "group");
        el.setAttribute("aria-label", section.label);
        el.innerHTML = `
          <div class="shelf shelf--${section.type}"><div class="carousel__track"></div></div>
          <div class="shelf__board" aria-hidden="true"></div>
        `;
        const shelf = el.querySelector(".shelf");
        if (section.perPage) shelf.style.setProperty("--n", section.perPage); // CD cases size themselves so a full set fits
        const build = section.type === "cd" ? buildAlbum : buildSpine;
        let prevColor = null;
        const pieces = items.map((item) => {
          prevColor = pickColor(item, prevColor);
          const piece = build(item, section.type, (s) => select(s, item, section.eyebrow, section.type),
            pagesOf(item, section.type));
          // "current": true in books.json opens the shelf on that item
          if (item.current) select(piece, item, section.now, section.type);
          return piece;
        });
        const pager = makePager(el, section.label);
        const layout = () => pager.show(paginate(section, pieces, shelf), pieces.find((p) => p.classList.contains("is-selected")));
        return { el, layout };
      }

      let totalRows = 0;
      let albumRows = 0;
      const layouts = [];
      SHELF_ROWS.forEach((sections) => {
        const filled = sections.filter((section) => Array.isArray(data[section.key]) && data[section.key].length);
        if (!filled.length) return;
        const row = document.createElement("div");
        row.className = "shelf-row";
        filled.forEach((section) => {
          const { el, layout } = buildSection(section, data[section.key]);
          row.appendChild(el);
          layouts.push(layout);
        });
        shelvesMount.appendChild(row);
        totalRows++;
        if (filled.some((section) => section.type === "cd")) albumRows++;
      });
      // one stacked bookcase: shelf height is worked out from the row count so nothing scrolls
      shelvesMount.classList.add("bookcase");
      shelvesMount.style.setProperty("--rows", totalRows || 1);
      shelvesMount.style.setProperty("--album-rows", albumRows);
      // the shelves' size follows the window, so how many items fit on a page does too
      const relayout = () => {
        layouts.forEach((layout) => layout());
        fitSpineTitles(shelvesMount);
      };
      relayout();
      // re-packed whenever the bookcase changes size (it follows the window's height as well as its width)
      let resizeTimer, lastSize = `${shelvesMount.clientWidth}x${shelvesMount.clientHeight}`;
      new ResizeObserver(() => {
        const size = `${shelvesMount.clientWidth}x${shelvesMount.clientHeight}`;
        if (size === lastSize) return;
        lastSize = size;
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(relayout, 150);
      }).observe(shelvesMount);
    }
  } catch (err) {
    if (shelvesMount) {
      shelvesMount.innerHTML = `<p class="blog-feed__status">Couldn't load books.json — check data/books.json exists.</p>`;
    }
    console.error(err);
  }
}

// Deals a section's items into pages to fit its shelf as it is now. Pages are padded clear of the arrows,
// which only show when there is more than one page. Returns a list of pages, each a list of the nodes to
// put on it.
function paginate(section, pieces, shelf) {
  if (section.type === "cd") {
    const pages = [];
    for (let i = 0; i < pieces.length; i += section.perPage) pages.push(pieces.slice(i, i + section.perPage));
    return pages;
  }
  const pack = section.type === "book" ? packBooks : packDvds;
  const pages = pack(pieces, shelf.clientWidth - 2 * PAGE_PAD, shelf.clientHeight, section.type);
  return pages.length > 1 ? pack(pieces, shelf.clientWidth - 2 * PAGE_PAD_ARROWS, shelf.clientHeight, section.type) : pages;
}

// books side by side until the next would run past the end of the shelf, each page closed by a bookend
function packBooks(pieces, room, rowH) {
  const widthOf = (piece) => Number(piece.dataset.w) + SPINE_GAP;
  const reserve = rowH * 0.432 + 1 + SPINE_GAP; // the bookend (.bookend in styles.css)
  const pages = [[]];
  let used = reserve;
  for (const piece of pieces) {
    if (pages.at(-1).length && used + widthOf(piece) > room) {
      pages.push([]);
      used = reserve;
    }
    pages.at(-1).push(piece);
    used += widthOf(piece);
  }
  pages.forEach((page) => page.push(bookend()));
  return pages;
}

// DVDs (all one width) fill their shelf edge to edge: the fewest pages they fit on, the items shared out
// evenly between them, and the spines on each page widened to reach the far end
function packDvds(pieces, room, rowH, type) {
  const w = Number(pieces[0].dataset.w);
  const lean = type === "show" ? rowH * 0.8 * 0.208 : 0; // the last show leans on the one before it (styles.css)
  const across = (k) => k * (w + SPINE_GAP) - SPINE_GAP;
  const sizes = (n) => Array.from({ length: n }, (_, i) => Math.floor(pieces.length / n) + (i < pieces.length % n ? 1 : 0));
  let n = 1;
  while (n < pieces.length && sizes(n).some((k, i) => across(k) + (i === n - 1 && k > 1 ? lean : 0) > room)) n++;
  let at = 0;
  return sizes(n).map((k, i) => {
    const page = pieces.slice(at, (at += k));
    const free = room - (i === n - 1 && k > 1 ? lean : 0) - (k - 1) * SPINE_GAP;
    const wide = Math.min(DVD_MAX_W, Math.max(w, Math.floor((free / k) * 10) / 10));
    page.forEach((piece) => piece.style.setProperty("--w", `${wide}px`));
    return page;
  });
}

// Paging for one section: the arrows and dots appear only when it has more than one page. show() lays
// out new pages and opens the one holding `keep` (the selected item), if it's in this section.
function makePager(el, label) {
  const track = el.querySelector(".carousel__track");
  let count = 0, index = 0;
  const go = (i) => {
    index = (i + count) % count;
    track.style.transform = `translateX(-${index * 100}%)`;
    el.querySelectorAll(".carousel__dot").forEach((dot, di) => dot.classList.toggle("is-active", di === index));
  };

  el.addEventListener("keydown", (e) => {
    if (count < 2) return;
    if (e.key === "ArrowLeft") go(index - 1);
    if (e.key === "ArrowRight") go(index + 1);
  });
  let touchX = null;
  track.addEventListener("touchstart", (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  track.addEventListener("touchend", (e) => {
    const dx = touchX === null ? 0 : e.changedTouches[0].clientX - touchX;
    if (count > 1 && Math.abs(dx) > 40) go(dx > 0 ? index - 1 : index + 1);
    touchX = null;
  });

  return {
    show(pages, keep) {
      track.replaceChildren(...pages.map((nodes) => {
        const page = document.createElement("div");
        page.className = "shelf__page";
        page.append(...nodes);
        return page;
      }));
      count = pages.length;
      el.classList.toggle("has-arrows", count > 1);
      el.querySelectorAll(":scope > .carousel__btn, :scope > .carousel__dots").forEach((n) => n.remove());
      if (count > 1) {
        const name = label.toLowerCase();
        el.insertAdjacentHTML("beforeend", `
          <button class="carousel__btn carousel__btn--prev" aria-label="Previous ${name}">‹</button>
          <button class="carousel__btn carousel__btn--next" aria-label="More ${name}">›</button>
          <div class="carousel__dots">${pages.map((_, i) =>
            `<button class="carousel__dot" aria-label="Go to page ${i + 1}"></button>`).join("")}</div>
        `);
        el.querySelector(".carousel__btn--prev").addEventListener("click", () => go(index - 1));
        el.querySelector(".carousel__btn--next").addEventListener("click", () => go(index + 1));
        el.querySelectorAll(".carousel__dot").forEach((dot, i) => dot.addEventListener("click", () => go(i)));
      }
      const kept = keep ? [...track.children].findIndex((page) => page.contains(keep)) : -1;
      go(kept >= 0 ? kept : Math.min(index, count - 1));
    },
  };
}

function spineSize(item, type, pages) {
  const h = hash(item.title);
  // DVD cases are all one height (shows and movies match); only books vary
  if (type === "show") return { w: 17, hf: 0.8 };
  if (type === "movie") return { w: 16, hf: 0.8 };
  // thicker for more pages: 250 pages is about 19px, 950 about 39px. Without a page count, the title picks a width.
  const w = pages ? Math.round(Math.min(40, Math.max(14, 12 + pages / 35))) : 18 + (h % 12);
  return { w, hf: BOOK_HEIGHTS[(h >>> 3) % BOOK_HEIGHTS.length] };
}

// A book whose title doesn't fit its spine steps up through the taller height options
// (ending at BOOK_HEIGHT_MAX) until it fits. Re-run on resize, since shelf height follows the window.
function fitSpineTitles(root) {
  const options = [...BOOK_HEIGHTS, BOOK_HEIGHT_MAX].sort((a, b) => a - b);
  root.querySelectorAll(".book--book").forEach((spine) => {
    const title = spine.querySelector(".book__title");
    spine.style.setProperty("--hf", spine.dataset.hf); // start from its own height again
    for (const hf of options) {
      if (title.scrollHeight <= title.clientHeight + 1) break;
      if (hf > Number(spine.style.getPropertyValue("--hf"))) spine.style.setProperty("--hf", hf);
    }
  });
}

// clicking or pressing Enter/Space on a shelf item shows it in the featured card
function makeSelectable(el, item, onSelect) {
  const by = byline(item);
  el.title = item.title;
  el.setAttribute("tabindex", "0");
  el.setAttribute("role", "button");
  el.setAttribute("aria-label", `${item.title}${by ? " by " + by : ""}`);
  el.addEventListener("click", () => onSelect(el));
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect(el);
    }
  });
}

// An album shown face-out: a jewel case (hinge strip, clear plastic, glare) holding the real
// cover, standing on a small wooden display stand. Until the cover loads (or if none is found)
// the case shows a colored insert with the title.
function buildAlbum(item, type, onSelect) {
  const album = document.createElement("div");
  album.className = "album";
  album.innerHTML = `
    <div class="album__case">
      <div class="album__art" style="background:${colorFor(item)}">
        <span class="album__title">${item.title}</span>
      </div>
    </div>
    <div class="album__stand" aria-hidden="true"></div>
  `;
  makeSelectable(album, item, onSelect);

  findCover(item, type).then((url) => {
    if (!url) return;
    const img = new Image();
    img.alt = "";
    img.className = "album__img";
    img.loading = "lazy";
    img.decoding = "async";
    img.onload = () => img.classList.add("is-loaded");
    img.onerror = () => img.remove();
    album.querySelector(".album__art").appendChild(img);
    img.src = url;
  });
  return album;
}

// a fresh bookend for each page of books
function bookend() {
  const t = document.createElement("template");
  t.innerHTML = BOOKEND.trim();
  return t.content.firstChild;
}

// Art nouveau bookend that closes each page of books, in flat iron black, gold, green and white. It's an
// L shaped like a lily of the valley: the iron upright rises against the books and arches over like the
// flower's stem, with white glass bells hanging from it and two stained-glass leaves set in iron below,
// on a base that runs away from the books. Iron lines are drawn twice, gold under black, so they show
// up against the dark shelf.
const BOOKEND = `
  <svg class="bookend" viewBox="-1 0 60 100" preserveAspectRatio="xMinYMax meet" aria-hidden="true">
    <rect x="0" y="95" width="58" height="5" fill="#1d1d1b"/>
    <rect x="0" y="95" width="58" height="1.2" fill="#c9a447"/>
    <path d="M9 95C5 70 11 45 22 28C25 50 21 75 15 95Z" fill="#4e7d4f"/><path d="M9 95C5 70 11 45 22 28Q16 62 12 95Z" fill="#78a868"/><path d="M19 95C25 72 33 52 42 43C42 62 33 82 26 95Z" fill="#4e7d4f"/><path d="M19 95C25 72 33 52 42 43Q32 70 22.5 95Z" fill="#78a868"/><path d="M16 62L19.5 66M10.5 78L14 82M29 70L33 72M24 83L28 85" fill="none" stroke="#1d1d1b" stroke-width=".7" stroke-linejoin="round"/>
    <path d="M9 95C5 70 11 45 22 28C25 50 21 75 15 95ZM19 95C25 72 33 52 42 43C42 62 33 82 26 95Z" fill="none" stroke="#c9a447" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 95C5 70 11 45 22 28C25 50 21 75 15 95ZM19 95C25 72 33 52 42 43C42 62 33 82 26 95Z" fill="none" stroke="#1d1d1b" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M30 95C34 84 44 80 50 86C54 90 50 95 47 92C45 90 47 88 48.5 89.5M4 66C10 66 11 60 8 59C6.5 58.5 6 61 7.5 61.2M22 28C24 20 30 17 33 20C35 22 33 24.5 31 23.5" fill="none" stroke="#c9a447" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 95C34 84 44 80 50 86C54 90 50 95 47 92C45 90 47 88 48.5 89.5M4 66C10 66 11 60 8 59C6.5 58.5 6 61 7.5 61.2M22 28C24 20 30 17 33 20C35 22 33 24.5 31 23.5" fill="none" stroke="#1d1d1b" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M4 95V40C4 18 18 8 32 10C44 12 52 22 52 34C52 40 46 41 45.5 37C45 34 48.5 33.5 49 36" fill="none" stroke="#c9a447" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 95V40C4 18 18 8 32 10C44 12 52 22 52 34C52 40 46 41 45.5 37C45 34 48.5 33.5 49 36" fill="none" stroke="#1d1d1b" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M32.0 10.0V13.4" stroke="#1d1d1b" stroke-width=".9"/><path d="M29.3 18.0C29.1 14.0 34.9 14.0 34.7 18.0L35.6 19.6L33.6 18.7L32.0 19.7L30.4 18.7L28.4 19.6Z" fill="#f6f3ea" stroke="#1d1d1b" stroke-width=".55" stroke-linejoin="round"/><path d="M30.5 14.8Q32.0 12.8 33.5 14.8Z" fill="#c9a447" stroke="#1d1d1b" stroke-width=".55" stroke-linejoin="round"/><path d="M38.7 12.1V14.9" stroke="#1d1d1b" stroke-width=".9"/><path d="M36.0 19.5C35.8 15.5 41.6 15.5 41.4 19.5L42.3 21.1L40.3 20.2L38.7 21.2L37.1 20.2L35.1 21.1Z" fill="#f6f3ea" stroke="#1d1d1b" stroke-width=".55" stroke-linejoin="round"/><path d="M37.2 16.3Q38.7 14.3 40.2 16.3Z" fill="#c9a447" stroke="#1d1d1b" stroke-width=".55" stroke-linejoin="round"/><path d="M44.2 15.9V18.3" stroke="#1d1d1b" stroke-width=".9"/><path d="M41.5 22.9C41.3 18.9 47.1 18.9 46.9 22.9L47.8 24.5L45.8 23.6L44.2 24.6L42.6 23.6L40.6 24.5Z" fill="#f6f3ea" stroke="#1d1d1b" stroke-width=".55" stroke-linejoin="round"/><path d="M42.7 19.7Q44.2 17.7 45.7 19.7Z" fill="#c9a447" stroke="#1d1d1b" stroke-width=".55" stroke-linejoin="round"/><path d="M48.4 20.9V23.1" stroke="#1d1d1b" stroke-width=".9"/><path d="M45.7 27.7C45.5 23.7 51.3 23.7 51.1 27.7L52.0 29.3L50.0 28.4L48.4 29.4L46.8 28.4L44.8 29.3Z" fill="#f6f3ea" stroke="#1d1d1b" stroke-width=".55" stroke-linejoin="round"/><path d="M46.9 24.5Q48.4 22.5 49.9 24.5Z" fill="#c9a447" stroke="#1d1d1b" stroke-width=".55" stroke-linejoin="round"/>
    <circle cx="4" cy="40" r="1.7" fill="#c9a447"/>
  </svg>`;

function buildSpine(item, type, onSelect, pages) {
  const { w, hf } = spineSize(item, type, pages);
  const spine = document.createElement("div");
  spine.className = `book book--${type}`;
  spine.style.setProperty("--c", colorFor(item));
  spine.style.setProperty("--w", `${w}px`);
  spine.style.setProperty("--hf", hf);
  spine.dataset.w = w;   // its own width, before packDvds widens it to fill the shelf
  spine.dataset.hf = hf; // its assigned height, before fitSpineTitles stretches it for a long title
  spine.innerHTML = `<span class="book__title">${item.title}</span>`;
  makeSelectable(spine, item, onSelect);
  return spine;
}

renderBookshelf();
