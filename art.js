// Drawings, and the picture loading shared by both pages.
const WRAPS = [
  ['#f2452d', '#ffd23f', 'dots'], ['#2f6fde', '#ffffff', 'stripes'], ['#ffd23f', '#f2452d', 'checks'],
  ['#1fa67a', '#ffe9a8', 'dots'], ['#7b3fc4', '#ffd23f', 'stripes'], ['#ff8a1f', '#ffffff', 'checks'], ['#14b1c4', '#3b1235', 'dots'],
];
const TILE = {
  dots: '<circle cx="6" cy="6" r="2.6"/><circle cx="16" cy="16" r="2.6"/>',
  stripes: '<path d="M-5 5L5-5M-5 25L25-5M15 25L25 15" stroke="#fff" stroke-width="4"/>',
  checks: '<path d="M0 0h10v10H0zM10 10h10v10H10z"/>',
};
export const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(TILE).map(([k, v]) =>
  `<pattern id="p-${k}" width="20" height="20" patternUnits="userSpaceOnUse"><g fill="#fff" opacity=".3">${v}</g></pattern>`).join('')}</defs></svg>`;

export function box(n) {
  const [c, r, p] = WRAPS[n % WRAPS.length];
  return `<svg class="box" viewBox="0 0 120 124" aria-hidden="true">
