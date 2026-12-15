/* ============================================================
   NAV PARTIAL — loaded once per page, then marks the active link
   by comparing each link's href to the current file name
   ============================================================ */
async function loadNav() {
  const mount = document.getElementById("program-nav");
  if (!mount) return;
  try {
    const res = await fetch("partials/nav.html");
    mount.innerHTML = await res.text();
  } catch (err) {
    console.error("Nav failed to load:", err);
    return;
  }

  const current = location.pathname.split("/").pop() || "index.html";
  mount.querySelectorAll(".program-nav__list a").forEach((link) => {
    if (link.getAttribute("href") === current) link.classList.add("is-active");
  });

  // mobile toggle
  const toggle = document.createElement("button");
  toggle.className = "program-nav__toggle";
  toggle.setAttribute("aria-label", "Toggle menu");
  toggle.setAttribute("aria-expanded", "false");
  toggle.innerHTML = "<span></span><span></span><span></span>";
  mount.appendChild(toggle);

  const list = mount.querySelector(".program-nav__list");
  toggle.addEventListener("click", () => {
    const isOpen = list.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", String(isOpen));
  });
  list.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      list.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
    });
  });
}
loadNav();

/* ============================================================
   THEATRE PAGE
   The productions list is plain HTML in theatre.html. Photos come from data/theatre.json:
     "photos": [{ src, caption }]  (src empty = placeholder box)
   ============================================================ */
async function renderTheatre() {
  const photos = document.getElementById("theatre-photos");
  if (!photos) return;

  try {
    const res = await fetch("data/theatre.json");
    if (!res.ok) throw new Error("theatre.json not found");
    const data = await res.json();

    if (photos && Array.isArray(data.photos)) {
      photos.innerHTML = data.photos.map((ph) => `
        <figure class="theatre-photo">
          ${ph.src
            ? `<img src="${ph.src}" alt="${ph.caption || ""}" loading="lazy">`
            : `<div class="theatre-photo__ph">PHOTO</div>`}
          ${ph.caption ? `<figcaption>${ph.caption}</figcaption>` : ""}
        </figure>`).join("");
    }
  } catch (err) {
    console.error("Theatre content failed to load:", err);
  }
}
renderTheatre();

/* ============================================================
   TABS (theatre page)
   A [data-tabs] bar of role="tab" buttons; each button's aria-controls is the id of the
   panel it shows ("panel-NAME"). The open tab goes in the URL as #NAME, so
   theatre.html#performing opens the performing tab. (Panel ids differ from the #NAME on purpose:
   if they matched, the browser would jump down to the panel on load.)
   ============================================================ */
function initTabs() {
  document.querySelectorAll("[data-tabs]").forEach((bar) => {
    const tabs = Array.from(bar.querySelectorAll('[role="tab"]'));
    if (!tabs.length) return;
    const panelOf = (tab) => document.getElementById(tab.getAttribute("aria-controls"));
    const nameOf = (tab) => tab.getAttribute("aria-controls").replace(/^panel-/, "");

    function open(tab, { focus = false, updateHash = true } = {}) {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = panelOf(t);
        if (panel) panel.hidden = !on;
      });
      if (focus) tab.focus();
      if (updateHash) history.replaceState(null, "", `#${nameOf(tab)}`);
    }

    tabs.forEach((tab, i) => {
      tab.addEventListener("click", () => open(tab));
      tab.addEventListener("keydown", (e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (step) open(tabs[(i + step + tabs.length) % tabs.length], { focus: true });
        if (e.key === "Home") open(tabs[0], { focus: true });
        if (e.key === "End") open(tabs[tabs.length - 1], { focus: true });
      });
    });

    const fromHash = tabs.find((t) => `#${nameOf(t)}` === location.hash);
    open(fromHash || tabs[0], { updateHash: false });

    // in-page links like <a href="#rimalower"> switch tabs too
    window.addEventListener("hashchange", () => {
      const target = tabs.find((t) => `#${nameOf(t)}` === location.hash);
      if (target) open(target, { updateHash: false });
    });
  });
}
initTabs();

