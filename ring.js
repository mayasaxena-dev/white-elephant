// Circle layout. Pure geometry, so it can be tested in Node.
const TAU = Math.PI * 2;

// Evenly spaced points by distance along an ellipse, clockwise from the top.
export function ellipse(n, rx, ry) {
  const steps = 720, at = i => [Math.sin(i / steps * TAU) * rx, -Math.cos(i / steps * TAU) * ry];
  const run = [0];
  for (let i = 1; i <= steps; i++) {
    const [a, b] = at(i - 1), [c, d] = at(i);
    run.push(run[i - 1] + Math.hypot(c - a, d - b));
  }
  return Array.from({ length: n }, (_, k) => at(run.findIndex(r => r >= run[steps] * k / n)));
}

const clash = (a, aw, ah, b, bw, bh, gap) =>
  Math.abs(a[0] - b[0]) < (aw + bw) / 2 + gap && Math.abs(a[1] - b[1]) < (ah + bh) / 2 + gap;
const crowded = (pts, w, h, gap) => pts.some((p, i) => pts.slice(i + 1).some(q => clash(p, w, h, q, w, h, gap)));

export const seatHeight = box => Math.round(box * 1.04 + 16);
export const cardHeight = pic => Math.round(pic * 0.8 + 10);

// Finds the best box and picture sizes that fit without overlapping. Opened pictures get more room than boxes.
// slots: places on the outer circle. seated: which of those have a person, and so an inner place.
export function layout(w, h, slots, seated) {
  let best = null, top = 0;
  for (let box = 120; box >= 28; box -= 4) {
    const seatW = Math.max(w < 600 ? 66 : 84, Math.min(130, box * 1.3)), seatH = seatHeight(box);
    const outer = ellipse(slots, (w - seatW) / 2, (h - seatH) / 2);
    if (crowded(outer, seatW, seatH, 2)) continue;
    search: for (let pic = 180; pic >= 32; pic -= 4) {
      const score = Math.min(pic, box * 1.35), picH = cardHeight(pic);
      if (score <= top) break;
      for (let k = 0.84; k >= 0.3; k -= 0.02) {
        const inner = seated.map(i => outer[i].map(v => v * k));
        if (inner.some(p => outer.some(q => clash(p, pic, picH, q, seatW, seatH, 3)))) continue;
        if (crowded(inner, pic, picH, 4)) break;
        best = { outer, box, seatW, seatH, pic, picH, k, inner };
        top = score;
        break search;
      }
    }
  }
  if (best) return best;
  // Too many people for the space: the smallest sizes, overlapping a little.
  const outer = ellipse(slots, (w - 66) / 2, (h - seatHeight(28)) / 2);
  return { outer, box: 28, seatW: 66, seatH: seatHeight(28), pic: 32, picH: cardHeight(32), k: 0.6, inner: seated.map(i => outer[i].map(v => v * 0.6)) };
}

// Spreads people evenly over the slots when there are more gifts than people.
export const seats = (people, slots) => Array.from({ length: people }, (_, i) => Math.floor(i * slots / people));
