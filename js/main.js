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
    index = (index + 1) % phrases.length;
    rollTo(phrases[index].text);
    target.classList.remove("is-pulsing");
    void target.offsetWidth; // restart the glow on repeat pulls
    target.classList.add("is-pulsing");
    if (hint) hint.textContent = phrases[index].hint;
  });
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
  document.querySelector(".vine")?.remove();
  if (!matchMedia("(min-width: 881px)").matches) return; // the route is drawn for the side-by-side layout
  const slotBox = pageBox(slot);
  const heading = pageBox(headingEl, { text: true });
  const stretch = ((heading.top + heading.bottom) / 2 - slotBox.top - VINE.wallY) / (VINE.aboutY - VINE.wallY);
  const place = ([x, y]) => [slotBox.left + x, slotBox.top + VINE.wallY + (y - VINE.wallY) * stretch];

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "vine");
  const pts = VINE.stem.map(place);
  svg.innerHTML = `<path class="vine__stem" d="${smoothPath(pts)}"/>`;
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
      <path class="vine__leaf" d="M0 0C3 -3.2 8 -3 11 0C8 3 3 3.2 0 0Z"/>
      <path class="vine__leaf-lt" d="M0 0C3 -3.2 8 -3 11 0Z"/></g>`).join(""));
  });
  // lily of the valley bells hanging from the stem
  VINE.bells.forEach((pt) => {
    const f = nearest(pt), p = at(f);
    bit(f, `<path class="vine__pedicel" d="M${p.x} ${p.y}v4"/>
      <g transform="translate(${p.x} ${p.y + 7.5}) scale(.8)">
        <path class="vine__bell" d="M-5 4C-5.4 -4 5.4 -4 5 4L6 6.6L2.6 5.2L0 6.8L-2.6 5.2L-6 6.6Z"/>
        <path class="vine__cap" d="M-2.8 -1.6Q0 -5 2.8 -1.6Z"/></g>`);
  });

  // the gold spear tip, pointing on along the stem toward the about section
  const end = at(1);
  bit(1, `<a class="vine__arrow" href="#about" aria-label="Down to the about section">
    <path transform="translate(${end.x} ${end.y}) rotate(${angleAt(0.998)})" d="M-2 -4.5L11 0L-2 4.5L1.5 0Z"/></a>`);

  if (animate) {
    path.style.strokeDasharray = length;
    path.animate([{ strokeDashoffset: length }, { strokeDashoffset: 0 }], { duration: duration * 1000, easing: "linear" })
      .finished.then(() => { path.style.strokeDasharray = ""; }, () => {}); // so a sway can't clip the tip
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
  if (!vine || !vine.path.isConnected || vine.path.getAnimations().length) return; // not while it's still growing
  if (!vine.sway) vine.sway = swayGeometry(vine.pts);
  vine.sway.starts.push(performance.now());
  if (vine.sway.starts.length === 1) requestAnimationFrame(swayFrame);
  pulseVine();
}

// a glowing pulse that runs down the stem with the breeze, like the neon flash on the machine
function pulseVine() {
  const { path } = vine;
  const pulse = path.cloneNode();
  pulse.setAttribute("class", "vine__pulse");
  path.after(pulse); // over the stem, under the leaves and bells
  const length = path.getTotalLength(), seg = 70;
  pulse.style.strokeDasharray = `${seg} ${length + seg}`;
  pulse.animate([
    { strokeDashoffset: seg, opacity: 0 },
    { opacity: 1, offset: 0.08 },
    { opacity: 1, offset: 0.85 },
    { strokeDashoffset: -length, opacity: 0 },
  ], { duration: SWAY_TRAVEL * 1000, easing: "linear" }).finished.then(() => pulse.remove(), () => pulse.remove());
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
  path.parentNode.querySelectorAll(".vine__pulse").forEach((pulse) => pulse.setAttribute("d", d)); // pulses ride the sway
  // the leaves, bells and arrow move with the stem beside them
  bits.forEach(({ g, f }) => {
    const i = Math.max(1, along.findIndex((u) => u >= f));
    const k = along[i] > along[i - 1] ? (f - along[i - 1]) / (along[i] - along[i - 1]) : 0;
    const d = swayShift(f, ts), n0 = across[i - 1], n1 = across[i];
    g.setAttribute("transform", `translate(${d * (n0[0] + (n1[0] - n0[0]) * k)} ${d * (n0[1] + (n1[1] - n0[1]) * k)})`);
  });
  if (sway.starts.length) requestAnimationFrame(swayFrame);
}

// click "jay fernando" or "about" for a quick neon flash (styled in css as .is-glowing)
document.querySelectorAll(".hero__title, #about h2").forEach((el) => {
  el.dataset.tube = el.textContent.trim(); // the tube light behind the word is drawn from this copy
  el.addEventListener("click", () => {
    el.classList.remove("is-glowing");
    void el.offsetWidth; // restart it on repeat clicks
    el.classList.add("is-glowing");
  });
  el.addEventListener("animationend", () => el.classList.remove("is-glowing"));
});

const yearEl = document.getElementById("year");
if (yearEl) yearEl.textContent = new Date().getFullYear();