/* ============================================================
   CAROUSEL (photos on the theatre page; the shelf pages through its items with it too)
   Each child of .carousel__track is one slide. Returns goTo(index).
   ============================================================ */
function initCarousel(root, slideName = "photo") {
  const track = root.querySelector(".carousel__track");
  const slides = Array.from(track?.children || []);
  const prevBtn = root.querySelector(".carousel__btn--prev");
  const nextBtn = root.querySelector(".carousel__btn--next");
  const dotsWrap = root.querySelector(".carousel__dots");
  if (slides.length === 0) return;

  let index = 0;

  slides.forEach((_, i) => {
    const dot = document.createElement("button");
    dot.className = "carousel__dot";
    dot.setAttribute("aria-label", `Go to ${slideName} ${i + 1}`);
    dot.addEventListener("click", () => goTo(i));
    dotsWrap.appendChild(dot);
  });
  const dots = Array.from(dotsWrap.querySelectorAll(".carousel__dot"));

  function goTo(i) {
    index = (i + slides.length) % slides.length;
    track.style.transform = `translateX(-${index * 100}%)`;
    dots.forEach((d, di) => d.classList.toggle("is-active", di === index));
  }

  prevBtn.addEventListener("click", () => goTo(index - 1));
  nextBtn.addEventListener("click", () => goTo(index + 1));

  root.setAttribute("tabindex", "0");
  root.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") goTo(index - 1);
    if (e.key === "ArrowRight") goTo(index + 1);
  });

  // basic touch swipe
  let touchStartX = null;
  track.addEventListener("touchstart", (e) => { touchStartX = e.touches[0].clientX; }, { passive: true });
  track.addEventListener("touchend", (e) => {
    if (touchStartX === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 40) goTo(dx > 0 ? index - 1 : index + 1);
    touchStartX = null;
  });

  goTo(0);
  return goTo;
}
document.querySelectorAll("[data-carousel]").forEach((root) => initCarousel(root));


/* ============================================================
   FOOTER YEAR
   ============================================================ */
/* ============================================================
   HERO LEVER 
   ============================================================ */

