// The "Stadium Pulse" meter: ten bars climbing on a curve, two lit for every
// point of a fixture difficulty rating. Colours and movement are in
// css/style.css (.fx-meter), driven by the rating class on whatever holds it.
export const BARS = 10;
const MOVING = 3; // only the top few lit bars keep bouncing, to stay light on phones

export function meterBars(rating, height) {
  const lit = rating * 2;
  return Array.from({ length: BARS }, (_, i) => {
    const h = height * (0.22 + 0.78 * Math.pow(i / (BARS - 1), 1.7));
    const state = i >= lit ? "" : i >= lit - MOVING ? "on live" : "on";
    return `<i class="${state}" style="--h:${h.toFixed(1)}px;--i:${i}"></i>`;
  }).join("");
}

export const meterHtml = (rating, height) => `<span class="fx-meter" aria-hidden="true">${meterBars(rating, height)}</span>`;
