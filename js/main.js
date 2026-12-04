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
   CAROUSEL (BarePage photos on the theatre page)
   ============================================================ */
function initCarousels() {
  document.querySelectorAll("[data-carousel]").forEach((root) => {
    const track = root.querySelector(".carousel__track");
    const slides = Array.from(root.querySelectorAll(".carousel__slide"));
    const prevBtn = root.querySelector(".carousel__btn--prev");
    const nextBtn = root.querySelector(".carousel__btn--next");
    const dotsWrap = root.querySelector(".carousel__dots");
    if (!track || slides.length === 0) return;

    let index = 0;

    slides.forEach((_, i) => {
      const dot = document.createElement("button");
      dot.className = "carousel__dot";
      dot.setAttribute("aria-label", `Go to photo ${i + 1}`);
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
  });
}
initCarousels();


/* ============================================================
   FOOTER YEAR
   ============================================================ */
/* ============================================================
   HERO LEVER 
   ============================================================ */
const LEVER_PHRASES = [
  { text: "losing on card game bets with dall-e", hint: "tagline inspo from: the last great american dynasty, taylor swift" },
  { text: "sleeping with the television on",                 hint: "sleeping with the television on, billy joel" },
  { text: "i got soul but i'm not a soldier",               hint: "all these things that i've done, the killers" },
  { text: "dynamite with a laser beam; guaranteed to blow your mind",  hint: "killer queen, queen" },
  { text: "i got soul but i'm not a soldier",               hint: "all these things that i've done, the killers" },
];

function initLever() {
  const lever = document.getElementById("lever");
  const target = document.getElementById("hero-swap");
  const hint = document.getElementById("lever-hint");
  if (!lever || !target) return;

  // once the hint has been revealed (hover, keyboard focus, or a tap), it stays visible
  const revealHint = () => hint && hint.classList.add("is-shown");
  ["mouseenter", "focus", "click"].forEach((ev) => lever.addEventListener(ev, revealHint));

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let index = 0;

  // slot-machine roll: the old phrase drops down and out while the new one drops in from above
  function rollTo(next) {
    target.getAnimations({ subtree: true }).forEach((a) => a.finish()); // settle any roll still running
    if (reduceMotion) { target.textContent = next; return; }

    const fromWidth = target.offsetWidth;
    const oldLine = document.createElement("span");
    const newLine = document.createElement("span");
    oldLine.className = "hero__swap-line hero__swap-line--out";
    newLine.className = "hero__swap-line";
    oldLine.textContent = target.textContent;
    oldLine.setAttribute("aria-hidden", "true");
    newLine.textContent = next;
    target.replaceChildren(newLine, oldLine);
    const toWidth = target.offsetWidth;

    const timing = { duration: 650, easing: "cubic-bezier(.3,1.35,.5,1)" }; // slight bounce as it lands
    oldLine.animate(
      [{ transform: "translateY(0)", opacity: 1 }, { transform: "translateY(100%)", opacity: 0 }],
      { duration: 650, easing: "ease-in" }
    );
    target.animate([{ width: `${fromWidth}px` }, { width: `${toWidth}px` }], { duration: 650, easing: "ease-in-out" });
    newLine.animate([{ transform: "translateY(-100%)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }], timing)
      .finished.then(() => { target.textContent = next; }, () => {});
  }

  lever.addEventListener("click", () => {
    lever.classList.remove("is-pulled");
    void lever.offsetWidth; // restart the pull animation on repeat clicks
    lever.classList.add("is-pulled");
    index = (index + 1) % LEVER_PHRASES.length;
    rollTo(LEVER_PHRASES[index].text);
    if (hint) hint.textContent = LEVER_PHRASES[index].hint;
  });
}
initLever();

const yearEl = document.getElementById("year");
if (yearEl) yearEl.textContent = new Date().getFullYear();
