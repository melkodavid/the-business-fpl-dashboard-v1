// Share cards: a Share button anywhere on the site opens a preview of a PNG
// drawn like a tabloid back page, with the phone's share menu, or a download
// where there isn't one. Pages call shareButton(key, spec); one click handler
// does the rest. What a card says is built in shareSpecs.js; the banter lines
// live in data/banter.json.

const W = 1080;
const RED = "#c4151c", INK = "#17140f", PAPER = "#e9e2d0", GREY = "#4f483b";
const PHOTO_H = 400, ROW_H = 62, CHART_H = 150;
// how far down each manager's photo their face is, so the crop keeps it in
// (add a line when someone changes their photo; 0.35 suits most)
const FACE_AT = { anthony: 0.18, david: 0.34, ibrahim: 0.43, lu: 0.4, marshall: 0.36, mitch: 0.37, muk: 0.48, noah: 0.46, pat: 0.22, zac: 0.3 };
const specs = new Map(); // key -> { spec, managers, banter, season }
const images = new Map(); // src -> Promise<HTMLImageElement|null>
let bound = false;

/** The same card always gets the same line, on every phone. */
export function pickLine(lines, seed, words = {}) {
  if (!lines?.length) return "";
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return lines[h % lines.length].replace(/\{(\w+)\}/g, (all, k) => words[k] ?? all);
}

export function shareButton(key, spec, { managers, data }, label = "Share") {
  specs.set(key, { spec, managers, banter: data.banter ?? {}, season: data.history?.seasons?.find((s) => s.isCurrent)?.year });
  // fetch the pictures now, so the preview opens at once when tapped
  for (const id of new Set([spec.hero, ...spec.boxes.map((b) => b.managerId)])) loadImage(badgeSrc(managers, id));
  loadImage(photoSrc(managers, spec.hero));
  bind();
  return `<button type="button" class="share-btn${label ? "" : " is-icon"}" data-share="${key}" aria-label="Share this">↗${label ? ` ${label}` : ""}</button>`;
}

const manager = (managers, id) => managers.all.find((m) => m.id === id);

function badgeSrc(managers, id) {
  const m = manager(managers, id);
  if (/\.(png|jpe?g|svg|webp|gif)$/i.test(m?.badge ?? "")) return m.badge;
  return m?.personKey && m.hasBadge !== false ? `assets/badges/${m.personKey}.png` : null;
}

const photoSrc = (managers, id) => {
  const m = manager(managers, id);
  return m?.personKey && m.hasPhoto !== false ? `assets/managers/${m.personKey}.jpg` : null;
};

function loadImage(src) {
  if (!src || typeof Image === "undefined") return Promise.resolve(null);
  if (!images.has(src)) {
    images.set(src, new Promise((done) => {
      const img = new Image();
      img.onload = () => done(img);
      img.onerror = () => done(null);
      img.src = src;
    }));
  }
  return images.get(src);
}

// ---------------------------------------------------------------------------
// drawing
// ---------------------------------------------------------------------------
const FACE = { head: "'Bebas Neue'", bar: "'Barlow Condensed'", body: "Archivo", serif: "'Playfair Display'" };
const GUTTER = 40;

// draws one line, shrinking it until it fits `max`; returns its width
function text(ctx, str, x, y, { face = "body", size, weight = 700, fill = INK, align = "left", max, style = "" }) {
  let px = size;
  do { ctx.font = `${style} ${weight} ${px}px ${FACE[face]}, serif`; px -= 2; } while (max && ctx.measureText(str).width > max && px > 14);
  ctx.fillStyle = fill;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
  return ctx.measureText(str).width;
}

function wrap(ctx, str, max) {
  const lines = [""];
  for (const word of String(str).split(" ")) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (ctx.measureText(next).width > max && lines.at(-1)) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

// the headline as large as it can go over two lines
function fitHeadline(ctx, words) {
  let size = 220, lines;
  do {
    ctx.font = `400 ${size}px ${FACE.head}, sans-serif`;
    lines = wrap(ctx, words, W - GUTTER * 2);
    size -= 6;
  } while (size > 60 && (lines.length > 2 || lines.some((l) => ctx.measureText(l).width > W - GUTTER * 2)));
  return { size: size + 6, lines };
}

const clean = (team) => team.replace(/\s*\*+$/, "") || team;

const box = (ctx, x, y, w, h, fill) => { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); };
// the thick-and-thin rule newspapers divide a page with
const doubleRule = (ctx, x, y, w) => { box(ctx, x, y, w, 5, INK); box(ctx, x, y + 9, w, 1.5, INK); };

