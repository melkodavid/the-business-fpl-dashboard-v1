// The "Stadium Pulse" meters for a fixture difficulty rating. The fixtures table
// and legend have little room, so they get five bars, one lit per point. The big
// next-match card gets ten on the meme's curve, two per point. Heights are whole
// pixels so bars don't blur into uneven sizes. Colours and movement are in
// css/style.css (.fx-meter), driven by the rating class on whatever holds it.
const SMALL = [7, 10, 13, 16, 20];
const BIG_BARS = 10;

const bar = (h, i, lit) => `<i class="${lit ? "on" : ""}" style="--h:${h}px;--i:${i}"></i>`;

export const smallBars = (rating) => SMALL.map((h, i) => bar(h, i, i < rating)).join("");

export function bigBars(rating, height) {
  return Array.from({ length: BIG_BARS }, (_, i) => bar(Math.round(height * (0.22 + 0.78 * Math.pow(i / (BIG_BARS - 1), 1.7))), i, i < rating * 2)).join("");
}

export const meterHtml = (rating) => `<span class="fx-meter" aria-hidden="true">${smallBars(rating)}</span>`;
