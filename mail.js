// Reads gifts out of saved emails (.eml) and sealed gift files. No DOM, so it can be tested in Node.
export const SEAL = 'WHITE-ELEPHANT-GIFT:1';

const toBytes = bin => Uint8Array.from(bin, c => c.charCodeAt(0) & 255);
export function toBinary(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return out;
}
function decodeText(bin, charset = 'utf-8') {
  try { return new TextDecoder(charset).decode(toBytes(bin)); }
  catch { return new TextDecoder().decode(toBytes(bin)); }
}
function unbase64(s) {
  s = s.replace(/[^A-Za-z0-9+/]/g, '');
  if (s.length % 4 === 1) s = s.slice(0, -1);
  return atob(s);
}
const unquote = s => s.replace(/=[ \t]*\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));

// ---- Sealed gifts: base64 keeps the picture and its description unreadable in an email preview. ----
export function seal({ from, title, img }) {
  const b64 = btoa(toBinary(new TextEncoder().encode(JSON.stringify({ from, title, img }))));
  return SEAL + '\n' + b64.replace(/.{76}/g, '$&\n') + '\n';
}
export function unseal(text) {
  const at = text.indexOf(SEAL);
  if (at < 0) return null;
  try {
    const { from, title, img } = JSON.parse(decodeText(unbase64(text.slice(at + SEAL.length))));
    if (!/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(img)) return null;
    return { from: String(from || '').slice(0, 60), title: String(title || '').slice(0, 80), img };
  } catch { return null; }
}

// ---- MIME ----
function decodeWords(s) {
  return s.replace(/(\?=)\s+(=\?)/g, '$1$2').replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi, (_, cs, enc, t) =>
    decodeText(enc.toLowerCase() === 'b' ? unbase64(t) : unquote(t.replace(/_/g, ' ')), cs.split('*')[0]));
}
function parsePart(raw) {
  const m = /\r?\n\r?\n/.exec(raw);
  const head = m ? raw.slice(0, m.index) : raw;
  const body = m ? raw.slice(m.index + m[0].length) : '';
  const headers = {};
  for (const line of head.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) headers[line.slice(0, i).trim().toLowerCase()] ??= line.slice(i + 1).trim();
  }
  const ctype = headers['content-type'] || 'text/plain';
  const param = (h, n) => (new RegExp(`${n}\\*?\\d*\\*?=\\s*(?:"([^"]*)"|([^;\\s]+))`, 'i').exec(h || '') || []).slice(1).find(Boolean) || '';
  return {
    headers, body,
    type: ctype.split(';')[0].trim().toLowerCase(),
    boundary: param(ctype, 'boundary'),
    charset: param(ctype, 'charset') || 'utf-8',
    filename: decodeWords(param(headers['content-disposition'], 'filename') || param(ctype, 'name')).toLowerCase(),
  };
}
function content(p) {
  const enc = (p.headers['content-transfer-encoding'] || '').toLowerCase();
  return enc === 'base64' ? unbase64(p.body) : enc === 'quoted-printable' ? unquote(p.body) : p.body;
}
function children(p) {
  const out = [];
  let cur = null;
  for (const line of p.body.split('\n')) {
    const t = line.trimEnd();
    if (t === '--' + p.boundary || t === '--' + p.boundary + '--') {
      if (cur) out.push(cur.join('\n'));
      if (t.length > p.boundary.length + 2) { cur = null; break; }
      cur = [];
    } else cur?.push(line);
  }
  if (cur?.length) out.push(cur.join('\n'));
  return out.map(parsePart);
}

export function personName(from) {
  const s = decodeWords(from || '').trim();
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]*)>/.exec(s);
  const name = m && m[1].trim() && !m[1].includes('@') ? m[1].trim() : '';
  if (name) return /^[^,]+, [^,]+$/.test(name) ? name.split(', ').reverse().join(' ') : name;
  const local = (m ? m[2] : s).replace(/^mailto:/, '').split('@')[0];
  return local.replace(/[._-]+/g, ' ').replace(/\d+$/, '').trim().replace(/\b\w/g, c => c.toUpperCase());
}

const entities = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

// The original sender named inside an inline forward, if there is one.
function forwardedFrom(text) {
  const m = /(?:forwarded message|original message|_{10,})[\s\S]{0,300}?(?:^|\n)[>*\s]*From:\*?[ \t]*([^\n]+)/i.exec(text);
  return m ? personName(m[1].replace(/\*/g, '')) : '';
}

const IMAGE_NAME = /\.(jpe?g|png|gif|webp|heic|heif|avif|bmp)$/;

// Returns one entry per gift: {from, title, img} for sealed gifts,
// {from, title, bytes, type} for attached pictures, {from, title, urls} for linked pictures,
// {from, title, missing: true} when an email holds no picture.
export function readEmail(raw) {
  const images = [], sealed = [], nested = [];
  let plain = '', html = '';
  const top = parsePart(raw.replace(/^(?:From [^\n]*\n|\s)+/, ''));
  (function walk(p) {
    if (p.type.startsWith('multipart/') && p.boundary) return children(p).forEach(walk);
    if (p.type === 'message/rfc822' || p.filename.endsWith('.eml')) return void nested.push(content(p));
    if (p.type.startsWith('image/') || IMAGE_NAME.test(p.filename)) {
      const type = p.type.startsWith('image/') ? p.type : 'image/' + p.filename.split('.').pop().replace('jpg', 'jpeg');
      return void images.push({ bytes: toBytes(content(p)), type });
    }
    const body = content(p);
    if (body.includes(SEAL)) {
      const g = unseal(body);
      if (g) sealed.push(g);
    } else if (p.type === 'text/html') html += decodeText(body, p.charset);
    else if (p.type === 'text/plain' && !p.filename) plain += decodeText(body, p.charset);
  })(top);

  const inside = nested.flatMap(readEmail);
  const flat = html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<(br|\/div|\/p|\/tr)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '');
  const from = forwardedFrom(plain) || forwardedFrom(entities(flat)) || personName(top.headers.from);
  if (sealed.length) return [...inside, ...sealed.map(g => ({ ...g, from: g.from || from }))];
  if (images.length) {
    // The largest attachment is the gift. Signature logos are smaller.
    const big = images.reduce((a, b) => (b.bytes.length > a.bytes.length ? b : a));
    if (!inside.length || big.bytes.length > 20000) return [...inside, { from, title: '', ...big }];
  }
  if (inside.length) return inside;
  const urls = [...new Set([...html.matchAll(/<img\b[^>]*?\ssrc\s*=\s*["'](https?:[^"']+)["']/gi)]
    .map(m => entities(m[1]).replace(/^http:/, 'https:')))].slice(0, 20);
  return [urls.length ? { from, title: '', urls } : { from, title: '', missing: true }];
}
