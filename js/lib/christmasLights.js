// A string of Christmas bulbs on a sagging wire, drawn to fit the width of the
// strip under the menu. Each bulb has a socket, a glass highlight and a glow;
// the twinkling is CSS (css/themes.css, .st-bulb).
const COLOURS = [["#ff5a52", "#b3121b"], ["#ffd35a", "#c98a0a"], ["#5fe08a", "#13813f"], ["#6cb8ff", "#1c5fb8"], ["#ff8ad1", "#b32d83"]];
const GAP = 42;   // between bulbs
const SWAG = 4;   // bulbs per sag of wire
const SAG = 7;

export function lightsSvg(width) {
  const count = Math.max(4, Math.round(width / GAP / SWAG) * SWAG);
  const gap = width / count;
  const span = gap * SWAG;
  const wireY = (x) => { const t = (x % span) / span; return 1 + SAG * 4 * t * (1 - t); };
  let wire = "M0 1";
  for (let x = 0; x < width - 1; x += span) wire += `Q${(x + span / 2).toFixed(1)} ${1 + SAG * 2} ${(x + span).toFixed(1)} 1`;
  const defs = COLOURS.map(([a, b], i) => `<radialGradient id="xb${i}" cx="38%" cy="42%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".28" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient><radialGradient id="xg${i}"><stop offset="0" stop-color="${a}" stop-opacity=".62"/><stop offset="1" stop-color="${a}" stop-opacity="0"/></radialGradient>`).join("");
  const bulbs = Array.from({ length: count }, (_, i) => {
    const x = gap * (i + 0.5), y = wireY(x), c = i % COLOURS.length, tilt = ((i * 37) % 17) - 8;
    return `<g class="st-bulb" style="--i:${(i * 7) % 11}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt})"><circle class="st-glow" cx="0" cy="10" r="15" fill="url(#xg${c})"/><rect x="-2.1" y="-.6" width="4.2" height="5" rx="1" fill="#123222" stroke="#0a1f15" stroke-width=".5"/><path class="st-glass" d="M-2.3 4.2C-5.4 7-5 11.4 0 17.4 5 11.4 5.4 7 2.3 4.2Z" fill="url(#xb${c})"/></g>`;
  }).join("");
  return `<svg class="st-string" width="${width}" height="32" viewBox="0 0 ${width} 32" aria-hidden="true"><defs>${defs}</defs><path d="${wire}" fill="none" stroke="#06140d" stroke-width="1.6"/><path d="${wire}" fill="none" stroke="#2c5a41" stroke-width=".6"/>${bulbs}</svg>`;
}

export function startLights(strip) {
  const holder = document.createElement("div");
  holder.className = "st-lights";
  strip.append(holder);
  let drawn = 0;
  const draw = () => { const width = Math.round(strip.offsetWidth); if (width && width !== drawn) { drawn = width; holder.innerHTML = lightsSvg(width); } };
  draw();
  new ResizeObserver(draw).observe(strip);
}
