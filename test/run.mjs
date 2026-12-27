import test from 'node:test';
import assert from 'node:assert/strict';
import { startGame, take, skip, undo, blocked, activePlayer, isLocked } from '../game.js';
import { readEmail, seal, unseal, personName } from '../mail.js';

import { layout, seats } from '../ring.js';

import { readFileSync } from 'node:fs';
import { stamped, PAGES } from '../stamp.mjs';

const P = 'abcde'.split('').map(id => ({ id, name: id }));
const G = [1, 2, 3, 4, 5].map(id => ({ id: 'g' + id }));
const fresh = o => startGame(P, G, { shuffleOrder: false, ...o });

test('opening passes the turn on', () => {
  let s = fresh();
  s = take(s, 'g1');
  assert.equal(activePlayer(s), 'b');
  assert.equal(s.gifts.find(g => g.id === 'g1').owner, 'a');
});
test('a steal sends the turn to the victim, who cannot take it straight back', () => {
  let s = take(take(fresh(), 'g1'), 'g1');
  assert.equal(activePlayer(s), 'a');
  assert.equal(blocked(s, 'g1'), 'just-stolen');
  assert.equal(take(s, 'g1'), s);
});
test('a gift locks on the third steal', () => {
  let s = take(fresh(), 'g1');
  for (const [open, who] of [['g2', 'c'], ['g3', 'd'], ['g4', 'e']]) {
    s = take(s, 'g1');
    s = take(s, open);
    assert.equal(activePlayer(s), who);
  }
  assert.ok(isLocked(s.gifts.find(g => g.id === 'g1')));
  assert.equal(blocked(s, 'g1'), 'locked');
});
test('final swap exchanges two gifts and ends the game', () => {
  let s = fresh();
  for (const g of G) s = take(s, g.id);
  assert.equal(s.phase, 'swap');
  s = take(s, 'g4');
  assert.equal(s.phase, 'done');
  assert.equal(s.gifts.find(g => g.id === 'g4').owner, 'a');
  assert.equal(s.gifts.find(g => g.id === 'g1').owner, 'd');
});
test('final swap can be off, and can be declined', () => {
  let s = fresh({ finalSwap: false }), t = fresh();
  for (const g of G) { s = take(s, g.id); t = take(t, g.id); }
  assert.equal(s.phase, 'done');
  assert.equal(skip(t).phase, 'done');
});
test('skip and undo', () => {
  const s = fresh();
  assert.deepEqual(skip(s).queue, ['b', 'c', 'd', 'e', 'a']);
  assert.deepEqual(undo(take(s, 'g1')), s);
});
test('events name the people involved, and undo restores them', () => {
  const opened = take(startGame(P, P.map(p => ({ id: 'g' + p.id, giver: p.id })), { shuffleOrder: false }), 'gb');
  assert.deepEqual(opened.gifts.map(g => g.id), ['ga', 'gb', 'gc', 'gd', 'ge']);
  assert.deepEqual(opened.last, { type: 'open', who: 'a', gift: 'gb' });
  const stolen = take(opened, 'gb');
  assert.deepEqual(stolen.last, { type: 'steal', who: 'b', gift: 'gb', from: 'a' });
  assert.deepEqual(undo(stolen).last, opened.last);
});
test('own gift can be opened only when it is the last one wrapped', () => {
  let s = startGame(P.slice(0, 2), [{ id: 'ga', giver: 'a' }, { id: 'gb', giver: 'b' }], { shuffleOrder: false });
  assert.equal(blocked(s, 'ga'), 'own-wrapped');
  s = take(take(s, 'gb'), 'gb');
  assert.equal(blocked(s, 'ga'), null);
});
test('random full games always end with one gift each', () => {
  for (let n = 0; n < 300; n++) {
    let s = startGame(P, [...P.map(p => ({ id: 'g' + p.id, giver: p.id })), { id: 'g6' }]), moves = 0;
    while (s.phase !== 'done') {
      const ok = s.gifts.filter(g => !blocked(s, g.id));
      assert.ok(ok.length && moves++ < 100);
      s = take(s, ok[Math.floor(Math.random() * ok.length)].id);
    }
    for (const p of P) assert.equal(s.gifts.filter(g => g.owner === p.id).length, 1);
  }
});