// phrases live in data/lever.json: each entry has the tagline "text" and the gray "hint"
// shown under the lever while that phrase is up. they show in order, then loop.
let rollTagline = () => {}; // moves the tagline on to the next phrase, once the phrases have loaded
async function initLever() {
  const lever = document.getElementById("lever");
  const target = document.getElementById("hero-swap");
  const hint = document.getElementById("lever-hint");
  if (!lever || !target) return;

  let phrases;
  try {
    phrases = await (await fetch("data/lever.json")).json();
  } catch (err) {
    console.error("Lever phrases failed to load:", err);
    return;
  }
  if (!phrases.length) return;

  // start on the first entry, so the JSON is the only place the phrases need editing
  target.textContent = phrases[0].text;
  if (hint) hint.textContent = phrases[0].hint;


  // hold the phrase box at the height of the tallest phrase (wrapped to the current width),
  // so the slot machine and icons below never shift. Re-measured when the window resizes.
  function reserveSpace() {
    const showing = target.textContent;
    target.style.minHeight = "";
    let tallest = 0;
    for (const p of phrases) {
      target.textContent = p.text;
      tallest = Math.max(tallest, target.offsetHeight);
    }
    target.textContent = showing;
    target.style.minHeight = `${tallest}px`;
  }
  reserveSpace();
  document.fonts?.ready.then(reserveSpace); // again once the web font is in, since it changes the wrapping
  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(reserveSpace, 150);
  });

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let index = 0;

  // slot-machine roll: the old phrase drops down and out while the new one drops in from above
  function rollTo(next) {
    target.getAnimations({ subtree: true }).forEach((a) => a.finish()); // settle any roll still running
    if (reduceMotion) { target.textContent = next; return; }

    const oldLine = document.createElement("span");
    const newLine = document.createElement("span");
    oldLine.className = "hero__swap-line hero__swap-line--out";
    newLine.className = "hero__swap-line";
    oldLine.textContent = target.textContent;
    oldLine.setAttribute("aria-hidden", "true");
    newLine.textContent = next;
    target.replaceChildren(newLine, oldLine);

    const timing = { duration: 650, easing: "cubic-bezier(.3,1.35,.5,1)" }; // slight bounce as it lands
    oldLine.animate(
      [{ transform: "translateY(0)", opacity: 1 }, { transform: "translateY(100%)", opacity: 0 }],
      { duration: 650, easing: "ease-in" }
    );
    newLine.animate([{ transform: "translateY(-100%)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }], timing)
      .finished.then(() => { target.textContent = next; }, () => {});
  }

  // the vine lasts only while you're on this page: leaving for another tab and coming back starts over
  let grown = false;
  window.addEventListener("pageshow", (e) => {
    if (e.persisted && grown) { clearVine(); grown = false; } // back from another page, restored as it was left
  });
  lever.addEventListener("click", () => {
    if (!grown) {
      grown = true;
      growVine(lever, !reduceMotion);
    } else if (!reduceMotion) swayVine();
    // each slot machine reel lands on a random one of its three symbols
    lever.querySelectorAll(".slot__strip").forEach((strip) => strip.style.setProperty("--k", Math.floor(Math.random() * 3)));
    lever.classList.remove("is-pulled");
    void lever.offsetWidth; // restart the pull animation on repeat clicks
    lever.classList.add("is-pulled");
    nextPhrase();
    flashNeon(document.documentElement, "is-neon"); // everything glows, as when the name or about is clicked
  });
  function nextPhrase() {
    index = (index + 1) % phrases.length;
    rollTo(phrases[index].text);
    if (hint) hint.textContent = phrases[index].hint;
  }
  rollTagline = nextPhrase;
}
initLever();

/* ============================================================
   VINE - grows on the first pull: from the slot machine's left side it loops down out of the
   hero, past the "about" heading, and ends in a gold arrow that links to that section.
   Same wrought-iron and glass style as the machine. Drawn in page coordinates, so it can cross
   from the hero into the next section.
   ============================================================ */
const SVG_NS = "http://www.w3.org/2000/svg";

let vineListeners = null; // stops the redraws below when the vine is cleared

function growVine(slot, animate) {
  const heading = document.querySelector("#about h2");
  if (!heading) return;
  drawVine(slot, heading, animate);
  vineListeners = new AbortController();
  const { signal } = vineListeners;
  // images still loading can move the heading: redraw, already grown, once they're in
  if (document.readyState !== "complete") window.addEventListener("load", () => drawVine(slot, heading, false), { once: true, signal });
  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => drawVine(slot, heading, false), 150);
  }, { signal });
  signal.addEventListener("abort", () => clearTimeout(resizeTimer));
}

function clearVine() {
  vineListeners?.abort();
  vineListeners = null;
  document.querySelector(".vine")?.remove();
  vine = null;
}

// page-coordinate box of an element, or of just its text with { text: true } (a heading's box is full width)
function pageBox(el, { text = false } = {}) {
  let r = el.getBoundingClientRect();
  if (text) {
    const range = document.createRange();
    range.selectNodeContents(el);
    r = range.getBoundingClientRect();
  }
  return { left: r.left + scrollX, top: r.top + scrollY, right: r.right + scrollX, bottom: r.bottom + scrollY,
           width: r.width, height: r.height };
}