// ---- paper and ink ------------------------------------------------------
// seeded, so a card looks the same every time it's drawn
function seeded(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tile(size, paint) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  paint(c.getContext("2d"));
  return c;
}

const grainTile = (random) => tile(256, (ctx) => {
  const image = ctx.createImageData(256, 256);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = 150 + Math.floor(random() * 106);
    image.data.set([v, v, v, 255], i);
  }
  ctx.putImageData(image, 0, 0);
});

function overlay(ctx, pattern, x, y, w, h, mode, alpha) {
  ctx.save();
  ctx.globalCompositeOperation = mode;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = ctx.createPattern(pattern, "repeat");
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

// newsprint: an off-white sheet, blotchy, with fibres, browning at the edges
function paper(ctx, h, random) {
  box(ctx, 0, 0, W, h, PAPER);
  for (let i = 0; i < 70; i++) {
    const x = random() * W, y = random() * h, r = 60 + random() * 220;
    const blot = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tone = random() > 0.45 ? "120,96,52" : "255,252,240";
    blot.addColorStop(0, `rgba(${tone},${0.05 + random() * 0.05})`);
    blot.addColorStop(1, `rgba(${tone},0)`);
    box(ctx, x - r, y - r, r * 2, r * 2, blot);
  }
  ctx.lineWidth = 1;
  for (let i = 0; i < h * 2; i++) {
    const x = random() * W, y = random() * h, a = random() * Math.PI, len = 3 + random() * 11;
    ctx.strokeStyle = `rgba(92,70,38,${0.05 + random() * 0.14})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  for (const [x0, y0, x1, y1] of [[0, 0, 70, 0], [W, 0, W - 70, 0], [0, 0, 0, 70], [0, h, 0, h - 90]]) {
    const edge = ctx.createLinearGradient(x0, y0, x1, y1);
    edge.addColorStop(0, "rgba(108,82,40,0.28)");
    edge.addColorStop(1, "rgba(108,82,40,0)");
    box(ctx, 0, 0, W, h, edge);
  }
}

// the crease where it's been folded in half
function fold(ctx, h) {
  const y = Math.round(h * 0.52);
  const shade = ctx.createLinearGradient(0, y - 38, 0, y + 38);
  shade.addColorStop(0, "rgba(60,45,20,0)");
  shade.addColorStop(0.46, "rgba(60,45,20,0.1)");
  shade.addColorStop(0.5, "rgba(255,255,255,0.2)");
  shade.addColorStop(0.56, "rgba(255,255,255,0.07)");
  shade.addColorStop(1, "rgba(60,45,20,0)");
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  box(ctx, 0, y - 38, W, 76, shade);
  ctx.restore();
}

// printed look for a photo: a touch washed out, with a halftone dot screen
function screenPrint(ctx, x, y, w, h) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.globalCompositeOperation = "saturation";
  ctx.globalAlpha = 0.4;
  box(ctx, x, y, w, h, "#808080");
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = 0.12;
  box(ctx, x, y, w, h, "#6b5a3a");
  ctx.restore();
  const dots = tile(6, (d) => {
    d.fillStyle = "#000";
    for (const [cx, cy] of [[1.5, 1.5], [4.5, 4.5]]) { d.beginPath(); d.arc(cx, cy, 1.25, 0, Math.PI * 2); d.fill(); }
  });
  overlay(ctx, dots, x, y, w, h, "multiply", 0.22);
}

// ---- pieces -------------------------------------------------------------
function drawBadge(ctx, m, img, x, y, h) {
  if (img) {
    const scale = Math.min((h * 0.95) / img.width, h / img.height);
    ctx.drawImage(img, x - (img.width * scale) / 2, y + (h - img.height * scale) / 2, img.width * scale, img.height * scale);
    return;
  }
  const w = h * 0.87;
  ctx.fillStyle = m?.color ?? "#5a6472";
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h * 0.62);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x - w / 2, y + h * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const badge = m?.badge && !/\./.test(m.badge) ? m.badge : null;
  text(ctx, badge ?? m?.abbreviation ?? "?", x, y + h * 0.5, { size: h * (badge ? 0.42 : 0.24), weight: 900, fill: "#fff", align: "center" });
}

// the winner's photo, cropped to fill; their badge on club colours if there's none
function drawHero(ctx, managers, id, photo, badge, x, y, w, h) {
  const m = manager(managers, id);
  if (photo) {
    const scale = Math.max(w / photo.width, h / photo.height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const tall = photo.height * scale;
    const offset = Math.min(Math.max((FACE_AT[m?.personKey] ?? 0.35) * tall - h * 0.45, 0), tall - h);
    ctx.drawImage(photo, x + (w - photo.width * scale) / 2, y - offset, photo.width * scale, tall);
    ctx.restore();
  } else {
    box(ctx, x, y, w, h, m?.color ?? "#5a6472");
    drawBadge(ctx, m, badge, x + w / 2, y + 55, h - 110);
  }
  screenPrint(ctx, x, y, w, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  text(ctx, `${m?.playerName ?? ""}, ${clean(managers.name(id))}`, x, y + h + 32, { face: "serif", size: 25, weight: 600, style: "italic", fill: GREY, max: w });
}

// a red starburst stuck over the corner of the photo with the number that matters
function drawStamp(ctx, stamp, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.17);
  ctx.shadowColor = "rgba(40,20,0,0.35)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  for (let i = 0; i < 40; i++) {
    const r = i % 2 ? 80 : 96, a = (i / 40) * Math.PI * 2;
    ctx[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = "#ffd21e";
  ctx.fill();
  ctx.shadowColor = "transparent";
  text(ctx, stamp.big, 0, 18, { face: "head", size: 86, weight: 400, fill: RED, align: "center", max: 128 });
  text(ctx, stamp.small, 0, 48, { face: "bar", size: 28, weight: 800, align: "center", max: 118 });
  ctx.restore();
}

// how the win chance moved: one side above the middle line, the other below
function drawChart(ctx, chart, name, x, y, w, h) {
  const v = chart.values;
  const px = (i) => x + (i * w) / Math.max(v.length - 1, 1);
  const py = (p) => y + h - (p / 100) * h;
  ctx.strokeStyle = "rgba(17,16,20,0.45)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
  for (const [fill, up] of [["rgba(200,24,30,0.78)", true], ["rgba(17,16,20,0.6)", false]]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, up ? y : y + h / 2, w, h / 2);
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(x, y + h / 2);
    v.forEach((p, i) => ctx.lineTo(px(i), py(p)));
    ctx.lineTo(x + w, y + h / 2);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  }
  ctx.setLineDash([3, 6]);
  ctx.beginPath();
  ctx.moveTo(x, y + h / 2);
  ctx.lineTo(x + w, y + h / 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.beginPath();
  v.forEach((p, i) => (i ? ctx.lineTo(px(i), py(p)) : ctx.moveTo(px(i), py(p))));
  ctx.stroke();
  if (!chart.comeback) return;
  const isUp = chart.comeback.managerId === chart.upId;
  const low = isUp ? Math.min(...v) : Math.max(...v);
  const i = v.indexOf(low);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(px(i), py(low), 10, 0, Math.PI * 2);
  ctx.fill();
  // on its own tag, so the line never runs through the words
  const label = `${name(chart.comeback.managerId)}: ${chart.comeback.chance}% chance`;
  ctx.font = `900 23px ${FACE.body}, sans-serif`;
  const half = ctx.measureText(label).width / 2 + 14;
  const tx = Math.min(Math.max(px(i) - half - 24, x + half), x + w - half);
  const ty = Math.min(Math.max(py(low) + (isUp ? -10 : 34), y + 32), y + h - 10);
  box(ctx, tx - half, ty - 26, half * 2, 35, "rgba(17,16,20,0.92)");
  text(ctx, label, tx, ty, { size: 23, weight: 900, fill: "#fff", align: "center" });
}

export async function drawCard({ spec, managers, banter, season }) {
  await Promise.all(["400 40px 'Bebas Neue'", "800 40px 'Barlow Condensed'", "700 40px Archivo", "900 40px Archivo", "600 40px 'Playfair Display'", "italic 600 40px 'Playfair Display'"].map((f) => document.fonts?.load(f).catch(() => {})));
  const [photo, ...badges] = await Promise.all([loadImage(photoSrc(managers, spec.hero)), ...[spec.hero, ...spec.boxes.map((b) => b.managerId)].map((id) => loadImage(badgeSrc(managers, id)))]);
  const name = (id) => managers.playerName(id).split(" ")[0] || managers.name(id);
  const inner = W - GUTTER * 2;

  // lay out first: the page is as tall as what it has to say
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = 100;
  let ctx = canvas.getContext("2d");
  const head = fitHeadline(ctx, spec.headline.toUpperCase());
  const quote = pickLine(banter[spec.banter.kind], spec.banter.seed, spec.banter);
  ctx.font = `italic 600 40px ${FACE.serif}, serif`;
  const quoteLines = quote ? wrap(ctx, quote, inner) : [];
  const lineH = head.size * 0.88;
  const headTop = 196;
  const headEnd = headTop + lineH * head.lines.length;
  const ruleY = headEnd + 30 + quoteLines.length * 50;
  const photoTop = ruleY + 40;
  const columnsTop = photoTop + PHOTO_H + 66;
  const rows = Math.max(0, ...spec.columns.map((c) => c.rows.length));
  const chartTop = columnsTop + (rows ? 62 + rows * ROW_H + 10 : 0);
  const height = Math.round(chartTop + (spec.chart ? CHART_H + 56 : 0) + 44);

  canvas.height = height;
  ctx = canvas.getContext("2d");
  const random = seeded(`${spec.banter.seed}-${spec.headline}`);
  paper(ctx, height, random);

  // masthead, with the gameweek boxed beside the title
  box(ctx, 18, 18, W - 36, 120, RED);
  text(ctx, "THE BUSINESS", GUTTER, 118, { face: "head", size: 118, weight: 400, fill: "#fbf6ea" });
  if (spec.week) {
    box(ctx, W - 184, 32, 148, 92, "#fbf6ea");
    text(ctx, "Gameweek", W - 110, 58, { face: "bar", size: 24, weight: 800, align: "center" });
    text(ctx, String(spec.week), W - 110, 118, { face: "head", size: 70, weight: 400, fill: RED, align: "center" });
  }
  // the dateline: the gameweek is already in the box, so don't say it twice
  const section = spec.kicker.replace(/,? ?\bgameweek \d+\b/i, "").replace(/^[,\s]+/, "");
  const dateline = { "": "Match report", live: "Live report", awards: "Awards", Trade: "Transfer news" }[section] ?? section;
  box(ctx, 18, 144, W - 36, 2, INK);
  text(ctx, dateline, GUTTER, 174, { face: "serif", size: 23, weight: 600, style: "italic", max: 700 });
  text(ctx, `Season ${season ?? ""}`, W - GUTTER, 174, { face: "serif", size: 23, weight: 600, style: "italic", align: "right" });
  box(ctx, 18, 188, W - 36, 2, INK);

  head.lines.forEach((line, i) => text(ctx, line, W / 2, headTop + lineH * (i + 1), { face: "head", size: head.size, weight: 400, align: "center" }));
  quoteLines.forEach((line, i) => text(ctx, line, W / 2, headEnd + 56 + i * 50, { face: "serif", size: 40, weight: 600, style: "italic", align: "center" }));
  doubleRule(ctx, GUTTER, ruleY, inner);

  // photo on the left, the result and the story beside it
  const side = 520, sideW = W - GUTTER - side;
  drawHero(ctx, managers, spec.hero, photo, badges[0], GUTTER, photoTop, 440, PHOTO_H);
  box(ctx, 500, photoTop, 1.5, PHOTO_H + 40, "rgba(17,16,20,0.55)");
  spec.boxes.forEach((b, i) => {
    const y = photoTop + i * 104;
    box(ctx, side, y, sideW, 94, b.dim ? "rgba(17,16,20,0.11)" : INK);
    const fg = b.dim ? INK : "#fbf6ea";
    drawBadge(ctx, manager(managers, b.managerId), badges[i + 1], side + 46, y + 17, 60);
    text(ctx, clean(managers.name(b.managerId)), side + 96, y + 62, { face: "bar", size: 44, weight: 800, fill: fg, max: sideW - 240 });
    text(ctx, String(b.value), side + sideW - 18, y + 78, { face: "head", size: 88, weight: 400, fill: fg, align: "right" });
  });
  let y = photoTop + spec.boxes.length * 104 + 40;
  for (const fact of spec.facts) {
    ctx.font = `600 29px ${FACE.serif}, serif`;
    const lines = wrap(ctx, fact, sideW - 32);
    if (y + (lines.length - 1) * 36 > photoTop + PHOTO_H + 30) break;
    box(ctx, side, y - 20, 14, 14, RED);
    lines.forEach((line, i) => text(ctx, line, side + 30, y + i * 36, { face: "serif", size: 29, weight: 600 }));
    y += lines.length * 36 + 18;
  }
  if (spec.stamp) drawStamp(ctx, spec.stamp, 410, photoTop + 26);

  // who did it, set out like the results page
  if (rows) {
    const two = spec.columns.length > 1;
    const width = two ? (inner - 40) / 2 : inner;
    doubleRule(ctx, GUTTER, columnsTop - 8, inner);
    if (two) box(ctx, W / 2, columnsTop + 16, 1.5, 44 + rows * ROW_H, "rgba(17,16,20,0.55)");
    spec.columns.slice(0, 2).forEach((column, i) => {
      const x = i ? W / 2 + 20 : GUTTER;
      text(ctx, column.title, x, columnsTop + 48, { face: "bar", size: 40, weight: 800, fill: RED, max: width });
      column.rows.forEach((row, k) => {
        const top = columnsTop + 98 + k * ROW_H;
        const nameW = text(ctx, row.name, x, top, { size: 30, weight: 900, max: width - 110 });
        const valueW = row.value === "" ? 0 : text(ctx, String(row.value), x + width, top + 12, { face: "head", size: 50, weight: 400, align: "right" });
        // dotted leader from the name to the number
        ctx.fillStyle = "rgba(17,16,20,0.4)";
        if (valueW) for (let dx = x + nameW + 12; dx < x + width - valueW - 10; dx += 11) ctx.fillRect(dx, top - 4, 3, 3);
        if (row.note) text(ctx, row.note, x, top + 25, { face: "serif", size: 20, weight: 600, style: "italic", fill: GREY, max: width - 90 });
      });
    });
  }

  if (spec.chart) {
    doubleRule(ctx, GUTTER, chartTop - 2, inner);
    text(ctx, `How it happened:  ▲ ${name(spec.chart.upId)}  ▼ ${name(spec.chart.downId)}`, GUTTER, chartTop + 40, { face: "bar", size: 30, weight: 800, max: inner });
    drawChart(ctx, spec.chart, name, GUTTER, chartTop + 54, inner, CHART_H);
  }

  // ink soaking unevenly into the page, then the fold
  const grain = grainTile(random);
  overlay(ctx, grain, 0, 0, W, height, "multiply", 0.28);
  overlay(ctx, grain, 3, 5, W, height, "screen", 0.07);
  fold(ctx, height);
  return canvas;
}

// ---------------------------------------------------------------------------
// preview, share, download
// ---------------------------------------------------------------------------
function close() {
  const box = document.querySelector(".share-modal");
  if (!box) return;
  URL.revokeObjectURL(box.querySelector("img").src);
  box.remove();
}

async function open(key) {
  const entry = specs.get(key);
  if (!entry) return;
  const canvas = await drawCard(entry);
  const blob = await new Promise((done) => canvas.toBlob(done, "image/png"));
  const file = new File([blob], `the-business-${key}.png`, { type: "image/png" });
  const url = URL.createObjectURL(blob);
  const canShare = Boolean(navigator.canShare?.({ files: [file] }));
  close();
  const box = document.createElement("div");
  box.className = "share-modal";
  box.innerHTML = `
    <div class="share-sheet" role="dialog" aria-label="Share card">
      <img src="${url}" alt="Share card preview">
      <div class="share-actions">
        ${canShare ? `<button type="button" class="share-go">Share</button>` : ""}
        <a class="share-save${canShare ? "" : " share-go"}" href="${url}" download="${file.name}">Download</a>
        <button type="button" class="share-close">Close</button>
      </div>
    </div>`;
  box.addEventListener("click", (e) => { if (e.target === box || e.target.closest(".share-close")) close(); });
  // a fresh tap, so the phone lets the share menu open
  box.querySelector("button.share-go")?.addEventListener("click", () => navigator.share({ files: [file] }).catch(() => {}));
  document.body.append(box);
}

function bind() {
  if (bound || typeof document === "undefined") return;
  bound = true;
  document.addEventListener("click", (e) => {
    const button = e.target.closest("[data-share]");
    if (!button) return;
    e.preventDefault();
    open(button.dataset.share);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  window.addEventListener("hashchange", close);
}