<ellipse cx="60" cy="118" rx="50" ry="5" fill="#3b1235" opacity=".18"/>
<g><rect x="16" y="52" width="88" height="66" rx="5" fill="${c}"/><rect x="16" y="52" width="88" height="66" rx="5" fill="url(#p-${p})"/>
<path d="M82 52h17a5 5 0 0 1 5 5v56a5 5 0 0 1-5 5H82z" fill="#3b1235" opacity=".14"/><path d="M16 52h88v7H16z" fill="#3b1235" opacity=".2"/>
<rect x="52" y="52" width="16" height="66" fill="${r}"/></g>
<g class="lid"><rect x="10" y="34" width="100" height="21" rx="5" fill="${c}"/><rect x="10" y="34" width="100" height="21" rx="5" fill="url(#p-${p})"/>
<path d="M12 35h96" stroke="#fff" stroke-width="3" opacity=".4" stroke-linecap="round"/><rect x="52" y="34" width="16" height="21" fill="${r}"/>
<path d="M60 33C44 34 24 28 28 14 32 2 54 12 60 33zM60 33c16 1 36-5 32-19C88 2 66 12 60 33z" fill="${r}"/>
<path d="M57 29C46 28 35 23 37 16c3-5 14 2 20 13zM63 29c11-1 22-6 20-13-3-5-14 2-20 13z" fill="#3b1235" opacity=".2"/>
<circle cx="60" cy="31" r="7" fill="${r}"/><circle cx="60" cy="31" r="7" fill="#3b1235" opacity=".1"/></g></svg>`;
}

export const ELEPHANT = `<svg class="elephant" viewBox="0 0 420 380" role="img" aria-label="A white elephant holding a wrapped gift in its trunk">
<ellipse cx="200" cy="362" rx="165" ry="14" fill="#3b1235" opacity=".16"/>
<path d="M88 250c0-70 50-110 112-110s112 40 112 110v98a12 12 0 0 1-12 12h-50a12 12 0 0 1-12-12v-34h-76v34a12 12 0 0 1-12 12h-50a12 12 0 0 1-12-12z" fill="#efe3ee"/>
<path d="M88 344h74v4a12 12 0 0 1-12 12h-50a12 12 0 0 1-12-12zM238 344h74v4a12 12 0 0 1-12 12h-50a12 12 0 0 1-12-12z" fill="#dcc8da"/>
<g class="ear l"><path d="M128 78C84 30 14 48 14 128c0 72 62 104 110 74z" fill="#fff"/><path d="M118 98C88 66 40 78 40 130c0 46 40 66 74 48z" fill="#ff8fb0"/></g>
<g class="ear r"><path d="M272 78c44-48 114-30 114 50 0 72-62 104-110 74z" fill="#fff"/><path d="M282 98c30-32 78-20 78 32 0 46-40 66-74 48z" fill="#ff8fb0"/></g>
<path d="M200 36c62 0 92 42 92 94s-38 92-92 92-92-40-92-92 30-94 92-94z" fill="#fff"/>
<path d="M292 130c0 52-38 92-92 92-30 0-55-12-71-32 60 20 130-4 148-104 10 13 15 28 15 44z" fill="#efe3ee"/>
<g class="trunk"><path d="M200 150c-6 60-4 112 42 122 46 9 72-14 76-44" fill="none" stroke="#dcc8da" stroke-width="50" stroke-linecap="round"/>
<path d="M200 146c-6 60-4 112 42 122 46 9 72-14 76-44" fill="none" stroke="#fff" stroke-width="44" stroke-linecap="round"/>
<path d="M184 196l30-3M188 226l28-10M206 256l18-20M240 276l4-26" stroke="#dcc8da" stroke-width="4" stroke-linecap="round"/>
<g transform="translate(268 112) scale(.86)">${box(0).replace(/<svg[^>]*>|<\/svg>|<ellipse[^>]*>/g, '')}</g></g>
<g class="eyes" fill="#3b1235"><circle cx="160" cy="122" r="8"/><circle cx="240" cy="122" r="8"/></g>
<circle cx="138" cy="150" r="13" fill="#ffb3c7"/><circle cx="262" cy="150" r="13" fill="#ffb3c7"/>
<path d="M172 34c8-18 20-22 28-8 6-14 20-14 26 2" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/></svg>`;

const loadImage = src => new Promise((ok, no) => {
  const i = new Image();
  const t = setTimeout(() => no(new Error('timeout')), 10000);
  i.referrerPolicy = 'no-referrer';
  i.onload = () => { clearTimeout(t); ok(i); };
  i.onerror = () => { clearTimeout(t); no(new Error('unreadable')); };
  i.src = src;
});

// Shrinks a picture to a JPEG data URL. Re-encoding also drops location and camera metadata.
export async function shrink(blob, max = 1200) {
  const url = URL.createObjectURL(blob);
  try {
    const i = await loadImage(url);
    const w = i.naturalWidth || 800, h = i.naturalHeight || 800, k = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k));
    c.height = Math.max(1, Math.round(h * k));
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(i, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  } finally { URL.revokeObjectURL(url); }
}

// Picks the largest linked picture; logos and tracking pixels are smaller.
export async function largestLinked(urls) {
  const got = (await Promise.allSettled(urls.map(loadImage))).filter(r => r.status === 'fulfilled').map(r => r.value)
    .filter(i => i.naturalWidth >= 120 && i.naturalHeight >= 120);
  if (!got.length) throw new Error('no picture');
  return got.reduce((a, b) => (b.naturalWidth * b.naturalHeight > a.naturalWidth * a.naturalHeight ? b : a)).src;
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export function confetti(host) {
  if (calm()) return;
  const colours = WRAPS.map(w => w[0]);
  for (let i = 0; i < 44; i++) {
    const s = document.createElement('i');
    s.className = 'bit';
    s.style.background = colours[i % colours.length];
    host.append(s);
    const a = Math.random() * 6.283, d = 120 + Math.random() * 260;
    s.animate([
      { transform: 'translate(0,0) rotate(0)', opacity: 1 },
      { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d - 90}px) rotate(${d * 2}deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${Math.cos(a) * d * 1.2}px,${Math.sin(a) * d + 260}px) rotate(${d * 4}deg)`, opacity: 0 },
    ], { duration: 1500 + Math.random() * 700, easing: 'cubic-bezier(.15,.7,.4,1)' }).onfinish = () => s.remove();
  }
}