// The vine's route, traced from a sketch of the page: points in CSS px from the slot machine's top left
// corner. It leaves the machine's left wall (at y 44), swoops out left, curls up through a small loop,
// arches across and back through a wide flat loop, drops beside the "about" heading (whose middle was at
// y 417.5) and sweeps right to the arrow. Across, the distances stay as drawn; down, they stretch or
// shrink so the vine still starts at the wall and reaches the heading wherever it lands.
// Leaves and bells attach to the stem nearest where they were drawn.
const VINE = {
  wallY: 44,
  aboutY: 417.5,
  stem: [[11, 44], [-8, 44], [-20.5, 50], [-30.5, 65], [-37, 90], [-37, 115], [-28, 135], [-8, 152.5], [17, 167.5],
    [42, 175], [64.5, 174], [87, 160], [94.5, 144], [87, 136], [74.5, 137.5], [66, 150], [67, 166], [77, 175],
    [102, 184], [127, 187.5], [167, 190], [197, 196.5], [222, 212.5], [232, 232.5], [228, 255], [217, 272.5],
    [194.5, 287.5], [162, 297.5], [127, 300], [106, 296], [103, 284], [122, 277], [149.5, 277.5], [169.5, 286],
    [183, 302.5], [192, 327.5], [189.5, 355], [184.5, 380], [181, 400], [187, 415], [212, 426], [247, 430],
    [277, 424], [302, 411], [327, 408.5], [342, 412.5], [357, 432.5], [369.5, 442.5]],
  leaves: [[-35.5, 62.5], [12, 151], [219.5, 225], [237, 252.5], [174.5, 372.5], [264.5, 439], [334.5, 408.5]],
  bells: [[147, 205], [197, 297.5], [105.5, 312.5]],
};

// a smooth curve through the points (Catmull-Rom, as cubic Béziers)
function smoothPath(pts) {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[i - 1] || pts[i], pts[i], pts[i + 1], pts[i + 2] || pts[i + 1]];
    d += `C${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ` +
         `${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`;
  }
  return d;
}

let vine = null; // the drawn vine: its stem, the points it runs through, and the leaves, bells and arrow on it

function drawVine(slot, headingEl, animate) {
  vine = null;
  slot.classList.remove("is-lit");
  document.querySelector(".vine")?.remove();
  if (!matchMedia("(min-width: 881px)").matches) return; // the route is drawn for the side-by-side layout
  const slotBox = pageBox(slot);
  const heading = pageBox(headingEl, { text: true });
  const stretch = ((heading.top + heading.bottom) / 2 - slotBox.top - VINE.wallY) / (VINE.aboutY - VINE.wallY);
  const place = ([x, y]) => [slotBox.left + x, slotBox.top + VINE.wallY + (y - VINE.wallY) * stretch];

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "vine");
  const pts = VINE.stem.map(place);
  // the stem, with a green neon glow under it that lights with everything else (html.is-neon in css)
  const d = smoothPath(pts);
  svg.innerHTML = `<defs><filter id="vine-neon" x="-10%" y="-10%" width="120%" height="120%">
      <feGaussianBlur stdDeviation="3"/></filter></defs>
    <path class="vine__glow" d="${d}" filter="url(#vine-neon)"/>
    <path class="vine__stem" d="${d}"/>
    <path class="vine__hit" d="${d}"/>`;
  document.body.appendChild(svg);

  const path = svg.querySelector(".vine__stem");
  const length = path.getTotalLength();
  const duration = Math.min(5, Math.max(2.5, length / 260)); // seconds, at a steady pace
  const at = (f) => path.getPointAtLength(length * f);
  const angleAt = (f) => {
    const p = at(Math.max(0, f - 0.002)), q = at(Math.min(1, f + 0.002));
    return (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
  };
  // where along the stem (0 to 1) is nearest a drawn point
  const samples = Array.from({ length: 501 }, (_, i) => at(i / 500));
  const nearest = (pt) => {
    const [x, y] = place(pt);
    let best = 0;
    samples.forEach((p, i) => {
      if (Math.hypot(p.x - x, p.y - y) < Math.hypot(samples[best].x - x, samples[best].y - y)) best = i;
    });
    return best / 500;
  };
  // each bit appears as the stem reaches it
  vine = { path, pts, bits: [] };
  const bit = (f, markup) => {
    const g = document.createElementNS(SVG_NS, "g");
    g.setAttribute("class", "vine__bit");
    g.style.setProperty("--delay", animate ? `${f * duration}s` : "0s");
    g.innerHTML = markup;
    svg.appendChild(g);
    vine.bits.push({ g, f });
  };

  // leaves in pairs, one on each side, angled off the stem
  VINE.leaves.forEach((pt) => {
    const f = nearest(pt), p = at(f);
    bit(f, [50, -50].map((turn) => `<g transform="translate(${p.x} ${p.y}) rotate(${angleAt(f) + turn})">
      <g class="vine__leaf-grow"><path class="vine__leaf" d="M0 0C3 -3.2 8 -3 11 0C8 3 3 3.2 0 0Z"/>
      <path class="vine__leaf-lt" d="M0 0C3 -3.2 8 -3 11 0Z"/></g></g>`).join(""));
  });
  // lily of the valley bells hanging from the stem
  VINE.bells.forEach((pt) => {
    const f = nearest(pt), p = at(f);
    bit(f, `<path class="vine__pedicel" d="M${p.x} ${p.y}v4"/>
      <g transform="translate(${p.x} ${p.y + 7.5}) scale(.8)"><g class="vine__bloom">
        <path class="vine__bell" d="M-5 4C-5.4 -4 5.4 -4 5 4L6 6.6L2.6 5.2L0 6.8L-2.6 5.2L-6 6.6Z"/>
        <path class="vine__cap" d="M-2.8 -1.6Q0 -5 2.8 -1.6Z"/></g></g>`);
  });

  // the gold spear tip, pointing on along the stem toward the about section
  const end = at(1);
  bit(1, `<a class="vine__arrow" href="#about" aria-label="Down to the about section">
    <path transform="translate(${end.x} ${end.y}) rotate(${angleAt(0.998)})" d="M-2 -4.5L11 0L-2 4.5L1.5 0Z"/></a>`);

  if (animate) {
    // the first grow comes in mutated (thick, glowing, leaves and lilies swollen), then fades to the delicate vine
    svg.classList.add("is-mutant");
    slot.classList.add("is-lit"); // the machine stays lit until the vine has grown
    const glow = svg.querySelector(".vine__glow");
    const growth = [path, glow].map((line) => {
      line.style.strokeDasharray = length;
      return line.animate([{ strokeDashoffset: length }, { strokeDashoffset: 0 }], { duration: duration * 1000, easing: "linear" });
    });
    growth[0].finished.then(() => {
      [path, glow].forEach((line) => { line.style.strokeDasharray = ""; }); // so a sway can't clip the tip
      svg.classList.add("is-full");
      slot.classList.remove("is-lit");
      setTimeout(() => svg.classList.remove("is-mutant"), 400);
    }, () => {});
  } else {
    svg.classList.add("is-full");
  }
  svg.getBoundingClientRect(); // let the bits start hidden, so they fade in on cue
  svg.classList.add("is-grown");
}

