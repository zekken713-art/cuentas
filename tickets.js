// Lectura de tickets: la foto se prepara y se lee en el celular (Tesseract, gratis; no se sube a ningún lado)
// y el texto se convierte en renglones. Regla: ningún renglón se descarta por estar mal leído; sale textual y con `chk` para revisarlo.
const low = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const r2 = n => Math.round(n * 100) / 100;
export const num = s => { const t = String(s).replace(/\s/g, ''); const m = t.match(/^(-?[\d.,]*?)[.,](\d{1,4})$/); return m ? parseFloat(m[1].replace(/[.,]/g, '') + '.' + m[2]) : parseFloat(t.replace(/[.,]/g, '')) || 0; };
const amount = s => /^\d{5,8}$/.test(String(s).trim()) ? +s / 100 : num(String(s).trim().replace(/\s*[.,\s]\s*(\d{2})$/, '.$1'));
export const fixCode = c => c.replace(/[OoCcDQ]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5').replace(/B/g, '8');
export const eanOk = c => c.length === 13 && (10 - c.slice(0, 12).split('').reduce((a, d, i) => a + (+d) * (i % 2 ? 3 : 1), 0) % 10) % 10 === +c[12];
const near = (a, b, t = 1) => Math.abs(a - b) <= t;
// Diferencia entre dos códigos: dígitos cambiados, faltantes o de más
export function codeDist(a, b) { if (!a || !b) return 99; let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[b.length]; }
const grams = s => { const t = low(s).replace(/[^a-z0-9]/g, ''), o = new Set(); for (let i = 0; i < t.length - 1; i++) o.add(t.slice(i, i + 2)); return o; };
export const alike = (a, b) => { const x = grams(a), y = grams(b); if (!x.size || !y.size) return 0; let n = 0; x.forEach(g => { if (y.has(g)) n++; }); return 2 * n / (x.size + y.size); };

/* Changomas / Más Online. Por producto: "cant x precio" arriba (solo si es más de 1 o por kilo), nombre, código + IVA + importe a la derecha, y descuentos debajo */
const D = '[\\dOoCcQIl|SB]', AM = '\\d[\\d.,]*(?:\\s?[.,]\\s?|\\s)\\d{2}', IVA = /\(?\s*\d{1,2}\s?[.,]?\s?[\dOo]{2,3}\s*[%4]?\s*\)|\(\s*\d{1,2}\s?[.,]\s?[\dOo]{2}\s*%?/;
const QTY = new RegExp(`^\\W*(\\d{1,3}(?:[.,]${D}{1,4})?)\\s*[xX×*]{1,2}\\s*\\$?\\s*(\\d${D}*(?:[.,]${D}{1,4})?)(?!\\S*[A-Za-z]{2})`), FULLQ = /\d[.,][\dOoCcQ]{4}\s*[xX×*]{1,2}\s*\d/;
const CODE = new RegExp(`(?:^|[^\\w])((?:${D}\\s?){7,14})(?=\\s*[(\\s]|$)`), END = '(?:\\s+\\S{1,3}){0,2}\\D*$', tail = new RegExp(`(${AM})${END}`);
const isCode = s => { const m = s.match(CODE), c = m && m[1].replace(/\s/g, ''); return m && (c.match(/\d/g) || []).length >= 7 && c.length >= 8 ? { bc: fixCode(c), rest: s.slice(m.index + m[0].length) } : null; };
const nameOf = s => s.replace(/^(?:\W|_)+|(?:[^\w)%.]|_)+$/g, '').replace(/(?:\s{1,}[a-zñ]{1,2})+$/, '').replace(/\s+/g, ' ').trim();
const HEAD = /\b(factura|original|duplicado|consumidor|cod\.?\s*0|cuit|ing(resos)? brutos|inicio de|domicilio|direccion|nro|p\.?v\.?|fecha|hora|cajero?|ticket|dorinka|s\.?r\.?l|responsable|inscripto)\b/;
function parseCh(text) {
  const items = []; let q = null, name = '', amt = null, cur = null, sub = 0, desc = 0, total = 0, foot = false;
  const push = o => { cur = { name: nameOf(name).replace(/^[A-Z]\s+(?=[A-Z]{2})/, ''), bc: '', iva: null, list: null, q: q ? q.q : 1, ul: q ? q.p : null, disc: 0, dn: [], pct: 0, ...o }; if (cur.list == null && amt != null) cur.list = amt; items.push(cur); q = null; name = ''; amt = null; };
  for (const raw of String(text || '').split('\n')) {
    const s = raw.replace(/[|_~"“”]+/g, ' ').replace(/\s+/g, ' ').trim(); if (s.length < 2) continue; const l = low(s); let m;
    if (/^\W*sub ?total/.test(l)) { if ((m = l.match(tail))) sub = amount(m[1]); foot = true; continue; }
    if (/^\W*descuentos? por promo/.test(l)) { if ((m = l.match(tail))) desc = amount(m[1]); foot = true; continue; }
    if (/^\W*total\b/.test(l) && (m = l.match(tail))) { total = amount(m[1]); foot = true; continue; }
    if (foot) continue;
    if ((m = s.match(QTY)) && (FULLQ.test(s) || !/[A-Za-z]{3}/.test(s))) { if (name && q) push({}); else if (name && cur) push({}); const v = num(fixCode(m[1])); q = { q: v || 1, p: num(fixCode(m[2])) }; continue; }
    // Descuento: importe negativo, o porcentaje con importe
    const neg = s.match(new RegExp(`^(.*?)\\s*[$§S]\\s*[-–—]\\s*(${AM}|\\d{5,8})${END}`)), pc = s.match(/(\d{1,3})\s?%/), cd = isCode(s);
    if ((neg && !cd) || (!cd && pc && !IVA.test(s) && tail.test(s) && /[A-Za-z]{2}/.test(s))) {
      const t = neg || [0, s.replace(tail, ''), s.match(tail)[1]], v = amount(t[2]); if (name && (cur || q)) push({}); if (!cur) continue;
      cur.disc = r2(cur.disc + v); cur.dn.push(nameOf(t[1].replace(/[$§\s]+$/, ''))); if (pc && /^\W*\d{1,3}\s?%/.test(s)) { cur.pct = cur.dn.length === 1 ? +pc[1] : 0; } else cur.pct = 0; continue;
    }
    if (cd || (IVA.test(s) && tail.test(s.replace(IVA, ' ')))) {
      const r = (cd ? cd.rest : s).replace(IVA, ' '), p = r.match(tail), iv = (cd ? cd.rest : s).match(/(\d{1,2})\s?[.,]\s?\d{2}\s*%/); push({ bc: cd ? cd.bc : '', iva: iv ? num(iv[1]) : null, ...(p ? { list: amount(p[1]) } : {}) }); continue;
    }
    if ((m = s.match(new RegExp(`^\\W*(${AM})\\W*$`)))) { const v = amount(m[1]); if (name) amt = v; else if (cur && cur.list == null) cur.list = v; continue; }
    if ((s.match(/[A-Za-zÁÉÍÓÚÑ]/g) || []).length < 3 || HEAD.test(l) || !/[A-ZÑ]{2}/.test(s)) continue;
    if (name && (cur || q) && !/^\W*[a-z]/.test(name)) push({});   // el nombre anterior quedó sin código: sale igual
    const e = s.match(new RegExp(`\\s(\\d[\\d.,]*[.,]\\d{2})\\W*$`)); name = raw.replace(/[|_~"“”]+/g, ' ').trim().split(/\s{4,}/)[0]; if (e && name.includes(e[1])) name = s.slice(0, e.index); amt = e ? amount(e[1]) : null;
  }
  if (name && (q || amt != null)) push({});   // último renglón cortado por el borde de la foto
  return { items: items.map(settle), sub, desc, total };
}
// Con dos datos que coinciden se corrige el tercero (cantidad × precio, porcentaje × importe)
function settle(i) {
  const o = { ...i, sure: false }, byQ = o.ul ? r2(o.q * o.ul) : 0, byP = o.pct && o.disc ? r2(o.disc * 100 / o.pct) : 0, T = v => Math.max(1, v * .002);
  if (byQ && o.list && near(byQ, o.list, T(byQ))) { o.sure = true; if (Number.isInteger(o.q)) o.list = byQ; }
  else if (byP && o.list && near(byP, o.list, T(byP))) { o.sure = true; if (near(byP, Math.round(byP), .06)) o.list = Math.round(byP); if (byQ && o.q > 0) { const u = r2(o.list / o.ul); if (near(u, Math.round(u), .01) || !Number.isInteger(o.q)) o.q = r3(u); else o.ul = r2(o.list / o.q); } }
  else if (byQ && (!o.list || (byP && near(byP, byQ, T(byQ))))) { o.list = byQ; o.sure = true; }
  else if (byP && o.list && !byQ) {   // no cierran: se corrige el que necesita menos cambios
    const t = n => n.toFixed(2), a = codeDist(t(o.list * o.pct / 100), t(o.disc)), b = codeDist(t(byP), t(o.list)); o.sure = Math.min(a, b) <= 2; o.weak = true;
    if (a <= b) o.disc = r2(o.list * o.pct / 100); else o.list = near(byP, Math.round(byP), .06) ? Math.round(byP) : byP;
  } else if (byP && !byQ) { o.list = near(byP, Math.round(byP), .06) ? Math.round(byP) : byP; }
  else if (byQ && o.list) o.odd = true;
  o.ok = eanOk(o.bc); return o;
}
const r3 = n => Math.round(n * 1000) / 1000;
const good = i => !i.weak && i.ok && i.name.length > 3 && i.list > 0 && !i.odd && (i.sure || (!i.disc && !i.ul));
const fine = i => (i.ok ? 4 : 0) + (i.sure ? i.weak ? 1 : 2 : 0) + (i.list > 0 ? 1 : 0) + (i.name.length > 3 ? 1 : 0) - (i.odd ? 1 : 0);
const same = (a, b) => (a.ok && b.ok ? a.bc === b.bc : a.bc.length > 7 && b.bc.length > 7 && codeDist(a.bc, b.bc) <= 2) || ((!a.ok || !b.ok) && ((alike(a.name, b.name) > .55 && (!a.list || !b.list || near(a.list, b.list) || alike(a.name, b.name) > .8)) || (a.list > 0 && near(a.list, b.list) && near(a.disc, b.disc) && !(a.name && b.name && alike(a.name, b.name) < .2))));
const blend = (a, b) => { const [x, y] = fine(b) > fine(a) ? [b, a] : [a, b], o = { ...x }; if (!x.ok && y.ok) { o.bc = y.bc; o.ok = true; } if (x.name.length < 4 || (!/\s/.test(x.name) && y.name.length > x.name.length + 3)) o.name = y.name; if ((!x.sure && (y.sure || !x.list)) || (x.weak && y.sure && !y.weak)) ['list', 'q', 'ul', 'disc', 'dn', 'pct', 'sure', 'odd', 'weak'].forEach(k => { o[k] = y[k]; }); else if (!x.disc && y.disc && !x.sure) { o.disc = y.disc; o.dn = y.dn; } return settle(o); };
// Junta dos lecturas de la misma foto: cada renglón se queda con lo mejor de las dos
function merge(A, B) {
  const n = A.length, m = B.length, S = Array.from({ length: n + 1 }, () => new Float32Array(m + 1)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) S[i][j] = Math.max(S[i + 1][j], S[i][j + 1], same(A[i], B[j]) ? S[i + 1][j + 1] + 1 : 0);
  const o = []; let i = 0, j = 0; const rest = x => { const z = o[o.length - 1]; if (!x.ok && x.name.length < 4 && [z, A[i]].some(y => y && near(y.list || 0, x.list || 0, 5))) return; if (x.ok || x.sure || (x.list > 0 && x.name.length > 3)) o.push(x); };
  while (i < n && j < m) { if (same(A[i], B[j]) && S[i][j] === S[i + 1][j + 1] + 1) o.push(blend(A[i++], B[j++])); else if (S[i + 1][j] >= S[i][j + 1]) o.push(A[i++]); else rest(B[j++]); }
  while (i < n) o.push(A[i++]); while (j < m) rest(B[j++]); return o;
}
export const CHANGOMAS = {
  id: 'changomas', name: 'Changomas',
  test: t => { const l = low(t), iva = (t.match(/\(\s*\d{1,2}\s?[.,]\s?\d{2}\s*%/g) || []).length; return iva >= 2 || (iva >= 1 && /(subtotal sin descuentos|mas ?club|factura b|dorinka|chan?go ?mas)/.test(l)) || (/mas ?club/.test(l) && /\d{12}/.test(t)); },
  // text: una lectura, o varias de la misma foto separadas por \f
  parse(text) {
    const P = String(text || '').split('\f').map(parseCh), B = P[0], items = P.slice(1).reduce((a, p) => merge(a, p.items), B.items), pick = k => (P.find(p => p[k]) || B)[k], total = pick('total'), sub = pick('sub'), desc = pick('desc');
    const lines = [], tl = items.reduce((a, i) => a + (i.list || 0), 0), td = items.reduce((a, i) => a + i.disc, 0);
    for (const i of items) {
      const list = i.list || 0, net = r2(list - i.disc), q = i.q || 1; if (!i.name && !i.bc && !list) continue;
      if (list && i.disc && net <= .5 && near(list, i.disc, .6)) continue;   // regalos (100%) y redondeos
      const t = Math.max(0, net); lines.push({ name: i.name || (i.bc ? 'Código ' + i.bc : 'Sin nombre'), q, p: r2(t / q), pl: i.ul || r2(list / q), d: i.disc, dn: i.dn.join(' · '), bc: i.ok ? i.bc : '', ...(i.ok || !i.bc ? {} : { bx: i.bc }), t, kg: !Number.isInteger(q), ...(!i.name || !t || i.odd ? { chk: true } : {}) });
    }
    const calc = r2(tl - td), ok = total ? near(calc, total) : null; return { lines, total, check: { sub, desc, total, calc, ok, items: items.length, read: lines.length, doubt: items.filter(i => !good(i)).length } };
  }
};
// Código mal leído: se busca en el catálogo de la tienda el más parecido (by: Map código → producto)
export function repairCodes(lines, by) {
  const all = lines.some(l => l.bx) ? [...by.keys()].filter(k => String(k).length === 13) : [];
  return lines.map(l => { if (!l.bx) return l; const C = all.filter(k => Math.abs(k.length - l.bx.length) <= 2).map(k => [codeDist(String(k), l.bx), k]).filter(c => c[0] <= 2).map(([d, k]) => [d - alike(l.name, by.get(k)[1]) * 2, k]).sort((a, b) => a[0] - b[0]); const { bx, ...o } = l; return C.length && C[0][0] <= .7 && (!C[1] || C[1][0] - C[0][0] > .3) ? { ...o, bc: C[0][1] } : o; });
}
// Une los renglones de varias fotos y saca lo que se repite entre el final de una y el comienzo de la otra
export function joinPages(pages) {
  const tot = l => (l.t ?? l.p * l.q) + (l.d || 0), eq = (a, b) => (near(tot(a), tot(b)) || !a.p || !b.p || a.chk || b.chk) && (a.bc && b.bc ? a.bc === b.bc : alike(a.name, b.name) > .6), full = l => (l.bc ? 2 : 0) + (l.q > 1 ? 1 : 0) + (l.d ? 1 : 0) + (l.p ? 1 : 0) + (l.chk ? 0 : 1); let out = [];
  for (const p of pages) {   // el primer renglón de una foto y el último de la otra pueden haber salido cortados
    let best = [0, 0, 0]; for (const b of [0, 1]) for (const a of [0, 1]) { if (b && !(out.length && (out[out.length - 1].chk || !out[out.length - 1].bc))) continue; if (a && !(p[0] && (p[0].chk || !p[0].bc))) continue; let k = Math.min(out.length - b, p.length - a); while (k > 0 && !p.slice(a, a + k).every((l, i) => eq(l, out[out.length - b - k + i]))) k--; if (k > best[0]) best = [k, a, b]; }
    const [k, a, b] = best, at = out.length - b - k; out = [...out]; for (let i = 0; i < k; i++) if (full(p[a + i]) > full(out[at + i])) out[at + i] = p[a + i];
    if (k && b && p.length > a + k) { if (full(p[a + k]) >= full(out[at + k])) out[at + k] = p[a + k]; out = [...out, ...p.slice(a + k + 1)]; } else out = [...out, ...(k ? p.slice(a + k) : p)];
  }
  return out;
}

// Fotos elegidas en cualquier orden: si alguna no engancha con la siguiente, se encadenan por lo que se repite entre el final de una y el comienzo de otra
export function orderPages(P) {
  const n = P.length, ov = (i, j) => P[i].length && P[j].length ? P[i].length + P[j].length - joinPages([P[i], P[j]]).length : 0; if (n < 3) return n === 2 && !ov(0, 1) && ov(1, 0) ? [P[1], P[0]] : P;
  const M = P.map((_, i) => P.map((_, j) => i === j ? 0 : ov(i, j))); if (P.every((_, i) => i === n - 1 || M[i][i + 1])) return P;
  const left = [...P.keys()], out = []; let c = -1; while (left.length) { let b = c < 0 ? -1 : left.reduce((a, j) => M[c][j] > (a < 0 ? 0 : M[c][a]) ? j : a, -1); if (b < 0) { b = left.find(j => !left.some(i => M[i][j])); if (b === undefined) b = left[0]; } out.push(P[b]); left.splice(left.indexOf(b), 1); c = b; } return out;
}

/* ---------- foto ---------- */
const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js';
let worker = null, onPc = null;
// Busca el papel (claro sobre fondo más oscuro): bordes izquierdo y derecho de cada fila
function paper(im) {
  const W = 240, H = Math.max(1, Math.round(im.height * W / im.width)), c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true }); x.filter = 'blur(2px)'; x.drawImage(im, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data, g = new Uint8Array(W * H), h = new Float64Array(256);
  for (let i = 0; i < g.length; i++) { const a = i * 4; g[i] = .3 * d[a] + .59 * d[a + 1] + .11 * d[a + 2]; h[g[i]]++; }
  let sum = 0, wb = 0, sb = 0, best = -1, th = 0; for (let i = 0; i < 256; i++) sum += i * h[i];
  for (let i = 0; i < 256; i++) { wb += h[i]; if (!wb) continue; const wf = g.length - wb; if (!wf) break; sb += i * h[i]; const v = wb * wf * (sb / wb - (sum - sb) / wf) ** 2; if (v > best) { best = v; th = i; } }
  const Ls = [], Rs = [];
  for (let y = 0; y < H; y++) { let s = -1, bs = 0, be = 0, gap = 0, e = -1; for (let i = 0; i <= W; i++) { const on = i < W && g[y * W + i] > th; if (on) { if (s < 0) s = i; e = i; gap = 0; } else if (s >= 0 && (++gap > 14 || i === W)) { if (e - s > be - bs) { bs = s; be = e; } s = -1; gap = 0; } } if (be - bs > W * .2) { Ls.push([y, bs]); Rs.push([y, be]); } }
  if (Ls.length < H * .5) return null;
  const fit = P => { let Q = P, m = 0, b = 0; for (let k = 0; k < 6; k++) { let n = Q.length, sx = 0, sy = 0, xx = 0, xy = 0; for (const [a, v] of Q) { sx += a; sy += v; xx += a * a; xy += a * v; } m = (n * xy - sx * sy) / (n * xx - sx * sx || 1); b = (sy - m * sx) / n; const r = P.map(([a, v]) => Math.abs(v - m * a - b)).sort((p, q) => p - q), lim = Math.max(2, r[Math.floor(r.length * .6)] * 1.5); Q = P.filter(([a, v]) => Math.abs(v - m * a - b) <= lim); if (Q.length < 5) break; } return [m, b]; };
  const l = fit(Ls), r = fit(Rs), k = im.width / W; if (Math.abs(l[0]) > .35 || Math.abs(r[0]) > .35) return null;
  const q = y => [Math.max(0, l[0] * y / k + l[1] - 5) * k, Math.min(W, r[0] * y / k + r[1] + 5) * k]; const [a, b] = q(0), [a2, b2] = q(im.height);
  return Math.min(b - a, b2 - a2) < im.width * .2 ? null : q;
}
// Inclinación de los renglones por franja: la que deja las filas más marcadas. El papel se curva, así que cambia de arriba a abajo
function level(c, W, H) {
  const K = 4, w = Math.floor(W / K), h = Math.floor(H / K), t = document.createElement('canvas'); t.width = w; t.height = h; const tx = t.getContext('2d', { willReadFrequently: true }); tx.drawImage(c, 0, 0, w, h);
  const d = tx.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = d[i * 4 + 1];
  const ink = new Uint8Array(w * h); for (let y = 0; y < h; y++) { let a = 0, n = 0; for (let i = 0; i < 12 && i < w; i++) { a += g[y * w + i]; n++; } for (let i = 0; i < w; i++) { if (i + 12 < w) { a += g[y * w + i + 12]; n++; } if (i > 12) { a -= g[y * w + i - 13]; n--; } if (g[y * w + i] < a / n * .86) ink[y * w + i] = 1; } }
  const Q = [], band = Math.round(w * .3), x0 = Math.round(w * .06), x1 = Math.round(w * .94), m = w / 2;
  for (let y0 = 0; y0 + band <= h; y0 += Math.round(band / 2)) { let bs = -1, ba = 0, s0 = 0; for (let a = -.1; a <= .1001; a += .005) { const r = new Float32Array(band); for (let y = y0; y < y0 + band; y++) for (let i = x0; i < x1; i += 2) { if (!ink[y * w + i]) continue; const k = Math.round(y - y0 - a * (i - m)); if (k >= 0 && k < band) r[k]++; } let v = 0; for (let k = 1; k < band; k++) v += (r[k] - r[k - 1]) ** 2; if (v > bs) { bs = v; ba = a; } s0 += v / 41; } if (bs > s0 * 1.15) Q.push([y0 + band / 2, ba]); }
  if (Q.length < 2) return c; const med = Q.map(q => q[1]).sort((a, b) => a - b)[Q.length >> 1], R = Q.filter(q => Math.abs(q[1] - med) < .035), n = R.length; let sx = 0, sy = 0, xx = 0, xy = 0; for (const [a, b] of R) { sx += a; sy += b; xx += a * a; xy += a * b; }
  let B = n > 3 ? (n * xy - sx * sy) / (n * xx - sx * sx || 1) : 0, A = (sy - B * sx) / n; if (!isFinite(A + B)) return c; B /= K;
  const pad = Math.ceil((Math.abs(A) + Math.abs(B) * H) * W / 2) + 4, o = document.createElement('canvas'); o.width = W; o.height = H + 2 * pad; const ox = o.getContext('2d'); ox.fillStyle = '#ddd'; ox.fillRect(0, 0, W, o.height);
  for (let i = 0; i < W; i += 6) { const u = i + 3 - W / 2, z = 1 + B * u, y = A * u - pad * z; ox.drawImage(c, i, 0, 6, H, i, -y / z, 6, H / z); } return o;
}
// Endereza el papel y empareja la luz
export function prep(im, w = 1400) {
  const q = paper(im), top = q ? q(0) : [0, im.width], bot = q ? q(im.height) : [0, im.width], pw = Math.max(top[1] - top[0], bot[1] - bot[0]), k = Math.min(1.6, w / pw, 4600 / im.height), W = Math.round(pw * k); let H = Math.round(im.height * k);
  let c = document.createElement('canvas'); c.width = W; c.height = H; let x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high';
  if (!q) x.drawImage(im, 0, 0, W, H); else { const S = 8; for (let y = 0; y < H; y += S) { const [a, b] = q((y + S / 2) / k); x.drawImage(im, a, y / k, b - a, S / k, 0, y, W, S); } }
  c = level(c, W, H); H = c.height; x = c.getContext('2d', { willReadFrequently: true });
  const I = x.getImageData(0, 0, W, H), d = I.data, B = 24, bw = Math.ceil(W / B), bh = Math.ceil(H / B), bg = new Float32Array(bw * bh);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) { const h = new Uint32Array(256); let n = 0; for (let y = by * B; y < Math.min(H, by * B + B); y += 2) for (let i = bx * B; i < Math.min(W, bx * B + B); i += 2) { const a = (y * W + i) * 4; h[(d[a] * 77 + d[a + 1] * 150 + d[a + 2] * 29) >> 8]++; n++; } let s = 0, v = 255; while (v > 0 && (s += h[v]) < n * .2) v--; bg[by * bw + bx] = v; }
  const sm = new Float32Array(bg.length); for (let y = 0; y < bh; y++) for (let i = 0; i < bw; i++) { let s = 0, n = 0; for (let yy = Math.max(0, y - 2); yy <= Math.min(bh - 1, y + 2); yy++) for (let ii = Math.max(0, i - 2); ii <= Math.min(bw - 1, i + 2); ii++) { s += bg[yy * bw + ii]; n++; } sm[y * bw + i] = s / n; }
  for (let y = 0; y < H; y++) { const fy = Math.min(bh - 1, Math.max(0, y / B - .5)), y0 = Math.floor(fy), y1 = Math.min(bh - 1, y0 + 1), ty = fy - y0; for (let i = 0; i < W; i++) { const fx = Math.min(bw - 1, Math.max(0, i / B - .5)), x0 = Math.floor(fx), x1 = Math.min(bw - 1, x0 + 1), tx = fx - x0, b = (sm[y0 * bw + x0] * (1 - tx) + sm[y0 * bw + x1] * tx) * (1 - ty) + (sm[y1 * bw + x0] * (1 - tx) + sm[y1 * bw + x1] * tx) * ty, a = (y * W + i) * 4, v = (d[a] * 77 + d[a + 1] * 150 + d[a + 2] * 29) / 256 / Math.max(40, b), o = Math.max(0, Math.min(255, 255 * (1 - (1 - v) * 1.7))); d[a] = d[a + 1] = d[a + 2] = o; } }
  x.putImageData(I, 0, 0); return c;
}

const photo = async f => { const u = URL.createObjectURL(f); try { const i = new Image(); await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(new Error('No es una foto')); i.src = u; }); const c = document.createElement('canvas'), k = Math.min(1, 4200 / Math.max(i.width, i.height)); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c; } finally { URL.revokeObjectURL(u); } };
// Deja el lector listo apenas se abre la pantalla, así la primera foto no espera la descarga
export const warmOcr = () => worker ||= import(TESS).then(async m => { const T = m.createWorker ? m : m.default, w = await T.createWorker('spa', 1, { logger: e => { if (e.status === 'recognizing text' && onPc) onPc(e.progress); } }); await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' }); return w; }).catch(e => { worker = null; throw e; });
// Devuelve el texto. Si algún renglón quedó dudoso, lee la foto otra vez con otro tamaño y devuelve las dos lecturas separadas por \f
// Lectura rápida, solo para saber de qué se trata
export async function peekText(src) {
  let im = src, url = ''; if (src instanceof Blob) { url = URL.createObjectURL(src); im = new Image(); im.src = url; await im.decode(); }
  try { const k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return (await (await warmOcr()).recognize(c)).data.text; } finally { if (url) URL.revokeObjectURL(url); }
}
export async function ocrTicket(file, pc) {
  pc(0); const im = await photo(file), w = await warmOcr(), read = async c => (await w.recognize(c)).data.text;
  try {
    onPc = p => pc(Math.round(p * 60)); let t = (await read(prep(im))).replace(/\f/g, '');
    if (CHANGOMAS.test(t) && CHANGOMAS.parse(t).check.doubt) { onPc = p => pc(60 + Math.round(p * 39)); t += '\f' + (await read(prep(im, 1100))).replace(/\f/g, ''); }
    return t;
  } catch (e) { worker = null; throw e; } finally { onPc = null; }
}
