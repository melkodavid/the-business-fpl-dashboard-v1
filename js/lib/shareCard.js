// Share cards: a Share button anywhere on the site opens a preview of a PNG
// (badges, scores, one line of banter) with the phone's share menu, or a
// download where there isn't one. Pages call shareButton(key, spec); one
// click handler does the rest. Lines of banter live in data/banter.json.
//
// spec = { kicker, title?, sides: [{ managerId, score?, lines? }], banter: { kind, seed, ...words }, season }

const SIZE = 1080;
const specs = new Map(); // key -> { spec, managers, banter }
const images = new Map(); // src -> Promise<HTMLImageElement|null>
let bound = false;

/** The same card always gets the same line, on every phone. */
export function pickLine(lines, seed, words = {}) {
  if (!lines?.length) return "";
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return lines[h % lines.length].replace(/\{(\w+)\}/g, (all, k) => words[k] ?? all);
}

/** Which set of lines suits a match. */
export function matchKind(home, away, live = false) {
  if (live) return home === away ? "liveLevel" : "live";
  if (home === away) return "draw";
  const margin = Math.abs(home - away);
  return margin >= 25 ? "rout" : margin <= 5 ? "narrow" : "win";
}

export const firstName = (managers, id) => managers.playerName(id).split(" ")[0] || managers.name(id);

/** A match card: score order as given, banter written from the leader's side. */
export function matchSpec(managers, { gw, homeId, awayId, homeScore, awayScore, live = false, kicker }) {
  const [w, l] = homeScore >= awayScore ? [homeId, awayId] : [awayId, homeId];
  return {
    kicker: kicker ?? `Gameweek ${gw} · ${live ? "Live" : "Full time"}`,
    sides: [{ managerId: homeId, score: homeScore }, { managerId: awayId, score: awayScore }],
    banter: {
      kind: matchKind(homeScore, awayScore, live), seed: `${gw}-${homeId}-${awayId}`,
      w: firstName(managers, w), l: firstName(managers, l), margin: Math.abs(homeScore - awayScore),
    },
  };
}

export function shareButton(key, spec, { managers, data }, label = "Share") {
  specs.set(key, { spec, managers, banter: data.banter ?? {}, season: data.history?.seasons?.find((s) => s.isCurrent)?.year });
  // fetch the badges now, so the preview opens at once when tapped
  for (const side of spec.sides) loadImage(badgeSrc(managers, side.managerId));
  bind();
  return `<button type="button" class="share-btn${label ? "" : " is-icon"}" data-share="${key}" aria-label="Share this">↗${label ? ` ${label}` : ""}</button>`;
}

const manager = (managers, id) => managers.all.find((m) => m.id === id);

function badgeSrc(managers, id) {
  const m = manager(managers, id);
  if (/\.(png|jpe?g|svg|webp|gif)$/i.test(m?.badge ?? "")) return m.badge;
  return m?.personKey && m.hasBadge !== false ? `assets/badges/${m.personKey}.png` : null;
}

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
function fit(ctx, text, maxWidth, size, font) {
  let px = size;
  do { ctx.font = font(px); px -= 2; } while (ctx.measureText(text).width > maxWidth && px > 18);
  return text;
}

function wrap(ctx, text, maxWidth) {
  const lines = [""];
  for (const word of text.split(" ")) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && lines.at(-1)) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

// the club badge as the site draws it: the image if there is one, otherwise a
// shield in the manager's colour with their abbreviation (or emoji)
function drawBadge(ctx, m, img, x, y, h) {
  if (img) {
    const scale = Math.min((h * 0.95) / img.width, h / img.height);
    ctx.drawImage(img, x - (img.width * scale) / 2, y + (h - img.height * scale) / 2, img.width * scale, img.height * scale);
    return;
  }
  const w = h * 0.87;
  ctx.fillStyle = m?.color ?? "#5a6472";
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h * 0.62);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x - w / 2, y + h * 0.62);
  ctx.closePath();
  ctx.fill();
  const badge = m?.badge && !/\./.test(m.badge) ? m.badge : null;
  ctx.fillStyle = "#fff";
  ctx.font = `800 ${Math.round(h * (badge ? 0.45 : 0.24))}px Archivo, sans-serif`;
  ctx.textBaseline = "middle";
  ctx.fillText(badge ?? m?.abbreviation ?? "?", x, y + h * 0.42);
  ctx.textBaseline = "alphabetic";
}

