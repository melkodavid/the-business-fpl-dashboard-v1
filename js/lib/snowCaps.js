// Settled snow for the Christmas theme. Every card gets its own drift, worked
// out from its width and a seed: it piles up over the top edge, thins towards
// the corners, spills unevenly down the front, and is shaded and flecked so it
// reads as powder rather than a white shape. Drawn once per card on a small
// canvas (nothing animates), and redrawn only when a card changes size.

// ---- the shape (pure: no DOM, so it can be tested) --------------------------
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Smooth 1-D noise, 0..1, the same every time for the same seed.
function noise(seed) {
  const at = (i) => seededRandom((seed ^ Math.imul(i + 1013, 374761393)) >>> 0)();
  return (x) => { const i = Math.floor(x), f = x - i, u = f * f * f * (f * (f * 6 - 15) + 10); return at(i) * (1 - u) + at(i + 1) * u; };
}

// Rounded heaps: a run of soft mounds blended so they melt into one another,
// which is how settled snow lies (noise alone gives a torn-paper edge).
function heaps(rand, width, { every, min, max, low }) {
  const list = [];
  for (let x = -max; x < width + max; x += every * (0.55 + rand() * 0.9)) list.push({ x, s: min + rand() * (max - min), a: low + rand() * (1 - low) });
  return (x) => { let sum = 0; for (const m of list) { const d = (x - m.x) / m.s; if (d > -3 && d < 3) sum += Math.pow(m.a * Math.exp(-d * d), 3); } return Math.min(1, Math.cbrt(sum)); };
}

// { rise(x), fall(x), base(x) }: how far the snow stands above the edge and hangs
// below it, and how far the edge itself has dropped away at x (a rounded corner of
// radius `radiusL`/`radiusR`: snow lies on the gentle part of the curve, and the
// steep part sheds it).
// `left`/`right` are how far it takes to round off at each end; `skip` leaves the
// right end bare (a cut corner). Thin ledges (`patchy`) only hold snow in places.
const SHEDS = 0.22; // share of a corner's radius, from the side, too steep to hold snow
export function snowProfile({ width, over, drip, left = 16, right = 16, skip = 0, patchy = 0, seed = 1, bank = false, radiusL = 0, radiusR = 0 }) {
  const rand = seededRandom(seed);
  const swell = heaps(rand, width, { every: 120, min: 60, max: 150, low: 0.45 });
  const mound = heaps(rand, width, { every: 44, min: 18, max: 42, low: 0.15 });
  const spill = heaps(rand, width, { every: 30, min: 7, max: 19, low: 0.05 });
  const sag = noise(seed + 389), cover = noise(seed + 613);
  const round = (t) => { const k = 1 - Math.max(0, Math.min(1, t)); return Math.sqrt(1 - k * k); };
  const fromL = radiusL * SHEDS, fromR = skip || radiusR * SHEDS;
  const ends = (x) => (bank ? 1 : round((x - fromL) / left) * round((width - fromR - x) / right));
  const arc = (x, r) => (x >= r ? 0 : r - Math.sqrt(Math.max(0, r * r - (r - Math.max(0, x)) ** 2)));
  // past where it sheds, there's no snow: hold the depth there so the outline stays simple
  const base = (x) => Math.max(arc(Math.max(x, fromL), radiusL), skip ? 0 : arc(Math.max(width - x, fromR), radiusR));
  const held = (x) => { if (!patchy) return 1; const k = Math.max(0, Math.min(1, (cover(x / 85) - patchy * Math.min(1, width / 1000)) / 0.3 + (width < 500 ? 0.3 : 0))); const h = k * k * (3 - 2 * k); return Math.max(0, (h - 0.22) / 0.78); }; // a dusting too thin to see is left out
  return {
    rise: (x) => over * (0.12 + 0.5 * swell(x) + 0.38 * mound(x)) * ends(x) * held(x),
    base,
    fall: (x) => drip * (0.1 + 0.9 * spill(x) * (0.35 + 0.65 * sag(x / 70))) * ends(x) * held(x),
  };
}

