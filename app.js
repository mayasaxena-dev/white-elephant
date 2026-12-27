import { startGame, take, skip, undo, blocked, activePlayer, isLocked, MAX_STEALS } from './game.js';
import { readEmail, unseal, toBinary, SEAL } from './mail.js';
import { layout, seats } from './ring.js';
import { DEFS, box, shrink, largestLinked, confetti, calm } from './art.js';

const $ = id => document.getElementById(id);
const el = (tag, cls = '', text) => { const e = document.createElement(tag); e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (text, cls, onclick) => Object.assign(el('button', cls, text), { onclick, type: 'button' });
const uid = () => crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now();
const wait = ms => new Promise(r => setTimeout(r, calm() ? 0 : ms));
const COLOURS = ['#c93a22', '#2f6fde', '#177d5c', '#7b3fc4', '#b8520a', '#0d7c8a', '#b02a6b', '#5a4a1c'];

// ---- Saved state: IndexedDB, because a set of pictures can exceed the localStorage limit. ----
let state = { people: [], gifts: [], shuffle: true, swap: true, game: null };
const db = new Promise((ok, no) => {
  const r = indexedDB.open('white-elephant', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function load() {
  const d = await db;
  return new Promise((ok, no) => {
    const r = d.transaction('kv').objectStore('kv').get('state');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
let warned = false;
async function save() {
  const failed = () => { if (!warned) { warned = true; toast('This browser can’t save the game. Keep this tab open until the end.'); } };
  try {
    const t = (await db).transaction('kv', 'readwrite');
    t.onerror = t.onabort = failed;
    t.objectStore('kv').put(state, 'state');
  } catch { failed(); }
}

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 4000);
}

// ---- People ----
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const findPerson = name => state.people.find(p => same(p.name, name));
function addPerson(name, auto = false) {
  name = name.trim().slice(0, 60);
  if (name && !findPerson(name)) state.people.push({ id: uid(), name, auto });
}
// "Maya Lee" in an email matches a player already listed as "Maya".
function matchName(name) {
  const first = name.trim().split(/\s+/)[0] || '';
  return (findPerson(name) || findPerson(first))?.name ?? name.trim().slice(0, 60);
}
function dropAuto(name) {
  const p = findPerson(name);
  if (p?.auto && !state.gifts.some(g => same(g.from, name))) state.people = state.people.filter(x => x !== p);
}
const dot = p => {
  const d = el('span', 'dot', [...p.name][0].toUpperCase());
  d.style.background = COLOURS[state.people.indexOf(p) % COLOURS.length];
  d.setAttribute('aria-hidden', 'true');
  return d;
};

// ---- Taking gifts in. No picture, file name, subject or description is shown here. ----
async function readFile(file) {
  if (file.type.startsWith('image/') || /\.(jpe?g|png|gif|webp|heic|heif|avif|bmp)$/i.test(file.name)) return [{ from: '', title: '', blob: file }];
  const raw = toBinary(new Uint8Array(await file.arrayBuffer()));
  if (raw.trimStart().startsWith(SEAL)) return [unseal(raw) || { from: '', missing: true }];
  return readEmail(raw);
}
async function takeIn(files) {
  if (!files.length) return;
  const problems = [];
  let added = 0;
  $('busy').textContent = 'Wrapping…';
  for (const file of files) {
    let found;
    try { found = await readFile(file); } catch { found = [{ from: '', missing: true }]; }
    for (const g of found) {
      const label = g.from ? `the gift from ${g.from}` : 'one of the files';
      try {
        if (g.missing) throw new Error('missing');
        const img = g.img || (g.urls ? await largestLinked(g.urls) : await shrink(g.blob || new Blob([g.bytes], { type: g.type })));
        const from = g.from ? matchName(g.from) : '';
        state.gifts.push({ id: uid(), from, title: g.title || '', img });
        if (from) addPerson(from, true);
        added++;
      } catch {
        problems.push(`No readable picture in ${label}. Ask for it again through the wrapping page.`);
      }
    }
  }
  save();
  renderSetup();
  $('busy').textContent = [added ? `${added} ${added === 1 ? 'gift' : 'gifts'} wrapped.` : '', ...problems].filter(Boolean).join('\n');
}

function renderSetup() {
  $('gifts').replaceChildren(...state.gifts.map((g, i) => {
    const li = el('li');
    li.innerHTML = box(i);
    const from = Object.assign(el('input'), { value: g.from, placeholder: 'Who is it from?', maxLength: 60 });
    from.setAttribute('aria-label', 'Who this gift is from');
    from.onchange = () => {
      const old = g.from;
      g.from = matchName(from.value);
      if (g.from) addPerson(g.from, true);
      if (old) dropAuto(old);
      save();
      renderSetup();
    };
    li.append(from, button('Remove', '', () => {
      state.gifts.splice(i, 1);
      if (g.from) dropAuto(g.from);
      $('busy').textContent = '';
      save();
      renderSetup();
    }));
    return li;
  }));
  $('people').replaceChildren(...state.people.map(p => {
    const li = el('li');
    const has = state.gifts.some(g => same(g.from, p.name));
    li.append(dot(p), el('b', '', p.name), el('span', '', has ? 'Gift in' : 'No gift yet'), button('Remove', '', () => {
      state.people = state.people.filter(x => x !== p);
      save();
      renderSetup();
    }));
    return li;
  }));
  $('shuffle').checked = state.shuffle;
  $('swap').checked = state.swap;
  const n = state.people.length, m = state.gifts.length;
  const unnamed = state.gifts.filter(g => !g.from).length;
  $('start').disabled = n < 2 || m < n || unnamed > 0;
  $('ready').textContent = !n && !m ? '' : n < 2 ? 'Add at least two players.' :
    m < n ? `${n} players and ${m} ${m === 1 ? 'gift' : 'gifts'}. ${n - m} more needed.` :
    unnamed ? `Add who ${unnamed === 1 ? 'one gift is' : `${unnamed} gifts are`} from.` :
    m > n ? `${n} players and ${m} gifts. ${m - n} will be left over.` : `${n} players and ${m} gifts. Ready to play.`;
}

// ---- Game ----
const person = id => state.people.find(p => p.id === id);
const gift = id => ({ ...state.gifts.find(g => g.id === id), ...state.game.gifts.find(g => g.id === id) });
const WHY = {
  locked: 'That gift is locked. It has been stolen three times.',
  'just-stolen': 'That gift was just stolen from this player, so it can’t be taken straight back.',
  'own-wrapped': 'That’s this player’s own gift. Open someone else’s, or steal one.',
  own: 'That gift already belongs to this player.',
  'swap-only': 'The last swap is for opened gifts only.',
  over: 'The game is over.',
};
const LOCK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 9V6a4 4 0 0 1 8 0v3" fill="none" stroke="#d42f19" stroke-width="2.5"/><rect x="3" y="8.5" width="14" height="10" rx="3" fill="#d42f19"/></svg>';

function pips(g) {
  const d = el('span', 'pips');
  if (isLocked(g)) { d.innerHTML = LOCK; d.title = 'Locked'; return d; }
  for (let i = 0; i < MAX_STEALS; i++) d.append(el('i', i < g.steals ? 'f' : ''));
  d.title = `Stolen ${g.steals} of ${MAX_STEALS} times`;
  return d;
}
function giftNode(id) {
  const g = gift(id);
  const b = el('button', 'gift ' + (g.open ? 'shown' : 'shut') + (g.open && isLocked(g) ? ' locked' : ''));
  // Gifts the active player can't take are greyed out, but can still be looked at.
  if (activePlayer(state.game) && blocked(state.game, id)) b.classList.add('off');
  b.type = 'button';
  b.dataset.gift = id;
  if (g.open) {
    const i = Object.assign(new Image(), { src: g.img, alt: g.title || `Gift ${g.num}`, draggable: false });
    b.append(i, pips(g));
  } else {
    b.innerHTML = box(g.num - 1);
    if (!giver(g)) b.append(el('span', 'num', g.num));
    b.setAttribute('aria-label', `Wrapped gift ${g.num}${g.from ? ` from ${g.from}` : ''}`);
  }
  b.onpointerdown = e => grab(e, b, g);
  b.onclick = () => { if (!b.dataset.dragged) look(id); };
  return b;
}

// First name only on the circle, unless two players share it.
function shortName(p) {
  const first = p.name.split(/\s+/)[0];
  return state.people.some(o => o !== p && same(o.name.split(/\s+/)[0], first)) ? p.name : first;
}
// The player who brought a gift, if they are playing.
const giver = g => findPerson(g.from);
function opened(who, g) {
  return same(g.from, who.name) ? `${who.name} opened their own gift` : `${who.name} opened ${g.from ? g.from + '’s' : 'a'} gift`;
}
function news() {
  const e = state.game.last;
  if (!e) return '';
  const who = person(e.who), g = gift(e.gift);
  if (e.type === 'open') return opened(who, g) + '.';
  const locked = isLocked(g) ? ' It’s now locked.' : '';
  return e.type === 'swap' ? `${who.name} swapped gifts with ${person(e.from).name}.` : `${who.name} stole a gift from ${person(e.from).name}.${locked}`;
}

function renderGame({ moved, from } = {}) {
  const s = state.game, who = person(activePlayer(s));
  const before = from || moved && document.querySelector(`[data-gift="${moved}"]`)?.getBoundingClientRect();
  $('who').replaceChildren();
  const words = el('div');
  if (who) {
    $('who').append(dot(who));
    const shelf = s.gifts.some(g => !g.open), steal = s.gifts.some(g => g.open && !blocked(s, g.id));
    words.append(el('strong', '', s.phase === 'swap' ? `${who.name}’s last swap` : `${who.name}’s turn`),
      s.phase === 'swap' ? 'Drag a gift here to swap, or keep the current one.' :
      !steal ? 'Drag a box to the middle to open it.' : shelf ? 'Drag a box to the middle, or steal an opened gift.' : 'Drag an opened gift to the yellow spot to steal it.');
  } else words.append(el('strong', '', 'All done!'), 'Everyone keeps the gift they’re holding.');
  $('who').append(words);
  $('news').textContent = news();
  $('undo').disabled = !s.history.length;
  $('skip').hidden = s.phase === 'done';
  $('skip').textContent = s.phase === 'swap' ? 'Keep gift' : 'Skip turn';
  $('skip').disabled = s.phase === 'play' && s.queue.length < 2;
  $('end').textContent = s.phase === 'done' ? 'Back to setup' : 'End game';

  // Outer circle: everyone's seat, each with the wrapped gift that person brought. Inner circle: opened gifts, each in front of its holder.
  // Second gifts, and gifts from people not playing, get places of their own.
  const own = new Map(), extra = [];
  for (const g of s.gifts) {
    const p = giver(gift(g.id));
    if (p && s.order.includes(p.id) && !own.has(p.id)) own.set(p.id, g);
    else extra.push(g);
  }
  const slots = s.order.length + extra.length, places = seats(s.order.length, slots);
  const hub = el('div');
  hub.id = 'hub';
  const outer = Array.from({ length: slots }, (_, i) => {
    const p = person(s.order[places.indexOf(i)]), g = p ? own.get(p.id) : extra.shift();
    const c = el('div', 'seat' + (p && p === who ? ' on' : ''));
    if (g && !g.open) c.append(giftNode(g.id));
    if (p) {
      c.dataset.person = p.id;
      const tag = el('div', 'tag');
      tag.title = p.name;
      tag.append(el('span', '', shortName(p)));
      c.append(tag);
      if (s.phase === 'play' && s.queue[1] === p.id) c.append(el('span', 'next', 'Next'));
    }
    return c;
  });
  const inner = s.order.map(id => {
    const g = s.gifts.find(x => x.owner === id), c = el('div', 'inner');
    c.dataset.person = id;
    if (g) c.append(giftNode(g.id));
    else if (id === who?.id) { c.classList.add('open'); c.textContent = 'Drop here'; }
    return c;
  });
  $('board').replaceChildren(hub, ...outer, ...inner);
  arrange();

  const now = moved && document.querySelector(`[data-gift="${moved}"]`);
  if (now) now.classList.add('new');
  if (now && before && !calm()) {
    const a = now.getBoundingClientRect();
    now.style.zIndex = 4;
    now.animate([
      { transform: `translate(${before.x - a.x}px,${before.y - a.y}px)` },
      { transform: `translate(${(before.x - a.x) / 2}px,${(before.y - a.y) / 2 - 60}px) rotate(8deg) scale(1.1)` },
      { transform: 'none' },
    ], { duration: 700, easing: 'ease-in-out' }).onfinish = () => { now.style.zIndex = ''; };
  }
}

// Sizes and places the circle to fit the window. Narrow screens get an oval.
function arrange() {
  if (!state.game || $('game').hidden) return;
  const b = $('board'), W = b.clientWidth, room = innerHeight - $('turn').offsetHeight - 28;
  const w = W < 600 ? W : Math.min(W, Math.max(room, 560));
  const h = W < 600 ? Math.min(Math.max(room, W), W * 1.8) : w;
  const outer = [...b.querySelectorAll('.seat')], inner = [...b.querySelectorAll('.inner')];
  const L = layout(w, h, outer.length, seats(inner.length, outer.length));
  b.style.height = h + 'px';
  const put = (n, [x, y], nw, nh) => Object.assign(n.style, {
    left: W / 2 + x - nw / 2 + 'px', top: h / 2 + y - nh / 2 + 'px', width: nw + 'px', height: nh + 'px',
  });
  b.style.setProperty('--box', L.box + 'px');
  outer.forEach((n, i) => put(n, L.outer[i], L.seatW, L.seatH));
  inner.forEach((n, i) => put(n, L.inner[i], L.pic, L.picH));
  const reach = Math.max(L.pic, L.picH) + 20;
  put($('hub'), [0, 0], (w - L.seatW) * L.k + reach, (h - L.seatH) * L.k + reach);
}
addEventListener('resize', arrange);

function move(id) {
  const why = blocked(state.game, id);
  if (why) return void toast(WHY[why]);
  const was = gift(id);
  state.game = take(state.game, id);
  save();
  if (!was.open) return void reveal(id);
  renderGame({ moved: id });
  if (state.game.phase === 'done') confetti($('who'));
}

let flying = null; // gift that travels from the reveal to the inner circle
async function reveal(id) {
  const g = gift(id), stage = $('stage');
  $('what').textContent = $('note').textContent = '';
  $('acts').replaceChildren();
  stage.innerHTML = box(g.num - 1);
  stage.className = 'opening';
  if (!$('look').open) $('look').showModal();
  const shown = stage.firstChild;
  await wait(1450);
  if (stage.firstChild !== shown || !$('look').open) return;
  stage.className = '';
  const i = Object.assign(new Image(), { src: g.img, alt: g.title || `Gift ${g.num}`, className: 'arrive' });
  stage.replaceChildren(i);
  confetti(stage);
  $('what').textContent = g.title;
  $('note').textContent = opened(person(g.owner), g) + '.';
  const next = button('Continue', 'big', () => $('look').close());
  flying = id;
  $('acts').replaceChildren(next);
  next.focus();
}

function look(id) {
  const s = state.game, g = gift(id), who = person(activePlayer(s)), why = blocked(s, id);
  $('stage').className = '';
  if (g.open) $('stage').replaceChildren(Object.assign(new Image(), { src: g.img, alt: g.title || `Gift ${g.num}` }));
  else $('stage').innerHTML = box(g.num - 1);
  $('what').textContent = g.open ? g.title || `Gift ${g.num}` : `Gift ${g.num}`;
  $('note').textContent = g.open ? `${g.from ? `From ${g.from}, now with` : 'Now with'} ${person(g.owner).name}. ${isLocked(g) ? 'Locked after three steals.' : `Stolen ${g.steals} of ${MAX_STEALS} times.`}` : why ? WHY[why] : g.from ? `From ${g.from}` : '';
  $('acts').replaceChildren();
  if (!why) $('acts').append(button(!g.open ? `Open for ${who.name}` : s.phase === 'swap' ? `Swap to ${who.name}` : `Steal for ${who.name}`, 'big', () => {
    if (g.open) $('look').close();
    move(id);
  }));
  $('acts').append(button('Close', 'quiet', () => $('look').close()));
  $('look').showModal();
}
$('look').onclose = () => {
  $('stage').replaceChildren();
  if (!state.game) return;
  const from = flying && { x: innerWidth / 2 - 60, y: innerHeight / 2 - 60 };
  renderGame({ moved: flying, from });
  flying = null;
  if (state.game.phase === 'done') confetti($('who'));
};
$('look').onclick = e => { if (e.target === $('look') && $('acts').children.length) $('look').close(); };

// ---- Dragging: pointer events, so it works with a mouse, a finger or a pen. ----
function grab(e, node, g) {
  if (e.button || !e.isPrimary) return;
  delete node.dataset.dragged;
  if (g.open && isLocked(g)) return;
  const r = node.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
  let ghost = null, spot = null;
  const over = ev => {
    const t = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-person], #turn, #hub');
    // The middle of the circle takes wrapped gifts only; opened gifts already sit there.
    if (!t || t.contains(node) || (t.id === 'hub' && g.open)) return null;
    return t.id && !activePlayer(state.game) ? null : t;
  };
  const onMove = ev => {
    if (!ev.isPrimary) return;
    const dx = ev.clientX - x0, dy = ev.clientY - y0;
    if (!ghost) {
      if (Math.hypot(dx, dy) < 7) return;
      ghost = node.cloneNode(true);
      ghost.classList.add('ghost');
      ghost.removeAttribute('data-gift');
      Object.assign(ghost.style, { left: r.x + 'px', top: r.y + 'px', width: r.width + 'px' });
      document.body.append(ghost);
      node.classList.add('dragging');
      node.dataset.dragged = 1;
    }
    ghost.style.transform = `translate(${dx}px,${dy}px)`;
    spot?.classList.remove('target');
    spot = over(ev);
    spot?.classList.add('target');
  };
  const finish = ev => {
    if (!ev.isPrimary) return;
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerup', finish);
    removeEventListener('pointercancel', finish);
    if (!ghost) return;
    spot?.classList.remove('target');
    setTimeout(() => delete node.dataset.dragged, 50);
    const who = activePlayer(state.game);
    const hit = ev.type === 'pointerup' && spot && (spot.id ? who : spot.dataset.person);
    if (hit && hit === who && !blocked(state.game, g.id)) {
      ghost.remove();
      node.classList.remove('dragging');
      return move(g.id);
    }
    if (hit && hit !== g.owner) toast(hit !== who ? (who ? `It’s ${person(who).name}’s turn.` : WHY.over) : WHY[blocked(state.game, g.id)]);
    const back = () => { ghost.remove(); node.classList.remove('dragging'); };
    if (calm()) return back();
    ghost.animate([{ transform: ghost.style.transform }, { transform: 'none' }], { duration: 260, easing: 'ease-out' }).onfinish = back;
  };
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', finish);
  addEventListener('pointercancel', finish);
}

// ---- Samples ----
const SAMPLES = [
  ['Ana', 'Rubber duck lamp', '#bfe6ff', '<path d="M200 380h200l30 80H170z" fill="#7b3fc4"/><circle cx="350" cy="190" r="75" fill="#ffd23f"/><path d="M140 270c60 30 90 0 150-20h120c40 90-30 140-120 140s-150-50-150-120z" fill="#ffd23f"/><path d="M415 185l75 15-75 25z" fill="#f2452d"/><circle cx="370" cy="170" r="11"/>'],
  ['Ben', 'Cactus in a teacup', '#ffe3b0', '<path d="M260 380V170a40 40 0 0 1 80 0v210zM340 300h50v-70M260 270h-50v-50" fill="#1fa67a" stroke="#1fa67a" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/><path d="M160 350h280c0 90-50 140-140 140s-140-50-140-140z" fill="#fff"/><path d="M430 380c70-10 70 70-15 65" fill="none" stroke="#fff" stroke-width="22"/>'],
  ['Cleo', 'One very long sock', '#d8c9ff', '<path d="M250 90h110v270c0 40-130 130-190 130s-70-70-10-100 90-50 90-90z" fill="#f2452d"/><path d="M250 90h110v50H250zM250 190h110v35H250zM250 270h110v35H250z" fill="#fff"/>'],
  ['Dev', 'Mug with a moustache', '#c9f2df', '<path d="M170 170h230v250a40 40 0 0 1-40 40H210a40 40 0 0 1-40-40z" fill="#2f6fde"/><path d="M400 230c110-10 110 150 0 140" fill="none" stroke="#2f6fde" stroke-width="32"/><path d="M285 310c30-40 80-20 85 15-40 15-65 15-85-5-20 20-45 20-85 5 5-35 55-55 85-15z" fill="#3b1235"/>'],
  ['Edie', 'Disco pineapple', '#ffc9d8', '<path d="M300 220C240 190 230 130 215 90c40 10 60 40 70 65 0-40 5-70 20-95 15 25 20 55 20 95 10-25 30-55 70-65-15 40-30 100-95 130z" fill="#1fa67a"/><ellipse cx="300" cy="350" rx="105" ry="140" fill="#ffb01f"/><path d="M205 290l170 160M225 240l175 160M395 290L225 450M375 240L200 400" stroke="#fff" stroke-width="9"/>'],
];
async function addSamples() {
  const files = SAMPLES.map(([, , bg, art]) => new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="560" viewBox="0 0 600 560"><rect width="600" height="560" fill="${bg}"/>${art}</svg>`], { type: 'image/svg+xml' }));
  for (const [i, f] of files.entries()) {
    state.gifts.push({ id: uid(), from: SAMPLES[i][0], title: SAMPLES[i][1], img: await shrink(f) });
    addPerson(SAMPLES[i][0], true);
  }
  save();
  renderSetup();
}

// ---- Wiring ----
function show() {
  $('setup').hidden = !!state.game;
  $('game').hidden = !state.game;
  state.game ? renderGame() : renderSetup();
  scrollTo(0, 0);
}
$('add').onsubmit = e => {
  e.preventDefault();
  $('name').value.split(/[,\n;]+/).forEach(n => addPerson(n));
  $('name').value = '';
  save();
  renderSetup();
};
$('files').onchange = async e => { await takeIn([...e.target.files]); e.target.value = ''; };
addEventListener('dragover', e => { e.preventDefault(); if (!state.game) document.body.classList.add('over'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('over'); });
addEventListener('drop', e => {
  e.preventDefault();
  document.body.classList.remove('over');
  if (!state.game) takeIn([...e.dataTransfer.files]);
});
addEventListener('paste', e => { if (!state.game && e.clipboardData.files.length) takeIn([...e.clipboardData.files]); });
$('shuffle').onchange = e => { state.shuffle = e.target.checked; save(); };
$('swap').onchange = e => { state.swap = e.target.checked; save(); };
$('sample').onclick = addSamples;
$('start').onclick = () => { state.game = startGame(state.people, state.gifts.map(g => ({ id: g.id, giver: giver(g)?.id ?? null })), { shuffleOrder: state.shuffle, finalSwap: state.swap }); save(); show(); };
$('undo').onclick = () => { state.game = undo(state.game); save(); renderGame(); };
$('skip').onclick = () => { state.game = skip(state.game); save(); renderGame(); if (state.game.phase === 'done') confetti($('who')); };
$('end').onclick = () => {
  if (state.game.phase !== 'done' && !confirm('End this game and go back to setup? The players and gifts are kept, and the gifts are wrapped again.')) return;
  state.game = null;
  save();
  show();
};
$('clear').onclick = () => {
  if (!confirm('Remove all players and gifts from this browser?')) return;
  state = { people: [], gifts: [], shuffle: true, swap: true, game: null };
  $('busy').textContent = '';
  save();
  renderSetup();
};
$('copy').onclick = async () => {
  const url = new URL('wrap.html', location.href).href;
  try { await navigator.clipboard.writeText(url); toast('Link copied.'); } catch { prompt('Copy this link:', url); }
};

document.body.insertAdjacentHTML('afterbegin', DEFS);
try { state = (await load()) || state; } catch { /* Private browsing can block storage; the game still runs. */ }
show();