// a breeze that runs along the vine: it starts at the machine and travels down the line to the arrow.
// Each stretch stays still until it arrives, gives one soft sway and settles, so the movement follows
// the line instead of the whole vine bending at once. The leaves, bells and arrow sway with it.
// Each pull sends a new breeze, even while others are still running: where they meet, they add up.
const SWAY_SIZE = 2.5, SWAY_TRAVEL = 2.2, SWAY_TIME = 0.9; // furthest one sways in px; seconds to run the vine; seconds each stretch sways

function swayVine() {
  if (!vine || !vine.path.isConnected || !vine.path.parentNode.classList.contains("is-full")) return; // not while it's still growing
  if (!vine.sway) vine.sway = swayGeometry(vine.pts);
  vine.sway.starts.push(performance.now());
  if (vine.sway.starts.length === 1) requestAnimationFrame(swayFrame);
}

// how far along the stem each point is (0 to 1), and which way is sideways there
function swayGeometry(pts) {
  const steps = pts.map((p, i) => (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0));
  const total = steps.reduce((a, b) => a + b);
  let run = 0;
  const along = steps.map((d) => (run += d) / total);
  const across = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(a[1] - b[1]) / len, (b[0] - a[0]) / len];
  });
  return { along, across, starts: [] };
}

// sideways push at a point (0 to 1 along the stem) from all the breezes running, t seconds after each began
function swayShift(u, ts) {
  let d = 0;
  for (const t of ts) {
    const s = (t - u * SWAY_TRAVEL) / SWAY_TIME; // 0 to 1 while this stretch sways
    if (s > 0 && s < 1) d += Math.sin(2 * Math.PI * s) * Math.sin(Math.PI * s); // out and back
  }
  return SWAY_SIZE * Math.max(-1.6, Math.min(1.6, d)) * Math.min(1, u / 0.05); // capped, held at the machine
}