const hash = (text) => { let h = 2166136261; for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

// ---- the drawing ------------------------------------------------------------
const PAD = 6;       // room for the cast shadow and loose powder
const ICICLE = 12;   // room below the spill

function paint(canvas, opts) {
  const { width, over, drip, icicles = false, seed } = opts;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const height = PAD + over + drip + ICICLE + Math.ceil(Math.max(opts.radiusL ?? 0, opts.radiusR ?? 0) * 0.4);
  canvas.width = Math.ceil(width * dpr);
  canvas.height = Math.ceil(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const g = canvas.getContext("2d");
  g.scale(dpr, dpr);
  const { rise, fall, base } = snowProfile(opts);
  const rand = seededRandom(seed + 9001);
  const edge = PAD + over;

  const top = new Path2D(), bottom = new Path2D(), body = new Path2D();
  for (let x = 0; x <= width; x += 1) { const y = edge + base(x) - rise(x); x ? top.lineTo(x, y) : top.moveTo(x, y); x ? body.lineTo(x, y) : body.moveTo(x, y); }
  for (let x = width; x >= 0; x -= 1) { const y = edge + base(x) + fall(x); x === width ? bottom.moveTo(x, y) : bottom.lineTo(x, y); body.lineTo(x, y); }
  body.closePath();

  // the shadow it throws on the card
  g.save(); g.shadowColor = "rgba(0,0,0,0.55)"; g.shadowBlur = 5 * dpr; g.shadowOffsetY = 2.5 * dpr; g.fillStyle = "#dfe9f4"; g.fill(body); g.restore();

  // icicles hang from the low points, behind the snow itself
  if (icicles) {
    const spots = [];
    for (let x = 24; x < width - 40; x += 9) if (fall(x) > drip * 0.5 && fall(x) >= fall(x - 9) && fall(x) >= fall(x + 9)) spots.push(x);
    for (const x of spots) {
      if (rand() > 0.6) continue;
      const len = 4 + rand() * (ICICLE - 5), half = 0.9 + rand() * 0.9, y = edge + base(x) + fall(x) - 1.5;
      const ice = g.createLinearGradient(0, y, 0, y + len);
      ice.addColorStop(0, "rgba(226,239,250,0.95)"); ice.addColorStop(0.55, "rgba(186,212,234,0.6)"); ice.addColorStop(1, "rgba(214,232,247,0.25)");
      g.fillStyle = ice; g.beginPath(); g.moveTo(x - half, y); g.quadraticCurveTo(x - half * 0.5, y + len * 0.6, x, y + len); g.quadraticCurveTo(x + half * 0.5, y + len * 0.6, x + half, y); g.fill();
      g.strokeStyle = "rgba(255,255,255,0.65)"; g.lineWidth = 0.4; g.beginPath(); g.moveTo(x - half * 0.3, y + 1); g.lineTo(x - half * 0.1, y + len * 0.6); g.stroke();
    }
  }

  // lit from above: bright on top, rolling into blue shade down the front face
  const light = g.createLinearGradient(0, edge - over, 0, edge + drip);
  const bend = over / (over + drip);
  light.addColorStop(0, "#ffffff"); light.addColorStop(Math.min(0.95, bend * 0.92), "#f5f9fe"); light.addColorStop(Math.min(0.98, bend + 0.14), "#dde8f3"); light.addColorStop(1, "#b4c7dc");
  g.fillStyle = light; g.fill(body);

  g.save(); g.clip(body);
  // soft hollows and swells, so no two stretches catch the light the same way
  for (let n = 0; n < width / 22; n++) {
    const x = rand() * width, y = edge - over + rand() * (over + drip), r = 7 + rand() * 20, lift = rand() < 0.45;
    const blot = g.createRadialGradient(x, y, 0, x, y, r);
    blot.addColorStop(0, lift ? "rgba(255,255,255,0.4)" : "rgba(126,158,194,0.2)"); blot.addColorStop(1, "rgba(160,185,214,0)");
    g.fillStyle = blot; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // rim: a bright crest along the top, a cool underside along the spill
  g.lineJoin = "round";
  g.strokeStyle = "rgba(94,126,164,0.28)"; g.lineWidth = 4; g.stroke(bottom);
  g.strokeStyle = "rgba(84,114,152,0.34)"; g.lineWidth = 1.5; g.stroke(bottom);
  g.strokeStyle = "rgba(255,255,255,0.95)"; g.lineWidth = 1.6; g.stroke(top);
  // powder grain
  for (let n = 0; n < width * (over + drip) * 0.16; n++) {
    g.fillStyle = rand() < 0.5 ? `rgba(255,255,255,${(0.25 + rand() * 0.5).toFixed(2)})` : `rgba(104,136,174,${(0.08 + rand() * 0.16).toFixed(2)})`;
    const s = 0.5 + rand() * 0.5; g.fillRect(rand() * width, edge - over + rand() * (over + drip), s, s);
  }
  g.restore();

  // crumbly edges: loose grains along the crest and clinging under the spill
  for (let n = 0; n < width * 0.28; n++) {
    const x = rand() * width, up = rand() < 0.7, depth = up ? rise(x) : fall(x);
    if (depth < 1.2) continue;
    g.fillStyle = up ? `rgba(255,255,255,${(0.55 + rand() * 0.45).toFixed(2)})` : `rgba(206,221,236,${(0.4 + rand() * 0.4).toFixed(2)})`;
    g.beginPath(); g.arc(x, edge + base(x) + (up ? (rand() - 0.5) * 0.9 - depth : depth - rand() * 0.8), 0.25 + rand() * 0.45, 0, Math.PI * 2); g.fill();
  }
}

// ---- placing it --------------------------------------------------------------
// over/drip: how deep it lies; left/right: how far in it starts (cut corners).
const LEDGES = [
  [".lv.lv-house", { over: 14, drip: 11, left: 14, right: 14, icicles: true }],
  [".cup-theme", { over: 13, drip: 10, left: 14, right: 14, icicles: true }],
  [".hm-champ", { over: 14, drip: 11, left: 12, right: 12, icicles: true }],
  [".md-feature", { over: 13, drip: 9, left: 16, right: 26, skip: 34, icicles: true }],
  [".md-strip", { over: 6, drip: 3, left: 14, right: 18, skip: 20, patchy: 0.2 }],
  [".tk-form", { over: 12, drip: 9, left: 12, right: 12, icicles: true }], // also a .card, so it goes first
  [".card", { over: 13, drip: 10, left: 12, right: 12, icicles: true, minWidth: 200 }],
  [".tk-card", { over: 8, drip: 5, left: 18, right: 18, patchy: 0.12 }],
  [".hm-tile", { over: 9, drip: 5, left: 14, right: 14, patchy: 0.14 }],
  [".podium-place", { over: 9, drip: 6, left: 18, right: 18 }],
  [".lv-match", { over: 7, drip: 4, left: 18, right: 18, patchy: 0.2 }],
  [".lv-plm", { over: 6, drip: 3, left: 14, right: 14, patchy: 0.28 }],
  [".tcg:not(.tcg-mini)", { over: 9, drip: 5, left: 22, right: 22, patchy: 0.1 }],
];

const clipped = (el) => { const s = getComputedStyle(el); return s.overflowX !== "visible" || s.overflowY !== "visible" || s.clipPath !== "none"; };

export function startSnowCaps(root, strip) {
  const placed = new Map(); // ledge -> { cap, beside, opts, seed, key }
  const sizes = new ResizeObserver((entries) => { for (const e of entries) if (placed.has(e.target)) lay(e.target); });

  function lay(el) {
    const p = placed.get(el);
    const width = Math.round(el.offsetWidth);
    if (p.beside) { // a ledge that clips its contents: the snow sits beside it, over its top edge
      p.cap.style.left = `${el.offsetLeft}px`;
      p.cap.style.top = `${el.offsetTop - p.opts.over - PAD}px`;
      const waiting = (el.classList.contains("reveal") && !el.classList.contains("in-view")) || (/\bmd-(feature|strip)\b/.test(el.className) && !el.classList.contains("md-in"));
      p.cap.classList.toggle("is-waiting", waiting);
    } else {
      p.cap.style.left = `${-el.clientLeft}px`;
      p.cap.style.top = `${-el.clientTop - p.opts.over - PAD}px`;
    }
    const shape = getComputedStyle(el), [radiusL, radiusR] = [shape.borderTopLeftRadius, shape.borderTopRightRadius].map((r) => Math.min(40, parseFloat(r) || 0));
    const key = `${width}/${radiusL}/${radiusR}`;
    if (width && key !== p.key) { p.key = key; paint(p.cap, { ...p.opts, width, radiusL, radiusR, seed: p.seed }); }
  }

  function scan() {
    for (const [el, p] of placed) if (!el.isConnected || !p.cap.isConnected) { p.cap.remove(); sizes.unobserve(el); placed.delete(el); }
    const taken = new Set(placed.keys());
    for (const [selector, opts] of LEDGES) {
      [...root.querySelectorAll(selector)].forEach((el, i) => {
        if (taken.has(el) || el.closest("[hidden]") || el.offsetWidth < (opts.minWidth ?? 110)) return;
        taken.add(el);
        const cap = document.createElement("canvas");
        cap.className = "st-cap";
        cap.setAttribute("aria-hidden", "true");
        const beside = clipped(el);
        const host = beside ? el.parentElement : el;
        if (getComputedStyle(host).position === "static") host.style.position = "relative";
        host.append(cap);
        placed.set(el, { cap, beside, opts, seed: hash(`${selector}#${i}`), key: "" });
        lay(el);
        sizes.observe(el);
      });
    }
    for (const el of placed.keys()) lay(el); // anything above may have pushed these down
  }

  let queued = false;
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; scan(); }); } };
  const ours = (nodes) => [...nodes].every((n) => n.classList?.contains("st-cap"));
  new MutationObserver((list) => { if (list.some((m) => m.type === "attributes" ? !m.target.classList.contains("st-cap") : !(ours(m.addedNodes) && ours(m.removedNodes)))) later(); })
    .observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden"] });
  new ResizeObserver(later).observe(root);
  document.fonts?.ready.then(later);

  // the strip under the menu: a bank of snow along its bottom edge
  if (strip) {
    const bank = document.createElement("canvas");
    bank.className = "st-cap st-bank";
    strip.append(bank);
    let drawn = 0;
    const draw = () => { const width = strip.offsetWidth; if (width && width !== drawn) { drawn = width; paint(bank, { width, over: 11, drip: 7, bank: true, seed: 2412 }); } };
    draw();
    new ResizeObserver(draw).observe(strip);
  }
  scan();
}