export async function drawCard({ spec, managers, banter, season }) {
  await Promise.all(["700 40px Archivo", "900 40px Archivo", "400 40px 'Bebas Neue'", "italic 500 40px 'Cormorant Garamond'"].map((f) => document.fonts?.load(f).catch(() => {})));
  const imgs = await Promise.all(spec.sides.map((s) => loadImage(badgeSrc(managers, s.managerId))));
  const css = getComputedStyle(document.documentElement);
  const colour = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  const gold = colour("--gold", "#c9a660"), goldBright = colour("--gold-bright", "#ecd9a3"), text = colour("--text", "#eef1f4"), muted = colour("--text-muted", "#8b95a3");

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  const bg = ctx.createLinearGradient(0, 0, 0, SIZE);
  bg.addColorStop(0, "#11291d");
  bg.addColorStop(1, "#07100c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.strokeStyle = gold;
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, SIZE - 56, SIZE - 56);
  ctx.textAlign = "center";

  ctx.fillStyle = goldBright;
  ctx.font = "400 76px 'Bebas Neue', sans-serif";
  ctx.fillText("THE BUSINESS", SIZE / 2, 128);
  ctx.fillStyle = gold;
  fit(ctx, spec.kicker.toUpperCase(), SIZE - 160, 30, (px) => `900 ${px}px Archivo, sans-serif`);
  ctx.fillText(spec.kicker.toUpperCase(), SIZE / 2, 182);
  if (spec.title) {
    ctx.fillStyle = text;
    fit(ctx, spec.title, SIZE - 140, 52, (px) => `900 ${px}px Archivo, sans-serif`);
    ctx.fillText(spec.title, SIZE / 2, 262);
  }

  const two = spec.sides.length > 1;
  const colWidth = two ? 440 : 820;
  const badgeTop = spec.title ? 310 : 250;
  spec.sides.forEach((side, i) => {
    const x = two ? (i ? 790 : 290) : SIZE / 2;
    const m = manager(managers, side.managerId);
    // a titled card needs the room for its banter
    const badgeH = side.lines ? 150 : spec.title && side.score !== undefined ? 176 : 220;
    drawBadge(ctx, m, imgs[i], x, badgeTop, badgeH);
    let y = badgeTop + badgeH + 62;
    ctx.fillStyle = text;
    const team = managers.name(side.managerId);
    fit(ctx, team, colWidth, 44, (px) => `900 ${px}px Archivo, sans-serif`);
    ctx.fillText(team, x, y);
    ctx.fillStyle = muted;
    fit(ctx, m?.playerName ?? "", colWidth, 30, (px) => `700 ${px}px Archivo, sans-serif`);
    ctx.fillText(m?.playerName ?? "", x, (y += 42));
    if (side.score !== undefined) {
      const other = two ? spec.sides[1 - i].score : null;
      ctx.fillStyle = two && side.score < other ? muted : goldBright;
      ctx.font = `400 ${two || spec.title ? 200 : 230}px 'Bebas Neue', sans-serif`;
      ctx.fillText(String(side.score), x, (y += two || spec.title ? 195 : 220));
      if (side.unit) {
        ctx.fillStyle = muted;
        ctx.font = "700 32px Archivo, sans-serif";
        ctx.fillText(side.unit, x, (y += 46));
      }
    }
    for (const line of side.lines ?? []) {
      ctx.fillStyle = line.head ? gold : text;
      fit(ctx, line.text, colWidth, line.head ? 26 : 34, (px) => `${line.head ? 900 : 700} ${px}px Archivo, sans-serif`);
      ctx.fillText(line.text, x, (y += line.head ? 58 : 46));
    }
  });

  const quote = pickLine(banter[spec.banter.kind], spec.banter.seed, spec.banter);
  if (quote) {
    ctx.fillStyle = text;
    ctx.font = "italic 500 48px 'Cormorant Garamond', serif";
    const lines = wrap(ctx, quote, SIZE - 180);
    lines.forEach((line, i) => ctx.fillText(line, SIZE / 2, 955 - (lines.length - 1 - i) * 54));
  }
  ctx.fillStyle = muted;
  ctx.font = "700 24px Archivo, sans-serif";
  ctx.fillText(`SEASON ${season ?? ""}`.trim(), SIZE / 2, 1012);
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