function swayFrame(now) {
  if (!vine?.sway || !vine.path.isConnected) return;
  const { path, pts, bits, sway } = vine;
  const { along, across } = sway;
  sway.starts = sway.starts.filter((start) => (now - start) / 1000 < SWAY_TRAVEL + SWAY_TIME);
  const ts = sway.starts.map((start) => Math.max(0, (now - start) / 1000));
  const d = smoothPath(pts.map((p, i) => {
    const shift = swayShift(along[i], ts);
    return [p[0] + across[i][0] * shift, p[1] + across[i][1] * shift];
  }));
  path.setAttribute("d", d);
  path.parentNode.querySelectorAll(".vine__glow, .vine__hit").forEach((line) => line.setAttribute("d", d)); // the glow and click area ride the sway
  // the leaves, bells and arrow move with the stem beside them
  bits.forEach(({ g, f }) => {
    const i = Math.max(1, along.findIndex((u) => u >= f));
    const k = along[i] > along[i - 1] ? (f - along[i - 1]) / (along[i] - along[i - 1]) : 0;
    const d = swayShift(f, ts), n0 = across[i - 1], n1 = across[i];
    g.setAttribute("transform", `translate(${d * (n0[0] + (n1[0] - n0[0]) * k)} ${d * (n0[1] + (n1[1] - n0[1]) * k)})`);
  });
  if (sway.starts.length) requestAnimationFrame(swayFrame);
}

// neon flash (styled in css): pulling the slot machine, or clicking the name, "about", either photo or
// the vine, lights everything that glows, with .is-neon on <html>
function flashNeon(el, name) {
  el.classList.remove(name);
  void el.offsetWidth; // restart it on repeat clicks
  el.classList.add(name);
  clearTimeout(el.neonTimer);
  el.neonTimer = setTimeout(() => el.classList.remove(name), 2100); // each flash lasts 2s (--neon-time)
}
document.querySelectorAll(".hero__title, #about h2").forEach((el) => {
  el.dataset.tube = el.textContent.trim(); // the tube light behind the word is drawn from this copy
});
// clicking anything that glows lights everything and rolls the tagline on: the name, "about", both
// photos, the vine (its stem and arrow), the tagline, the social icons and the menu sidebar (the slot
// machine does the same from its own handler)
function lightUp() {
  flashNeon(document.documentElement, "is-neon");
  rollTagline();
}
const GLOWS = ".hero__title, #about h2, .hero-photo, .about__portrait img, .vine__hit, .vine__arrow, .hero__swap, .hero__social a, .program-nav";
document.addEventListener("click", (e) => { if (e.target.closest?.(GLOWS)) lightUp(); });

/* ============================================================
   MEADOW - overgrown grass along the bottom of the home page: up from the bottom of the footer,
   filling the space under the second photo and wrapping round the bottom of the about text. Drawn behind the page in page coordinates, sized from
   where the photo's caption and the text end, so it's redrawn when the layout changes.
   ============================================================ */
