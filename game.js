// Game rules. Pure functions over a plain state object, so they can be tested in Node.
export const MAX_STEALS = 3;

export const isLocked = g => g.steals >= MAX_STEALS;

export function shuffle(list, rand = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// players: [{id, name}]  gifts: [{id, img, title, from}]
export function startGame(players, gifts, { shuffleOrder = true, finalSwap = true } = {}, rand) {
  const order = (shuffleOrder ? shuffle(players, rand) : players).map(p => p.id);
  return {
    phase: 'play', // play -> swap -> done
    order,
    queue: [...order],
    finalSwap,
    noTake: null, // gift that was just stolen from the active player
    gifts: shuffle(gifts, rand).map((g, i) => ({ id: g.id, num: i + 1, open: false, owner: null, steals: 0 })),
    history: [],
  };
}

export function activePlayer(s) {
  if (s.phase === 'play') return s.queue[0] ?? null;
  if (s.phase === 'swap') return s.order[0];
  return null;
}

const held = (s, playerId) => s.gifts.find(g => g.owner === playerId);

// Why the active player cannot take this gift: a reason code, or null when the move is allowed.
export function blocked(s, giftId) {
  const g = s.gifts.find(x => x.id === giftId);
  const who = activePlayer(s);
  if (!g || !who) return 'over';
  if (!g.open) return s.phase === 'swap' ? 'swap-only' : null;
  if (g.owner === who) return 'own';
  if (isLocked(g)) return 'locked';
  if (s.noTake === g.id) return 'just-stolen';
  return null;
}

function remember(s) {
  const { history, ...rest } = s;
  return { ...structuredClone(rest), history: [...history, structuredClone(rest)] };
}

function settle(s) {
  if (s.phase !== 'play' || s.queue.length) return s;
  const first = held(s, s.order[0]);
  const canSwap = s.finalSwap && first && !isLocked(first) &&
    s.gifts.some(g => g.open && g.owner !== s.order[0] && !isLocked(g));
  s.phase = canSwap ? 'swap' : 'done';
  s.noTake = null;
  return s;
}

// The active player takes a gift: opens it if wrapped, steals it if open.
export function take(state, giftId) {
  if (blocked(state, giftId)) return state;
  const s = remember(state);
  const who = activePlayer(s);
  const g = s.gifts.find(x => x.id === giftId);
  if (!g.open) {
    g.open = true;
    g.owner = who;
    s.queue.shift();
    s.noTake = null;
    return settle(s);
  }
  const victim = g.owner;
  g.steals++;
  if (s.phase === 'swap') {
    held(s, who).owner = victim;
    g.owner = who;
    s.phase = 'done';
    return s;
  }
  g.owner = who;
  s.queue[0] = victim;
  s.noTake = g.id;
  return s;
}

// During play the active player moves to the end of the line. In the final swap, skipping keeps the gift.
export function skip(state) {
  if (state.phase === 'swap') return { ...remember(state), phase: 'done' };
  if (state.phase !== 'play' || state.queue.length < 2) return state;
  const s = remember(state);
  s.queue.push(s.queue.shift());
  s.noTake = null;
  return s;
}

export function undo(s) {
  if (!s.history.length) return s;
  return { ...structuredClone(s.history.at(-1)), history: s.history.slice(0, -1) };
}