const b64 = n => Buffer.alloc(n, 7).toString('base64').replace(/.{76}/g, '$&\r\n');
const mail = (from, parts, b = 'XX') => [`From: ${from}`, 'Subject: spoiler', `Content-Type: multipart/mixed;\r\n boundary="${b}"`, '',
  ...parts.flatMap(p => ['--' + b, p]), `--${b}--`, ''].join('\r\n');
const pic = (n, type = 'image/jpeg') => `Content-Type: ${type}; name="a.jpg"\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(n)}`;
const text = t => `Content-Type: text/plain; charset=utf-8\r\n\r\n${t}`;

test('takes the largest attached picture and the sender name', () => {
  const [g, ...rest] = readEmail(mail('=?UTF-8?B?Wm/DqyBMaQ==?= <z@x.com>', [text('hi'), pic(900, 'image/png'), pic(30000)]));
  assert.equal(rest.length, 0);
  assert.equal(g.from, 'Zoë Li');
  assert.equal(g.bytes.length, 30000);
});
test('an inline forward uses the original sender', () => {
  const body = 'fyi\r\n\r\n---------- Forwarded message ---------\r\nFrom: Priya Rao <p@x.com>\r\nDate: Mon\r\n';
  assert.equal(readEmail(mail('Host <h@x.com>', [text(body), pic(30000)]))[0].from, 'Priya Rao');
});
test('emails forwarded as attachments become one gift each', () => {
  const inner = (n, b) => 'Content-Type: message/rfc822\r\n\r\n' + mail(n + ' <q@x.com>', [text('x'), pic(25000)], b);
  const out = readEmail(mail('Host <h@x.com>', [text(''), inner('Ann', 'A1'), inner('Bo', 'B1')]));
  assert.deepEqual(out.map(g => g.from), ['Ann', 'Bo']);
});
test('linked pictures and empty emails', () => {
  const h = 'Content-Type: text/html\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n<img width=3D"9" src=3D"https://x.com/a.jpg?b=3D1&amp;c=3D2">';
  assert.deepEqual(readEmail(mail('A <a@x.com>', [h]))[0].urls, ['https://x.com/a.jpg?b=1&c=2']);
  assert.ok(readEmail(mail('A <a@x.com>', [text('no picture')]))[0].missing);
});
test('sealed gifts round-trip, alone and attached', () => {
  const g = { from: 'Zoë', title: 'Lamp 🪔', img: 'data:image/jpeg;base64,AAAA' };
  const s = seal(g);
  assert.ok(!s.includes('Lamp'));
  assert.deepEqual(unseal(s), g);
  const att = 'Content-Type: text/plain; name="gift.txt"\r\nContent-Transfer-Encoding: base64\r\n\r\n' + Buffer.from(s).toString('base64');
  assert.deepEqual(readEmail(mail('A <a@x.com>', [text(''), att])), [g]);
  assert.equal(unseal(seal({ ...g, img: 'javascript:alert(1)' })), null);
});
test('names', () => {
  assert.equal(personName('"Rao, Priya" <p@x.com>'), 'Priya Rao');
  assert.equal(personName('sam.lee42@x.com'), 'Sam Lee');
});

test('the circle fits without overlaps', () => {
  const hit = (a, b, w, h) => Math.abs(a[0] - b[0]) < w && Math.abs(a[1] - b[1]) < h;
  for (const [w, h] of [[680, 680], [358, 620], [900, 900]]) for (let n = 2; n <= (w < 400 ? 12 : 20); n++) for (const m of [n, n + 2]) {
    const L = layout(w, h, m, seats(n, m)), at = `${w}x${h} ${n}/${m}`;
    L.outer.forEach((a, i) => {
      assert.ok(Math.abs(a[0]) + L.seatW / 2 <= w / 2 + 1 && Math.abs(a[1]) + L.seatH / 2 <= h / 2 + 1, at);
      L.outer.slice(i + 1).forEach(b => assert.ok(!hit(a, b, L.seatW, L.seatH), at + ' seats'));
      L.inner.forEach(b => assert.ok(!hit(a, b, (L.seatW + L.pic) / 2, (L.seatH + L.picH) / 2), at + ' seat and gift'));
    });
    L.inner.forEach((a, i) => L.inner.slice(i + 1).forEach(b => assert.ok(!hit(a, b, L.pic, L.picH), at + ' gifts')));
  }
});

test('version tags are current (run "npm run stamp")', () => {
  for (const p of PAGES) assert.equal(readFileSync(new URL('../' + p, import.meta.url), 'utf8'), stamped(p));
});