function drawMeadow() {
  document.querySelector(".meadow")?.remove();
  const caption = document.querySelector(".about__portrait p");
  const copy = document.querySelector(".about__copy");
  const footer = document.querySelector(".site-footer");
  const section = document.getElementById("about");
  if (!caption || !copy || !footer || !section) return;

  const cap = pageBox(caption), text = pageBox(copy), foot = pageBox(footer), area = pageBox(section);
  const ground = foot.top; // the grass grows from the footer's top line
  const left = area.left, width = area.width;
  const sideBySide = cap.right < text.left;
  // how tall the grass may grow at each x: into the empty space under the caption and under the text,
  // stopping short of both; on narrow screens, where they stack, a band along the bottom
  const underCaption = ground - cap.bottom - 18;
  const underText = Math.max(40, ground - text.bottom - 14);
  const reach = (x) => {
    if (!sideBySide) return 110;
    // eased across the gutter and a little way either side of it, so there's no cliff between them
    const t = Math.min(1, Math.max(0, (x - cap.right + 70) / Math.max(1, text.left - cap.right + 140)));
    return underCaption + (underText - underCaption) * t * t * (3 - 2 * t);
  };

  let seed = 7; // the same meadow every time
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const r = (a, b) => a + rand() * (b - a);
  const n = (v) => Math.round(v * 10) / 10;
  const P = (pts) => smoothPath(pts.map(([x, y]) => [n(x), n(y)]));
  // a grass blade: a slender curve from the ground, tall ones bending over further and broader at the base
  const blade = (x, h, tone, lean = r(-0.28, 0.28) * h, base = ground) => {
    lean = Math.max(-80, Math.min(80, lean));
    // keep the tip in the empty space where it ends up, not just where the blade's rooted
    // (and inside the meadow's edges); a blade that's too tall stops somewhere short of the limit, so the
    // tops stay ragged instead of trimmed level
    lean = Math.max(left + 2 - x, Math.min(left + width - 2 - x, lean));
    const room = Math.min(reach(x), reach(x + lean)) - (ground - base);
    if (h > room) { const k = Math.max(0, room * r(0.6, 1)) / h; lean *= k; h *= k; }
    if (h < 2) return "";
    const w = Math.min(8, Math.max(1.6, h * r(0.02, 0.03)));
    const tipX = x + lean, tipY = base - h, cx = x + lean * 0.15, cy = base - h * 0.6;
    return `<path class="meadow__blade meadow__blade--${tone}" data-x="${n(x)}" data-h="${n(h)}" data-b="${n(base)}" d="M${n(x - w)} ${n(base)}` +
      `Q${n(cx - w * 0.5)} ${n(cy)} ${n(tipX)} ${n(tipY)}Q${n(cx + w * 0.5)} ${n(cy)} ${n(x + w)} ${n(base)}Z"/>`;
  };
  // rolling banks for a layer of grass to grow on, so the layers root at different levels: a few slow
  // swells (flat to the footer in places), capped so they stay low under the text
  const bank = (amp) => {
    const waves = [0, 1, 2].map(() => [r(0.01, 0.03), r(0, 6.3), r(0.4, 1)]);
    return (x) => {
      const v = waves.reduce((sum, [f, ph, a]) => sum + Math.sin(x * f + ph) * a, 0) / 2;
      return Math.max(0, Math.min(reach(x) * 0.45, v * amp));
    };
  };
  // the bank itself, in the layer's colour, so the lifted grass has ground under it
  const mound = (lift, tone) => {
    const pts = [];
    for (let x = left; x <= left + width; x += 4) pts.push([x, ground - lift(x)]);
    return `<path class="meadow__blade--${tone}" d="${P(pts)}L${n(left + width)} ${n(ground)}L${n(left)} ${n(ground)}Z"/>`;
  };
  // one layer of grass, grown in tufts rather than a level lawn: each tuft has its own height, fans out
  // from its root, and some are only stubble, with low blades scattered between them
  const grass = (lo, hi, tones, dense = () => 1, most = Infinity, lift = null) => {
    const banked = !!lift;
    let out = banked ? mound(lift, tones[0]) : "";
    // blades on a bank are rooted a little way down into it, so their flat ends never show
    const root = banked ? (x) => ground - lift(x) + Math.min(6, lift(x)) : () => ground;
    lift = lift || (() => 0);
    for (let x = left + r(0, 20); x < left + width; x += r(6, 20) / dense(x)) {
      const roll = r(0, 1); // now and then a patch of stubble, or a tuft shooting up past the rest
      const tall = roll < 0.12 ? r(0.1, 0.25) : roll > 0.88 ? r(hi, 1) : r(lo, hi);
      const spread = r(5, 14), count = Math.round(r(6, 13));
      for (let i = 0; i < count; i++) {
        const off = r(-1, 1), bx = x + off * spread;
        if (bx < left + 2 || bx > left + width - 2) continue;
        const h = Math.min(most, reach(bx) * tall * r(0.55, 1.1) * (1 - Math.abs(off) * 0.35));
        if (h > 3) out += blade(bx, h + ground - root(bx) - lift(bx), tones[Math.floor(r(0, tones.length))], off * h * 0.35 + r(-0.12, 0.12) * h, root(bx));
      }
      const gx = x + r(8, 18);
      out += blade(gx, reach(gx) * r(0.03, 0.12) + ground - root(gx) - lift(gx), tones[0], undefined, root(gx)); // a low blade in the gap
    }
    // a fringe of short blades all along the bank's top, over the roots of the rest, so the edge reads as turf
    if (banked) for (let x = left; x < left + width; x += r(1.5, 3.5)) {
      if (lift(x) > 1) out += blade(x, r(6, 16) + Math.min(6, lift(x)), tones[Math.floor(r(0, tones.length))], undefined, root(x));
    }
    return out;
  };
  // a thick, even-ish sward at the foot of it all, so the grass reads full rather than see-through
  const sward = (tones) => {
    let out = "";
    for (let x = left + 1; x < left + width - 1; x += r(1.2, 2.6)) {
      out += blade(x, Math.min(reach(x), r(12, 30) * (0.7 + 0.6 * rand())), tones[Math.floor(r(0, tones.length))]);
    }
    return out;
  };
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "meadow");
  svg.setAttribute("aria-hidden", "true");
  // tall soft grass at the back on the highest banks, then shorter grass on lower ones, a thick sward
  // along the footer, and short grass in front
  svg.innerHTML = `<g class="meadow__grass">${grass(0.55, 1, ["pale", "pale", "sage"], undefined, Infinity, bank(60))}</g>
    <g class="meadow__grass">${grass(0.3, 0.8, ["sage", "mid", "pale"], undefined, Infinity, bank(30))}</g>
    <g class="meadow__grass">${sward(["sage", "mid", "mid", "pale"])}</g>
    <g class="meadow__grass">${grass(0.1, 0.45, ["mid", "deep", "sage"])}</g>`;
  document.body.appendChild(svg);
  meadow = { ground, blades: [...svg.querySelectorAll(".meadow__blade")].map((el) => ({ el, x: +el.dataset.x, h: +el.dataset.h, b: +el.dataset.b })) };
}

// the grass rustles round the mouse: blades near it bend the way it's moving (and a little away from it),
// then spring back with a wobble. The meadow sits behind the page, so this follows the mouse everywhere
// and only acts when it's over the grass
let meadow = null;
function initRustle() {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const RADIUS = 60;
  let lastX = null, pending = null;
  const settle = (el) => {
    el.style.transition = "transform 1.4s cubic-bezier(.25, 1.9, .4, 1)"; // overshoots back and forth as it settles
    el.style.transform = "";
  };
  const rustle = () => {
    const { x, y } = pending;
    pending = null;
    const moved = lastX === null ? 0 : x - lastX;
    lastX = x;
    if (!meadow || y > meadow.ground + 4 || !moved) return;
    for (const blade of meadow.blades) {
      const dx = blade.x - x;
      if (Math.abs(dx) > RADIUS || y < blade.b - blade.h || y > blade.b + 4) continue; // too far along, or above its tip
      const near = 1 - Math.abs(dx) / RADIUS;
      const angle = Math.max(-16, Math.min(16, moved * 0.9)) * near + Math.sign(dx) * 5 * near;
      blade.el.style.transition = "transform .18s ease-out";
      blade.el.style.transform = `rotate(${angle.toFixed(1)}deg)`;
      clearTimeout(blade.timer);
      blade.timer = setTimeout(() => settle(blade.el), 160);
    }
  };
  document.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    if (!pending) requestAnimationFrame(rustle);
    pending = { x: e.pageX, y: e.pageY };
  }, { passive: true });
}

if (document.getElementById("about") && document.querySelector(".about__portrait")) {
  drawMeadow();
  initRustle();
  document.fonts?.ready.then(drawMeadow);
  window.addEventListener("load", drawMeadow);
  let meadowTimer;
  window.addEventListener("resize", () => {
    clearTimeout(meadowTimer);
    meadowTimer = setTimeout(drawMeadow, 150);
  });
}

const yearEl = document.getElementById("year");
if (yearEl) yearEl.textContent = new Date().getFullYear();
