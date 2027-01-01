/* Módulo de compras y stock. No importa nada de app.js: recibe lo que necesita por initCompras(ctx).
   Datos: prods (productos), buys (compras), menu (platos y la semana), settings.places (lugares), vars[].buy (gasto → compra). */

import { openDictado, fmtSize, readSize } from './dictado.js';

/* ================= funciones puras ================= */
// Acepta "1.500", "1.500,50", "1500,5" y "1.5"
export const plata = v => {
  let s = String(v ?? '').replace(/[^\d.,-]/g, '');
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '');
  const x = parseFloat(s.replace(',', '.')); return isFinite(x) ? x : 0;
};
const r3 = n => Math.round(n * 1000) / 1000;
export const UNITS = { un: ['unidad', 1, 'un'], g: ['kg', .001, 'kg'], kg: ['kg', 1, 'kg'], ml: ['l', .001, 'l'], l: ['l', 1, 'l'] };
// Precio por kilo, litro o unidad: p es lo que sale un paquete de `size` `unit`
export const basePrice = (p, size, unit) => { const u = UNITS[unit] || UNITS.un; return p > 0 ? { v: p / ((size || 1) * u[1]), k: u[2] } : null; };
// Tipo de producto, sin la marca: "Yerba Mate Piporé 1 kg" → "yerba". p.type lo reemplaza si alguien lo escribió
const PLAIN = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), one = w => w.length > 4 && !/[aeiou]is$/.test(w) ? w.replace(/([rlnd])es$/, '$1').replace(/([aeiou])s$/, '$1') : w;
// Con estas palabras la primera sola no alcanza ("papel higiénico", "pasta dental"); las de DIST cambian el tipo aunque vengan más lejos
const TWO = new Set('papel pasta rollo crema queso jabon agua salsa pan jugo limpiador cepillo bolsa alimento galletita galleta tapa caldo vino gaseosa dulce producto repuesto toalla pack carne corte medallon coca alcohol'.split(' '));
const DIST = new Set('condensada polvo chocolatada almendra soja coco oliva girasol maiz frita triturado perita pure corporal liquido leudante instantaneo capsula perro gato'.split(' ')), OFF = new Set('de del la las los el con sin para por x y en a'.split(' '));
const TYPES = new Map();
export function typeOf(p) {
  const k = p.type || p.name || ''; if (p.type) return PLAIN(k).trim(); if (TYPES.has(k)) return TYPES.get(k);
  const all = PLAIN(k).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => /^[a-z]+$/.test(w)), w = all.filter(x => !OFF.has(x)).map(one), a = w[0] || PLAIN(k), out = [a];
  if (w[1] && (TWO.has(a) || /^(de|del)$/.test(all[1] || ''))) out.push(w[1]);
  w.slice(1).forEach(x => { if (DIST.has(x) && !out.includes(x)) out.push(x); });
  const t = out.join(' '); TYPES.set(k, t); return t;
}
// Los productos del mismo tipo se cubren entre sí: con yerba de una marca, no falta la de otra. Si no hay ninguna, falta uno solo, el último comprado
let stockOf = () => [], boughtOn = p => (p.last && p.last.d) || '';
const mates = p => { const t = typeOf(p); return stockOf().filter(x => x.id !== p.id && typeOf(x) === t); };
const need1 = p => p.mode === 'lvl' ? (p.lvl === 2 ? 0 : 1) : Math.max(0, r3((p.min || 0) - (p.qty || 0)));
export function need(p) {
  const n = need1(p); if (!n) return 0; const G = mates(p); if (!G.length) return n;
  if (G.some(x => x.mode === 'lvl' && x.lvl === 2)) return 0; const all = [p, ...G], num = all.filter(x => x.mode !== 'lvl'), have = num.reduce((s, x) => s + (x.qty || 0), 0), min = Math.max(p.mode === 'lvl' ? 1 : 0, ...num.map(x => x.min || 0)), k = r3(min - have);
  if (k <= 0) return 0; const first = all.filter(x => need1(x) > 0).sort((a, b) => boughtOn(a) < boughtOn(b) ? 1 : boughtOn(a) > boughtOn(b) ? -1 : a.id < b.id ? -1 : 1)[0];
  return first.id === p.id ? p.mode === 'lvl' ? 1 : k : 0;
}
export const missing = p => !!p.want || need(p) > 0;
export const lineSum = ls => ls.reduce((s, l) => s + (l.q || 0) * (l.p || 0), 0);
// Última vez que se pagó un producto, sin contar la compra `skip`
export function lastPaid(prod, buys, skip) {
  let best = null;
  for (const b of buys) if (b.id !== skip) for (const l of b.lines || []) if (l.pid === prod.id && l.p > 0 && (!best || b.date > best.d)) best = { p: l.p, d: b.date, size: l.size, unit: l.unit, place: b.place };
  if (prod.last && prod.last.p > 0 && (!best || prod.last.d > best.d)) best = prod.last;
  return best;
}
// null si no se puede comparar (sin precio previo o en otra unidad)
const perU = (p, l) => { const sz = (l && l.size) || p.size || 1, u = (l && l.unit) || p.unit || 'un'; if (!l || !l.p || !sz) return ''; const k = u === 'kg' ? l.p / sz : u === 'g' ? l.p / sz * 1000 : null, li = u === 'l' ? l.p / sz : u === 'ml' ? l.p / sz * 1000 : null; return k ? ` · $${Math.round(k).toLocaleString('es-AR')}/kg` : li ? ` · $${Math.round(li).toLocaleString('es-AR')}/l` : ''; };
export function compare(p, size, unit, last) {
  const a = basePrice(p, size, unit), b = last && basePrice(last.p, last.size, last.unit);
  return a && b && a.k === b.k ? { pct: Math.round((a.v / b.v - 1) * 100), now: a, was: b, d: last.d } : null;
}
// Cambios de stock entre dos versiones de una compra
export function stockDelta(oldL, newL) {
  const d = {}; (oldL || []).forEach(l => { d[l.pid] = (d[l.pid] || 0) - l.q; }); (newL || []).forEach(l => { d[l.pid] = (d[l.pid] || 0) + l.q; });
  Object.keys(d).forEach(k => { d[k] = r3(d[k]); if (!d[k]) delete d[k]; }); return d;
}
// "Leche; 6; 1.850" → nombre, cantidad, precio
export const parseLines = t => String(t || '').split('\n').map(s => s.split(/[;\t]/).map(x => x.trim())).filter(a => a[0]).map(a => ({ name: a[0], q: a[1] ? plata(a[1]) : 1, p: plata(a[2]) }));
export const parseStock = t => String(t || '').split('\n').map(s => s.split(/[;\t]/).map(x => x.trim())).filter(a => a[0]).map(a => ({ name: a[0], qty: plata(a[1]), min: a[2] ? plata(a[2]) : 1, cat: a[3] || '', place: a[4] || '', p: plata(a[5]) }));
export const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/* ---------- tickets ---------- */
const AMT = '-?\\d{1,3}(?:[.,]\\d{3})*[.,]\\d{2}|-?\\d+[.,]\\d{2}';
export const monto = s => { const t = String(s).replace(/[^\d.,-]/g, ''), m = t.match(/^(-?[\d.,]*?)[.,](\d{2})$/); return m ? parseFloat(m[1].replace(/[.,]/g, '') + '.' + m[2]) || 0 : plata(t); };
const SKIP = /\b(sub ?total|total|i\.?v\.?a|cuit|cae|visa|master\w*|debito|credito|tarjeta|efectivo|vuelto|cambio|pago|ahorr\w+|descuento\w*|desc|promo\w*|bonif\w*|ticket|factura|fecha|hora|caja|cajero|redondeo|percep\w*|impuesto\w*|transparencia|contado|suma|recibi\w*|cuotas?|puntos)\b/;

/* ---------- formatos de ticket ----------
   Cada formato: { id, name, test(texto), parse(texto) → { lines, total, check } }.
   Para sumar otro formato: agregarlo a FORMATS (se prueba en orden; si ninguno reconoce, se usa el genérico). */
const num = s => { const t = String(s).replace(/\s/g, ''); const m = t.match(/^(-?[\d.,]*?)[.,](\d{1,4})$/); return m ? parseFloat(m[1].replace(/[.,]/g, '') + '.' + m[2]) : parseFloat(t.replace(/[.,]/g, '')) || 0; };
const fixCode = c => c.replace(/[OoCcDQ]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5').replace(/B/g, '8');
const eanOk = c => c.length === 13 && (10 - c.slice(0, 12).split('').reduce((a, d, i) => a + (+d) * (i % 2 ? 3 : 1), 0) % 10) % 10 === +c[12];
const r2 = n => Math.round(n * 100) / 100;
// Changomas / Más Online: "cant x precio" arriba (solo si cant>1 o kg), nombre, código + IVA + total a la derecha, y descuentos debajo
const CHANGOMAS = {
  id: 'changomas', name: 'Changomas',
  test: t => /\(\s*\d{1,2}[.,]\d{2}\s*%\s*\)/.test(t) && /(subtotal sin descuentos|mas ?club|factura b)/i.test(t) || (t.match(/\(\s*\d{1,2}[.,]\d{2}\s*%\s*\)/g) || []).length >= 2,
  parse(text) {
    const items = []; let q = null, lastText = '', cur = null, sub = 0, desc = 0, total = 0, foot = false;
    const AM = '\\d[\\d.,]*[.,]\\d{2}';
    for (const raw of String(text || '').split('\n')) {
      const s = raw.replace(/\s+/g, ' ').replace(/[|_~"“”]+/g, '').trim(); if (s.length < 2) continue;
      const low = norm(s);
      let m;
      if ((m = low.match(new RegExp(`^subtotal sin descuentos\\D*(${AM})`)))) { sub = num(m[1]); foot = true; continue; }
      if ((m = low.match(new RegExp(`^descuento(?:s)? por promocion\\D*(${AM})`)))) { desc = num(m[1]); foot = true; continue; }
      if ((m = low.match(new RegExp(`^total\\D*(${AM})$`)))) { total = num(m[1]); foot = true; continue; }
      if (foot) continue;
      if ((m = s.match(/^(\d+(?:[.,]\d{1,4})?)\s*[xX×]\s*\$?\s*(\d[\d.,]*)$/))) { q = { q: num(m[1]), p: num(m[2]) }; continue; }
      if ((m = s.match(new RegExp(`^(?:[A-Z]\\s+)?([\\dOoCcIlSB]{8,14})\\s*\\(\\s*(\\d{1,2}[.,]\\d{2})\\s*%\\s*\\)\\s*(?:\\$?\\s*(${AM}))?$`)))) {
        const bc = fixCode(m[1]); cur = { name: lastText.replace(/^[A-Z]\s+(?=[A-Z]{2})/, ''), bc, ok: eanOk(bc), iva: num(m[2]), list: m[3] ? num(m[3]) : null, q: q ? q.q : 1, ul: q ? q.p : null, disc: 0, dn: [], kg: !!q && !Number.isInteger(q.q) };
        items.push(cur); q = null; lastText = ''; continue;
      }
      if ((m = s.match(new RegExp(`^\\$?\\s*(${AM})$`))) && cur && cur.list == null) { cur.list = num(m[1]); continue; }
      if ((m = s.match(new RegExp(`^(.*?)\\s*\\$?\\s*-\\s*(${AM})$`))) && cur) { cur.disc = r2(cur.disc + num(m[2])); cur.dn.push(m[1].replace(/[$\s]+$/, '').trim()); continue; }
      if ((s.match(/[A-Za-zÁÉÍÓÚÑ]/g) || []).length >= 3) lastText = s;
    }
    const lines = [], tl = items.reduce((a, i) => a + (i.list || 0), 0), td = items.reduce((a, i) => a + i.disc, 0);
    for (const i of items) {
      const list = i.list || 0, net = r2(list - i.disc); if (!i.name || list <= 0) continue;
      const qn = i.q || 1, ul = i.ul || r2(list / qn);
      if (net <= 0.5) continue; // regalos (100%) y redondeos
      lines.push({ name: i.name, q: qn, p: r2(net / qn), pl: ul, d: i.disc, dn: i.dn.join(' · '), bc: i.bc, t: net, kg: i.kg });
    }
    const calc = r2(tl - td), ok = total ? Math.abs(calc - total) <= 1 : null;
    return { lines, total, check: { sub, desc, total, calc, ok, items: items.length, read: lines.length } };
  }
};
export const FORMATS = [CHANGOMAS];
// Texto leído de un ticket → { lines: [{name, q, p}], total }
// Fecha impresa en el ticket (dd/mm/aaaa o dd/mm/aa) → 'AAAA-MM-DD' o ''
export function findDate(text) {
  const re = /(?:^|[^\d])(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4}|\d{2})(?!\d)/g; let m; const now = new Date(); now.setDate(now.getDate() + 2);
  while ((m = re.exec(String(text || '')))) { const d = +m[1], mo = +m[2]; let y = +m[3]; if (y < 100) y += 2000; if (d < 1 || d > 31 || mo < 1 || mo > 12 || y < 2015) continue; const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`; if (new Date(iso) > now) continue; return iso; }
  return '';
}
// Tienda que figura en el ticket
const STORES = [['makro', /\bmakro\b/], ['coope', /cooperativa obrera|coop\.? obrera|lacoopeencasa/], ['changomas', /chan?go ?mas|mas ?online|dorinka/], ['carrefour', /carrefour/], ['regionales', /regionales san juan/]];
export function findStore(text, format) { const t = norm(text), s = STORES.find(x => x[1].test(t)); return s ? s[0] : format || ''; }
export function parseTicket(text) { const r = parseTicket0(text); r.date = findDate(text); r.store = findStore(text, r.format); return r; }
function parseTicket0(text) {
  for (const f of FORMATS) { if (f.test(String(text || ''))) { const r = f.parse(text); if (r.lines.length) return { ...r, format: f.id }; } }
  const out = []; let pend = null, total = 0;
  for (const raw of String(text || '').split('\n')) {
    const s = raw.replace(/\s+/g, ' ').trim(); if (s.length < 3) continue;
    const qty = s.match(new RegExp(`^(\\d+(?:[.,]\\d{1,3})?)\\s*(?:un|u|kg|k)?\\.?\\s*[xX×*]\\s*\\$?\\s*(${AMT}|\\d+)(?:\\s*\\/?\\w{0,3})?$`, 'i'));
    if (qty) {
      const q = parseFloat(qty[1].replace(',', '.')), p = monto(qty[2]), last = out[out.length - 1];
      // En algunos tickets la cantidad va antes del producto y en otros después: decide el importe
      if (last && !last.fix && last.q === 1 && Math.abs(last.p - q * p) <= Math.max(1, last.p * .005) && q !== 1) { last.q = q; last.p = p; last.fix = true; } else pend = { q, p };
      continue;
    }
    const m = s.match(new RegExp(`^(.*?)\\s*\\$?\\s*(${AMT})\\s*[A-Z*]?$`)); if (!m) continue;
    const v = monto(m[2]), low = norm(m[1]);
    if (/\btotal\b/.test(low) && !/sub ?total|ahorr|desc/.test(low)) { total = Math.max(total, v); continue; }
    if (v <= 0 || SKIP.test(low)) { continue; }
    const code = (m[1].match(/^\s*(\d{13})\s/) || [])[1], bc = code && eanOk(code) ? code : '';
    let name = m[1].replace(/\(?\s*\d{1,2}([.,]\d+)?\s*%?\s*\)?$/, '').replace(/^\d{6,14}\s+/, '').replace(/[|_~"“”]+/g, ' ').trim(), q = 1, p = v;
    const inl = name.match(new RegExp(`^(.*?)\\s+(\\d+(?:[.,]\\d{1,3})?)\\s*[xX×*]\\s*\\$?(${AMT})$`));
    if (inl) { name = inl[1].trim(); q = parseFloat(inl[2].replace(',', '.')); p = monto(inl[3]); }
    else if (pend && Math.abs(pend.q * pend.p - v) <= Math.max(1, v * .005)) { q = pend.q; p = pend.p; }
    pend = null; if ((name.match(/[a-záéíóúñ]/gi) || []).length < 3) continue;
    out.push({ name, q, p, ...(bc ? { bc } : {}), fix: q !== 1 });
  }
  return { lines: out.map(({ fix, ...l }) => l), total };
}
// Une los renglones de varias fotos y saca lo que se repite entre el final de una y el comienzo de la otra
export function joinPages(pages) {
  const key = l => (l.bc || norm(l.name)) + '|' + l.q + '|' + l.p + '|' + (l.d || 0); let out = [];
  for (const p of pages) { let k = Math.min(out.length, p.length); while (k && !p.slice(0, k).every((l, i) => key(l) === key(out[out.length - k + i]))) k--; out = [...out, ...p.slice(k)]; }
  return out;
}

/* ---------- precios online ---------- */
export const searchCat = (rows, t, n = 25) => { const w = norm(t).split(' ').filter(Boolean); if (!w.length) return []; const o = []; for (const r of rows) { const s = ' ' + norm(r[1]); if (w.every(x => s.includes(x))) o.push([w.filter(x => s.includes(' ' + x)).length, r]); } return o.sort((a, b) => b[0] - a[0] || a[1][1].length - b[1][1].length).slice(0, n).map(x => x[1]); };

/* ================= guardado en bloque =================
   ops: ['set',col,obj] | ['upd',col,id,campos] | ['inc',col,id,campo,n] | ['del',col,id] */
export function localBatch(store, ops) {
  for (const [op, col, a, b, n] of ops) {
    const L = store[col] || (store[col] = []), i = L.findIndex(x => x.id === (op === 'set' ? a.id : a));
    if (op === 'set') { if (i >= 0) L[i] = a; else L.push(a); }
    else if (i < 0) continue;
    else if (op === 'upd') L[i] = { ...L[i], ...b };
    else if (op === 'inc') L[i] = { ...L[i], [b]: r3((L[i][b] || 0) + n) };
    else L.splice(i, 1);
  }
}
export function fireBatch(fsM, db, hid, ops) {
  const w = fsM.writeBatch(db), ref = (c, id) => fsM.doc(db, 'households', hid, c, id);
  const clean = o => { const x = { ...o }; delete x.id; Object.keys(x).forEach(k => x[k] === undefined && delete x[k]); return x; };
  for (const [op, col, a, b, n] of ops) {
    if (op === 'set') w.set(ref(col, a.id), clean(a)); else if (op === 'upd') w.update(ref(col, a), clean(b));
    else if (op === 'inc') w.update(ref(col, a), { [b]: fsM.increment(n) }); else w.delete(ref(col, a));
  }
  return w.commit();
}

/* ================= lectura de fotos =================
   Corre en el celular con Tesseract (gratis): la foto no se sube a ningún lado. */
const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js';
let worker = null, onPc = null;
async function shrink(file) {
  const u = URL.createObjectURL(file);
  try {
    const i = new Image(); await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(new Error('No es una foto')); i.src = u; });
    const k = Math.min(1.6, 1500 / i.width, 4200 / i.height), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k);
    const x = c.getContext('2d'); x.filter = 'grayscale(1) contrast(1.25)'; x.drawImage(i, 0, 0, c.width, c.height); return c;
  } finally { URL.revokeObjectURL(u); }
}
export async function ocrTicket(file, pc) {
  onPc = pc; pc(0); const img = await shrink(file);
  worker ||= import(TESS).then(async m => { const T = m.createWorker ? m : m.default, w = await T.createWorker('spa', 1, { logger: e => { if (e.status === 'recognizing text' && onPc) onPc(Math.round(e.progress * 100)); } }); await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' }); return w; });
  try { return (await (await worker).recognize(img)).data.text; } catch (e) { worker = null; throw e; }
}

/* ================= ordenar =================
   Mantener apretado y arrastrar. item: selector; key: dataset que identifica; save(ids del contenedor) al soltar. */
export function holdDrag({ item, key, can = () => true, save, done }) {
  let d = null, end = 0; const near = t => t && t.closest ? t.closest(item) : null;
  const drop = ok => { if (!d) return; clearTimeout(d.t); const x = d; d = null; if (!x.on) return; x.el.classList.remove('hdrag'); end = Date.now(); if (ok) save([...x.box.querySelectorAll(item)].map(e => e.dataset[key])); done(); };
  document.addEventListener('pointerdown', e => { const c = near(e.target); if (!c || !e.isPrimary || !can()) return; drop(); d = { el: c, box: c.parentElement, x: e.clientX, y: e.clientY, on: false }; d.t = setTimeout(() => { if (!d) return; d.on = true; c.classList.add('hdrag'); if (navigator.vibrate) navigator.vibrate(15); }, 420); });
  document.addEventListener('pointermove', e => {
    if (!d) return; if (!d.on) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 9) drop(); return; }
    const o = near(document.elementFromPoint(e.clientX, e.clientY)); if (!o || o === d.el || o.parentElement !== d.box) return; const all = [...d.box.querySelectorAll(item)]; if (all.indexOf(o) > all.indexOf(d.el)) o.after(d.el); else o.before(d.el);
  });
  document.addEventListener('pointerup', () => drop(true)); document.addEventListener('pointercancel', () => drop(true));
  document.addEventListener('touchmove', e => { if (d && d.on) e.preventDefault(); }, { passive: false });
  document.addEventListener('click', e => { if (Date.now() - end < 350) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  ['contextmenu', 'dragstart'].forEach(t => document.addEventListener(t, e => { if (near(e.target)) e.preventDefault(); }));
}

/* ================= pantalla ================= */
export function initCompras(ctx) {
  const { store, ui, setUI, render, toast, openModal, closeModal, uid, esc, fmt, fld, inp, numInp, chips, sw, sugs, gv, gb, gc, fileFld, saveFile, personName } = ctx;
  const M = () => store.menu || [], S = () => store.settings, P = () => store.prods || [], B = () => store.buys || [], places = () => S().places || [];
  ctx.precios.user(() => ctx.email()); const mineP = () => ctx.precios.myPlaces(), seesP = id => mineP().some(p => p.id === id);
  stockOf = P; boughtOn = p => (lastPaid(p, B()) || {}).d || '';
  // Lo que hay en casa del mismo tipo, de otra marca
  const has1 = p => p.mode === 'lvl' ? (p.lvl ?? 2) > 0 : p.qty > 0, atHome = p => mates(p).filter(has1), homeTxt = p => { const L = atHome(p); return L.length ? 'En casa: ' + L.slice(0, 2).map(x => esc(x.name) + (x.mode === 'lvl' ? '' : ` · ${n2(x.qty)}`)).join(', ') : ''; };
  const prod = id => P().find(p => p.id === id), placeName = id => (places().find(p => p.id === id) || {}).name || '';
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const dm = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '';
  const n2 = n => (Math.round(n * 100) / 100).toLocaleString('es-AR');
  const st = () => ui.cmp || (ui.cmp = {});
  const setSt = o => { ui.cmp = { ...st(), ...o }; setUI(); render(); };
  const commit = ops => {
    if (!ctx.canUse()) return;
    // El servidor puede tardar o no haber señal: no se espera, solo se avisa si rechaza
    if (ctx.precios.seal()) ctx.backend().saveSettings();
    Promise.resolve(ctx.backend().batch(ops)).catch(e => { console.error(e); toast('No se pudo guardar'); });
  };
  const EV = () => store.type === 'event', XC = () => EV() ? 'items' : 'vars', XS = () => EV() ? store.items : store.vars;
  const allVars = () => EV() ? store.items : [...store.vars, ...(store.mine || []).filter(x => x.k === 'vars')];
  // El gasto es la única fuente del total, la fecha y quién pagó: si se edita o borra desde Gastos, acá se ve igual
  const linked = b => b.var ? allVars().filter(v => v.id === b.var || (b.grp && v.grp === b.grp)) : [];
  const buyTotal = b => { const v = linked(b); return v.length ? v.reduce((s, x) => s + x.amt, 0) : (b.total || 0); };
  // Precios de la tienda web: se bajan una vez y se guardan 12 horas en el celular
  const SRC = { name: 'Changomas', url: 'https://raw.githubusercontent.com/zekken713-art/cuentas/precios/changomas.json' };
  let cat = null, catBusy = null;
  async function loadCat() {
    if (cat) return cat;
    return catBusy ||= (async () => {
      const C = 'caches' in window ? await caches.open('precios').catch(() => null) : null, old = C && await C.match(SRC.url).catch(() => null);
      const read = async r => { const j = await r.json(); if (!Array.isArray(j.rows)) throw new Error('formato'); return { d: j.d, rows: j.rows, by: new Map(j.rows.map(x => [x[0], x])) }; };
      if (old && Date.now() - +(old.headers.get('x-t') || 0) < 432e5) try { return cat = await read(old.clone()); } catch (e) { }
      try { const r = await fetch(SRC.url); if (!r.ok) throw new Error('HTTP ' + r.status); const t = await r.text(); const x = await read(new Response(t)); if (C) C.put(SRC.url, new Response(t, { headers: { 'x-t': String(Date.now()) } })).catch(() => { }); return cat = x; }
      catch (e) { if (old) return cat = await read(old); throw e; }
    })().finally(() => { catBusy = null; });
  }
  let catTry = 0;
  const wantCat = () => { if (cat || catBusy || Date.now() - catTry < 6e4 || !P().some(p => p.ean)) return; catTry = Date.now(); loadCat().then(() => (ctx.softRender || render)()).catch(() => { }); };
  const online = p => { const r = p.ean && cat && cat.by.get(p.ean); return r ? { name: r[1], p: r[2], list: r[3], size: r[4] ? 1 : p.size || 1, unit: r[4] ? 'kg' : p.unit || 'un', kg: !!r[4], d: cat.d.slice(0, 10) } : null; };
  const byName = (a, b) => a.name.localeCompare(b.name, 'es');
  const cats = () => [...new Set(P().map(p => p.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));

  /* ---------- vistas ---------- */
  const pill = (act, k, on, label) => `<button class="cpill ${on ? 'on' : ''}" data-cmp="${act}" data-k="${esc(k)}">${label}</button>`;
  const emptyBox = (icon, t, btn) => `<div class="empty"><div class="ei">${icon}</div><h3>${t}</h3>${btn || ''}</div>`;

  function vStock() {
    const all = [...P()].sort(byName), cs = cats(), f = cs.includes(st().cat) ? st().cat : '';
    const from = `<div class="cfrom" aria-label="Agregar desde una tienda">${ctx.precios.stores().map(m => `<button data-cmp="from" data-k="${esc(m.id)}" aria-label="Agregar desde ${esc(m.name)}">${m.logo}</button>`).join('')}<button class="cmore" data-prc="pick-m" aria-label="Agregar o quitar supermercados">＋</button></div>`;
    const bar = '<div class="cload"><button class="btn sec sm" data-cmp="ticket">🧾 Cargar ticket</button><button class="btn sec sm" data-cmp="say">🎤 Dictar</button><button class="btn sec sm" data-cmp="paste">📋 Pegar lista</button></div>';
    if (!all.length) return from + bar + emptyBox('🧺', 'Todavía no hay productos', '<button class="btn" data-cmp="new">Agregar</button>');
    const list = all.filter(p => !f || p.cat === f), groups = [...new Set(list.map(p => p.cat || ''))].sort((a, b) => !a - !b || a.localeCompare(b, 'es'));
    return from + bar + `<div class="csrow"><input type="text" class="csearch" data-cmpq placeholder="Buscar" aria-label="Buscar producto" value="${esc(sq)}"><button class="cdelm ${delM ? 'on' : ''}" data-cmp="del-mode" aria-pressed="${delM}" aria-label="Eliminar productos">${delM ? 'Listo' : '🗑️'}</button></div>` +
      (cs.length ? `<div class="cpills">${pill('cat', '', !f, 'Todo')}${cs.map(c => pill('cat', c, f === c, esc(c))).join('')}</div>` : '') +
      groups.map(g => `<section class="cgrp ${list.some(p => (p.cat || '') === g && norm(p.name).includes(norm(sq))) ? '' : 'hid'}">${cs.length ? `<div class="sec-t">${esc(g || 'Sin sector')}</div>` : ''}${list.filter(p => (p.cat || '') === g).map(stockRow).join('')}</section>`).join('');
  }
  // − y ＋: el número cambia en el acto y los toques seguidos se guardan juntos, sin esperar al servidor
  const pend = new Map(); let pendT = 0;
  const qtyOf = p => r3(Math.max(0, (p.qty || 0) + (pend.get(p.id) || 0)));
  function flush() { clearTimeout(pendT); const ops = [...pend].filter(([id, d]) => d && prod(id)).map(([id, d]) => ['inc', 'prods', id, 'qty', d]); pend.clear(); if (ops.length) commit(ops); }
  function tap(b, d) {
    const p = prod(b.dataset.id); if (!p) return; const q = qtyOf(p); if (d < 0 && !(q > 0)) return; pend.set(p.id, r3((pend.get(p.id) || 0) + (d < 0 ? -Math.min(1, q) : 1))); clearTimeout(pendT); pendT = setTimeout(flush, 700);
    const box = b.closest('.cstep'), now = qtyOf(p); if (box) { if (q > 0 && now > 0) box.querySelector('b').textContent = n2(now); else box.innerHTML = stepIn(p); }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); }); window.addEventListener('pagehide', flush);
  const stepIn = p => { const q = qtyOf(p); return `${q > 0 ? `<button data-cmp="less" data-id="${esc(p.id)}" aria-label="Usé uno">−</button>` : bin(p)}<b>${n2(q)}</b><button data-cmp="more" data-id="${esc(p.id)}" aria-label="Sumar uno">＋</button>`; };
  let sq = '', delM = false, undo = null;   // lo buscado, modo eliminar y lo último eliminado
  const bin = p => `<button class="cbin" data-cmp="kill" data-id="${esc(p.id)}" aria-label="Eliminar ${esc(p.name)}">🗑️</button>`;
  // Se elimina en el momento, con Deshacer: así no hay que confirmar uno por uno
  function kill(id) {
    flush(); const p = prod(id); if (!p) return; const old = JSON.parse(JSON.stringify(p)); commit([['del', 'prods', id]]);
    if (undo) { clearTimeout(undo.t); undo.el.remove(); } const el = document.createElement('div'); el.className = 'cundo'; el.setAttribute('role', 'status'); el.innerHTML = `<span>${esc(p.name)} eliminado</span><button type="button">Deshacer</button>`;
    const off = () => { clearTimeout(undo && undo.t); el.remove(); undo = null; }; el.querySelector('button').addEventListener('click', () => { commit([['set', 'prods', old]]); off(); }); document.body.appendChild(el); undo = { el, t: setTimeout(off, 6000) };
  }
  function stockRow(p) {
    const lack = need(p) > 0;
    const ctl = delM ? bin(p) : p.mode === 'lvl'
      ? `<div class="clvl" role="group" aria-label="Cuánto queda">${['No hay', 'Poco', 'Hay'].map((t, i) => `<button class="${(p.lvl ?? 2) === i ? 'on l' + i : ''}" data-cmp="lvl" data-id="${esc(p.id)}" data-k="${i}">${t}</button>`).join('')}</div>`
      : `<div class="cstep">${stepIn(p)}</div>`;
    return `<div class="crow ${lack ? 'lack' : ''} ${norm(p.name).includes(norm(sq)) ? '' : 'hid'}" data-n="${esc(norm(p.name))}">${ctx.precios.photo(p)}<button class="cname" data-cmp="edit" data-id="${esc(p.id)}"><b>${esc(p.name)}</b>${!has1(p) && homeTxt(p) ? `<small class="ok">${homeTxt(p)}</small>` : p.place ? `<small>${esc(placeName(p.place))}</small>` : ''}</button>${ctl}</div>`;
  }

  const listFor = pl => P().filter(p => missing(p) && (pl === '*' || (pl === '-' ? !seesP(p.place) : p.place === pl))).sort(byName);
  const estOf = p => { const l = lastPaid(p, B()); return l ? l.p * (p.mode === 'lvl' ? 1 : need(p) || 1) : 0; };
  function nextVisit(pl) {
    if (!pl.every) return ''; const l = B().filter(b => b.place === pl.id).map(b => b.date).sort().pop(); if (!l) return '';
    const d = new Date(l + 'T12:00:00'); d.setDate(d.getDate() + pl.every); const s = d.toISOString().slice(0, 10);
    return s <= today() ? 'Ya toca ir' : 'Toca el ' + dm(s);
  }
  const curPlace = () => { const k = st().pl || '*'; return k === '*' || k === '-' || seesP(k) ? k : '*'; };
  function vFalta() {
    wantCat();
    const pl = curPlace(), list = listFor(pl);
    const est = list.reduce((s, p) => s + estOf(p), 0), noPrice = list.filter(p => !estOf(p)).length;
    const opts = [['*', 'Todo'], ...mineP().map(p => [p.id, esc(p.name)])]; if (P().some(p => missing(p) && !seesP(p.place))) opts.push(['-', 'Sin lugar']);
    const pp = places().find(p => p.id === pl), nv = pp ? nextVisit(pp) : '';
    return `<div class="cpills">${opts.map(([k, l]) => { const c = listFor(k).length; return pill('place', k, pl === k, l + (c ? ` <i>${c}</i>` : '')); }).join('')}<button class="cpill cadd" data-cmp="places" aria-label="Agregar o quitar supermercados">＋ Súper</button></div>
      <div class="card hero chero"><div><div class="mut">Para comprar</div><div class="big">${list.length}</div></div>${est ? `<div><div class="mut">Costo aprox.</div><div class="big">${fmt(est)}</div>${noPrice ? `<div class="mut">${noPrice} sin precio</div>` : ''}</div>` : ''}${nv ? `<div class="cwhen">${nv}</div>` : ''}</div>
      <form class="cquick" data-cmpf="want"><input type="text" name="w" placeholder="Anotar algo más" aria-label="Anotar algo más" autocomplete="off"><button type="button" class="btn sec" data-cmp="say-want" aria-label="Dictar">🎤</button><button class="btn" aria-label="Anotar">＋</button></form>` +
      (list.length ? '<div class="cgrid">' : '') + (list.map(p => { const l = lastPaid(p, B()), q = need(p), on1 = online(p), co = on1 && compare(on1.p, on1.size, on1.unit, l); return `<button class="crow" data-cmp="edit" data-id="${esc(p.id)}">${ctx.precios.photo(p)}<span class="cname"><b>${esc(p.name)}</b><small>${[p.brand ? esc(p.brand) : '', p.mode !== 'lvl' && q > 0 ? n2(q) : '', pl === '*' ? esc(placeName(p.place)) : ''].filter(Boolean).join(' · ')}</small>${on1 ? `<small class="con ${co && co.pct < 0 ? 'ok' : co && co.pct > 0 ? 'bad' : ''}">${SRC.name} ${fmt(on1.p)}${on1.kg ? '/kg' : ''}${co && co.pct ? ` · ${co.pct < 0 ? 'baja' : 'sube'} ${Math.abs(co.pct)}%` : ''}${on1.list ? ' · oferta' : ''}</small>` : ''}</span>${l ? `<span class="cpr"><b>${fmt(l.p)}</b><small>${dm(l.d)}${perU(p, l)}</small></span>` : ''}</button>`; }).join('') || emptyBox('🎉', 'No falta nada')) + (list.length ? '</div>' : '') +
      (list.length ? `<button class="btn wide cbuy" data-cmp="golist" data-k="${esc(pl)}">${pp ? `📝 Lista para ${esc(pp.name)}` : '📝 Elegir tienda y armar la lista'}</button>` : '') +
      `<div class="cbtns cfoot"><button class="btn sec" data-cmp="buy">Registrar compra</button>${B().length ? `<button class="btn sec" data-cmp="t" data-k="compras">Compras hechas (${B().length})</button>` : ''}</div>`;
  }
  function vCompras() {
    const L = [...B()].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
    const back = '<div class="mkhead"><button class="mkback" data-cmp="t" data-k="falta" aria-label="Volver a Para comprar">←</button><h3 class="chh">Compras hechas</h3></div>';
    if (!L.length) return back + emptyBox('🧾', 'Todavía no hay compras', '<button class="btn" data-cmp="buy">Registrar compra</button>');
    let m = ''; const MN = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    return back + L.map(b => { const k = b.date.slice(0, 7), h = k !== m ? `<div class="sec-t">${MN[+k.slice(5) - 1]} ${k.slice(0, 4)}</div>` : ''; m = k; const lost = b.var && !linked(b).length;
      return h + `<button class="crow" data-cmp="buy-edit" data-id="${esc(b.id)}"><span class="lf">🛒</span><span class="cname"><b>${esc(placeName(b.place) || 'Compra')}</b><small>${dm(b.date)} · ${b.lines.length} ${b.lines.length === 1 ? 'producto' : 'productos'}${!b.var || lost ? ' · sin gasto' : ''}</small></span><b class="lr">${fmt(buyTotal(b))}</b></button>`; }).join('');
  }
  // Categorías de cada módulo: para sumar una nueva, agregarla acá y en view(). "compras" (lo ya comprado) se abre desde Falta y no ocupa lugar.
  // El orden y las apagadas son de cada usuario: settings.ctabs[usuario] = { c: { ord, off }, m: { ord } }, con copia en el celular
  const TABS = [['falta', '📝', 'Para comprar'], ['stock', '📦', 'Stock'], ['precios', '🏷️', 'Precios'], ['ajustes', '⚙️', 'Ajustes']], MTABS = [['semana', '📅', 'Semana'], ['platos', '🍲', 'Platos'], ['falta', '🛒', 'Para comprar']];
  const me = () => String(ctx.email() || 'yo').replace(/[^\w@-]/g, '_'), prefs = k => (((S().ctabs || {})[me()] || ui.ctabs || {})[k]) || {};
  function setPrefs(k, o) { const all = { ...((S().ctabs || {})[me()] || ui.ctabs || {}) }; all[k] = { ...(all[k] || {}), ...o }; ui.ctabs = all; setUI(); if (ctx.can('e')) { S().ctabs = { ...(S().ctabs || {}), [me()]: all }; ctx.backend().saveSettings(); } }
  const sorted = (T, k) => { const O = prefs(k).ord || [], at = t => { const i = O.indexOf(t[0]); return i < 0 ? 99 : i; }; return T.map((t, i) => [at(t), i, t]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]); };
  const allTabs = () => sorted(TABS.filter(t => t[0] !== 'ajustes' || ctx.can('e')), 'c'), tabsOk = () => { const off = prefs('c').off || [], T = allTabs().filter(t => t[0] === 'ajustes' || !off.includes(t[0])); return T.length ? T : allTabs(); };
  const tabNow = () => st().t === 'compras' || tabsOk().some(t => t[0] === st().t) ? st().t : (tabsOk().find(t => t[0] !== 'ajustes') || tabsOk()[0])[0], mTab = () => MTABS.some(t => t[0] === st().mt) ? st().mt : sorted(MTABS, 'm')[0][0];
  const nav = mod => (mod === 'menu' ? sorted(MTABS, 'm') : tabsOk()).map(([k, i, l]) => `<button class="tab ctab ${(mod === 'menu' ? mTab() : tabNow() === 'compras' ? 'falta' : tabNow()) === k ? 'on' : ''}" data-cmp="${mod === 'menu' ? 'mt' : 't'}" data-k="${k}"><span class="ti">${i}</span><span class="tl">${l}</span></button>`).join('');
  const vAjustes = () => `<div class="sec-t">Categorías</div><p class="mut csub">Mantené apretado para cambiar el orden.</p><div class="ctrows">${allTabs().map(([k, i, l]) => `<div class="ctrow" data-tk="${k}"><i>⠿</i><span>${i}</span><b>${l}</b>${k === 'ajustes' ? '' : `<button class="csw ${(prefs('c').off || []).includes(k) ? '' : 'on'}" role="switch" aria-checked="${!(prefs('c').off || []).includes(k)}" aria-label="Mostrar ${l}" data-cmp="tab-sw" data-k="${k}"></button>`}</div>`).join('')}</div>` +
    ctx.precios.admin() + '';
  function view(mod) {
    const t = mod === 'menu' ? 'm-' + mTab() : tabNow(); ctx.precios.warm();
    return `<div class="cmp ${['c', 'e', 'd'].filter(a => !ctx.can(a)).map(a => 'n' + a).join(' ')}">${{ stock: vStock, falta: vFalta, compras: vCompras, precios: ctx.precios.view, ajustes: vAjustes, 'm-semana': vMenu, 'm-platos': vPlatos, 'm-falta': vMenuBuy }[t]()}${['stock', 'compras', 'm-platos'].includes(t) ? `<button class="fab" data-cmp="${{ stock: 'new', compras: 'buy', 'm-platos': 'dish' }[t]}" aria-label="Agregar">＋</button>` : ''}</div>`;
  }

  /* ---------- menú ---------- */
  const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'], MEALS = [['de', 'Desayuno'], ['al', 'Almuerzo'], ['me', 'Merienda'], ['ce', 'Cena']];
  const week = () => M().find(x => x.id === 'semana') || {}, dishes = () => M().filter(x => x.id !== 'semana' && x.name).sort(byName);
  const dishOf = t => t && dishes().find(d => norm(d.name) === norm(t)), dayOf = i => (week().days || {})[i] || {};
  const outOf = p => !has1(p) && !atHome(p).length;
  const lacks = i => [...new Set(MEALS.map(([k]) => dishOf(dayOf(i)[k])).filter(Boolean).flatMap(d => d.prods || []))].map(prod).filter(p => p && outOf(p));
  const badTreat = i => !dayOf(i).ok && MEALS.some(([k]) => (dishOf(dayOf(i)[k]) || {}).treat);
  function vMenu() {
    const now = (new Date().getDay() + 6) % 7;
    const card = i => { const d = dayOf(i), h = i === now, bad = badTreat(i);
      return `<button class="cday ${h ? 'hero now' : ''}" data-cmp="day" data-k="${i}"><span class="cdh"><b>${h ? 'Hoy · ' : ''}${DAYS[i]}</b>${d.ok ? '<i class="ctr">Permitido</i>' : bad ? '<i class="ctr off">No es día permitido</i>' : ''}</span>${MEALS.map(([k, l]) => d[k] ? `<span class="cml"><small>${l}</small><span>${esc(d[k])}${(dishOf(d[k]) || {}).treat ? ' 🍟' : ''}</span></span>` : '').join('') || '<span class="cml"><small>Sin planear</small></span>'}</button>`; };
    return DAYS.map((_, k) => card((now + k) % 7)).join('');
  }
  const vPlatos = () => dishes().length ? `<div class="cgrid">${dishes().map(d => `<button class="crow" data-cmp="dish" data-id="${esc(d.id)}"><span class="cname"><b>${esc(d.name)}${d.treat ? ' 🍟' : ''}</b><small>${esc((d.prods || []).map(id => (prod(id) || {}).name).filter(Boolean).join(', '))}</small></span></button>`).join('')}</div>` : emptyBox('🍲', 'Todavía no hay platos', '<button class="btn" data-cmp="dish">Agregar plato</button>');
  // Lo que llevan los platos de la semana: cada producto se suma o se saca de Falta con un toque
  function vMenuBuy() {
    const ps = [...new Set(DAYS.flatMap((_, i) => MEALS.map(([k]) => dishOf(dayOf(i)[k])).filter(Boolean).flatMap(d => d.prods || [])))].map(prod).filter(Boolean).sort(byName), L = ps.filter(p => outOf(p) && !missing(p));
    if (!ps.length) return emptyBox('🛒', 'Los platos de esta semana no tienen productos cargados', '<button class="btn" data-cmp="mt" data-k="platos">Ver platos</button>');
    return (L.length ? `<button class="btn wide cmt" data-cmp="menu-want">Anotar para comprar lo que no hay (${L.length})</button>` : '') + `<div class="cgrid">${ps.map(p => { const on = missing(p), fix = need(p) > 0; return `<button class="crow ctick ${on ? 'on' : ''}" data-cmp="want" data-id="${esc(p.id)}" aria-pressed="${on}"><i class="cbox">${on ? '✓' : ''}</i>${ctx.precios.photo(p)}<span class="cname"><b>${esc(p.name)}</b><small>${on ? fix ? 'Para comprar, no queda' : 'Para comprar' : outOf(p) ? 'No hay' : 'Hay en casa'}</small></span></button>`; }).join('')}</div>`;
  }
  function dayModal(i) {
    const d = dayOf(i), ds = dishes();
    openModal({
      title: DAYS[i], body: sw('ok', !!d.ok, 'Día permitido') + MEALS.map(([k, l]) => fld(l, `<input type="text" name="${k}" value="${esc(d[k] || '')}" list="cmp-dish" autocomplete="off">`)).join('') + `<datalist id="cmp-dish">${ds.map(x => `<option value="${esc(x.name)}">`).join('')}</datalist>`,
      actions: [{
        label: 'Guardar', fn: el => {
          const n = { ok: gb(el, 'ok') }; MEALS.forEach(([k]) => { n[k] = gv(el, k).trim(); });
          const fresh = [...new Map(MEALS.map(([k]) => n[k]).filter(t => t && !dishOf(t)).map(t => [norm(t), t])).values()];
          commit([['set', 'menu', { id: 'semana', days: { ...(week().days || {}), [i]: n } }], ...fresh.map(name => ['set', 'menu', { id: uid(), name, treat: false, prods: [] }])]);
        }
      }]
    });
  }
  function dishModal(id) {
    const old = M().find(x => x.id === id), ps = [...P()].sort(byName);
    openModal({
      title: old ? 'Plato' : 'Nuevo plato', body: fld('Nombre', inp('name', old ? old.name : '')) + sw('treat', !!(old && old.treat), 'Es un permitido') + (ps.length ? fld('Qué lleva', chips('prods', ps.map(p => [p.id, esc(p.name)]), (old && old.prods) || [], true)) : ''),
      actions: [old && { label: 'Borrar', cls: 'danger', fn: () => ask(old.name, '', () => commit([['del', 'menu', id]])) }, {
        label: 'Guardar', fn: el => {
          const name = gv(el, 'name').trim(); if (!name) { toast('Poné un nombre'); return false; }
          if (dishes().some(d => d.id !== id && norm(d.name) === norm(name))) { toast('Ya existe ese plato'); return false; }
          const days = {}; let ren = false; if (old && norm(old.name) !== norm(name)) Object.entries(week().days || {}).forEach(([i, d]) => { days[i] = { ...d }; MEALS.forEach(([k]) => { if (norm(d[k]) === norm(old.name)) { days[i][k] = name; ren = true; } }); });
          commit([['set', 'menu', { id: old ? id : uid(), name, treat: gb(el, 'treat'), prods: ps.length ? gc(el, 'prods') : (old && old.prods) || [] }], ...(ren ? [['set', 'menu', { id: 'semana', days }]] : [])]);
        }
      }].filter(Boolean)
    });
  }

  /* ---------- producto ---------- */
  const unitSel = (name, v) => `<select name="${name}" class="csel" aria-label="Unidad">${[['un', 'unidades'], ['g', 'gramos'], ['kg', 'kilos'], ['ml', 'ml'], ['l', 'litros']].map(([k, l]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const more = (label, body, open) => `<details class="cmore"${open ? ' open' : ''}><summary>${label}</summary><div>${body}</div></details>`;
  function prodModal(id) {
    const old = prod(id), it = old || { id: uid(), name: '', cat: st().cat || '', place: '', mode: 'n', qty: '', min: 1, size: 1, unit: 'un' }; let ean = it.ean || ''; const l = old && lastPaid(old, B()), hist = old ? B().flatMap(b => b.lines.filter(x => x.pid === old.id && x.p > 0).map(x => ({ d: b.date, pl: b.place, p: x.p }))).sort((a, b) => a.d < b.d ? 1 : -1).slice(0, 6) : [];
    openModal({
      title: old ? 'Producto' : 'Nuevo producto',
      body: fld('Nombre', inp('name', it.name)) + `<div class="cq3"><label data-s="n">Tengo<input type="text" name="qty" inputmode="decimal" value="${String(old ? qtyOf(old) : it.qty).replace('.', ',')}" placeholder="0"></label><label>Tamaño<input type="text" name="z" value="${esc(fmtSize({ size: it.size || 1, unit: it.unit || 'un' }))}" placeholder="1 l, 500 g"></label><label>Precio<input type="text" name="p" inputmode="decimal" value="${l ? l.p.toLocaleString('es-AR', { maximumFractionDigits: 2 }) : ''}" placeholder="$"></label></div>` +
        `<div data-s="lvl">${fld('¿Cuánto queda?', chips('lvl', [['0', 'No hay'], ['1', 'Poco'], ['2', 'Hay']], String(it.lvl ?? 2)))}</div>` +
        (places().length ? fld('Tienda', chips('place', [...places().filter(p => seesP(p.id) || p.id === it.place).map(p => [p.id, esc(p.name)]), ['', 'Ninguna']], placeName(it.place) ? it.place : '')) : '') +
        more('Más datos', fld('Tipo', inp('type', old ? typeOf(it) : '', 'placeholder="Ej: yerba"'), 'Si hay otra marca del mismo tipo en casa, no aparece en Para comprar.') + fld('Sector', inp('cat', it.cat) + sugs('cat', cats())) + fld('¿Cómo lo medís?', chips('mode', [['n', 'Por cantidad'], ['lvl', 'A ojo']], it.mode)) +
          `<div data-on></div><div class="cquick"><input type="text" data-oq placeholder="Vincular con ${SRC.name}" aria-label="Buscar en ${SRC.name}" autocomplete="off"></div><div data-ol></div>` +
          (hist.length ? `<div class="sec-t">Precios pagados</div>` + hist.map(h => `<div class="kv"><span>${dm(h.d)}${placeName(h.pl) ? ' · ' + esc(placeName(h.pl)) : ''}</span><b>${fmt(h.p)}</b></div>`).join('') : ''), false),
      onOpen: el => { const sync = () => { const m = gc(el, 'mode'); el.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('hid', x.dataset.s !== m)); }; sync(); el.addEventListener('chip', sync);
        const on = el.querySelector('[data-on]'), oq = el.querySelector('[data-oq]'), ol = el.querySelector('[data-ol]'), rowH = (r, x) => `<button type="button" class="crow" data-ean="${esc(r[0])}"><span class="cname"><b>${esc(r[1])}</b>${r[3] ? '<small class="ok">Oferta</small>' : ''}</span><span class="cpr"><b>${fmt(r[2])}</b><small>${r[4] ? 'por kilo' : ''}${x || ''}</small></span></button>`;
        const paint = () => { const r = ean && cat && cat.by.get(ean); on.innerHTML = ean ? `<div class="ceq">${r ? rowH(r) : `<p class="mut">${cat ? 'Hoy no figura en la tienda.' : 'Cargando…'}</p>`}<button type="button" class="btn sec sm" data-un>Desvincular</button></div>` : ''; };
        const find = () => { ol.innerHTML = cat ? searchCat(cat.rows, oq.value).map(r => rowH(r)).join('') || (oq.value.trim() ? '<p class="mut">Sin resultados.</p>' : '') : ''; };
        oq.closest('details').addEventListener('toggle', e => { if (!e.target.open) return; paint(); if (!oq.value && !ean) oq.value = gv(el, 'name'); loadCat().then(() => { paint(); find(); }, () => { on.innerHTML = '<p class="mut">Los precios online no están disponibles ahora.</p>'; }); });
        oq.addEventListener('input', find); ol.addEventListener('click', e => { const b = e.target.closest('[data-ean]'); if (b) { ean = b.dataset.ean; oq.value = ''; ol.innerHTML = ''; paint(); } }); on.addEventListener('click', e => { if (e.target.closest('[data-un]')) { ean = ''; paint(); } });
      },
      actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, {
        label: 'Guardar', fn: el => {
          const name = gv(el, 'name').trim(); if (!name) { toast('Poné un nombre'); return false; }
          if (P().some(p => p.id !== it.id && norm(p.name) === norm(name))) { toast('Ya existe ese producto'); return false; }
          const mode = gc(el, 'mode') || 'n', z0 = { size: it.size || 1, unit: it.unit || 'un' }, { size, unit } = gv(el, 'z').trim() === fmtSize(z0) ? z0 : readSize(gv(el, 'z')), p = plata(gv(el, 'p'));
          const ty = gv(el, 'type').trim(), f = { name, type: ty && PLAIN(ty) !== typeOf({ name }) && !(old && !old.type && PLAIN(ty) === typeOf(old)) ? ty : '', brand: it.brand || '', mode, cat: gv(el, 'cat').trim(), place: places().length ? gc(el, 'place') : it.place || '', min: it.min ?? 1, size, unit, ean };
          if (mode === 'lvl') f.lvl = +(gc(el, 'lvl') || 2);
          if (p > 0 && (!l || p !== l.p)) f.last = { p, d: today(), size, unit };
          const qty = Math.max(0, plata(gv(el, 'qty')));
          if (!old) return commit([['set', 'prods', { id: it.id, ...f, qty }]]);
          const ops = [['upd', 'prods', it.id, f]], d = r3(qty - (old.qty || 0)); pend.delete(it.id); if (mode === 'n' && d) ops.push(['inc', 'prods', it.id, 'qty', d]);
          commit(ops);
        }
      }].filter(Boolean)
    });
  }
  // Carga rápida al stock en dos pasos: elegir (un toque suma uno) y revisar. Nada se guarda hasta Confirmar; lo elegido queda en ui.cmp.draft por si se cierra la ventana
  function addModal(sid) {
    if (!ctx.precios.stores().length) { ctx.precios.pick(); return; }
    const X = ctx.precios, ST = X.stores(), D = new Map(Array.isArray(st().draft) ? st().draft : []); let m = ST.find(x => x.id === (sid || st().qs)) || ST[0], top = '', sub = '', n = 40, open = '', R = [], el, prev = false;
    const keyOf = r => r.ean || norm(r.name), keep = () => { ui.cmp = { ...st(), draft: [...D] }; setUI(); };
    const inStock = r => { const k = norm(r.name); return (r.pid && prod(r.pid)) || P().find(p => (r.ean && p.ean === r.ean) || norm(p.name) === k || (p.alias || []).includes(k)); };
    const foot = () => { const [a, b] = el.querySelectorAll('.sh-f .btn'); a.classList.toggle('hid', !prev); b.textContent = prev ? 'Confirmar' : D.size ? `Listo · ${D.size}` : 'Listo'; };
    const bump = (r, d) => { const k = keyOf(r), x = D.get(k), q = r3((x ? x.q : 0) + d); if (q > 0) D.set(k, x ? { ...x, q } : { ...r, q, sid: m ? m.id : '' }); else D.delete(k); keep(); foot(); };
    const step = q => q ? `<button type="button" data-dec aria-label="Restar uno">−</button><b>${n2(q)}</b><button type="button" data-inc aria-label="Sumar uno">＋</button>` : '<button type="button" data-inc class="cplus" aria-label="Agregar">＋</button>';
    const rowIn = r => { const p = inStock(r), l = p && lastPaid(p, B()), pr = r.p || (l && l.p), h = p && has1(p) ? 'En casa' + (p.mode === 'lvl' ? '' : ': ' + n2(p.qty)) : homeTxt(p || { name: r.name }); return `<div class="cadd1" data-hit>${r.photo}<span class="cnm"><b>${esc(r.name)}</b><small>${pr ? fmt(pr) : esc(r.note || '')}</small>${h ? `<small class="ok">${h}</small>` : ''}</span><div class="cstep">${step((D.get(keyOf(r)) || {}).q)}</div></div>`; };
    const pills = () => { const C = m ? X.catsFor(m.id, top) : { tops: [], subs: [] }, b = (a, k, on, t) => `<button type="button" class="cpill ${on ? 'on' : ''}" data-${a}="${esc(k)}">${t}</button>`; el.querySelector('[data-cats]').innerHTML = C.tops.length ? `<div class="cpills">${b('top', '', !top, 'Todo')}${C.tops.map(([k, t]) => b('top', k, top === k, t)).join('')}</div>${C.subs.length > 1 ? `<div class="cpills mksub">${C.subs.map(k => b('sub', k, sub === k, esc(k))).join('')}</div>` : ''}` : ''; };
    const list = same => {
      const dl = el.querySelector('[data-pl]'), t = el.querySelector('[name=pn]').value.trim(), s = m ? X.search(m.id, t, n, top, sub) : { rows: [], total: 0 }, w = norm(t).split(' ').filter(Boolean), pid = m && (places().find(p => p.id === m.id || p.src === m.id) || {}).id, has = new Set(s.rows.map(r => norm(r.name))), eans = new Set(s.rows.map(r => r.ean).filter(Boolean));
      // También lo que ya está en casa y no figura en ninguna lista, y lo escrito a mano
      const own = P().filter(p => (!top || p.cat === top) && !sub && (w.length ? w.every(x => norm(p.name).includes(x)) : !s.busy && !!pid && p.place === pid && !p.ean) && !has.has(norm(p.name)) && !eans.has(p.ean)).sort(byName).slice(0, 40).map(p => ({ pid: p.id, name: p.name, ean: p.ean || '', cat: p.cat, size: p.size || 1, unit: p.unit || 'un', photo: X.photo(p) }));
      const hand = w.length ? [...D.values()].filter(x => x.hand && w.every(y => norm(x.name).includes(y)) && !has.has(norm(x.name)) && !own.some(o => norm(o.name) === norm(x.name))) : [], y = dl.scrollTop;
      R = [...hand, ...own, ...s.rows];
      dl.innerHTML = R.map((r, i) => `<div data-n="${i}">${rowIn(r)}</div>`).join('') + (s.busy ? '<p class="mut">Cargando la lista…</p>' : !R.length && !t ? '<p class="mut">Escribí el producto para agregarlo.</p>' : '') + (t && !R.some(r => norm(r.name) === norm(t)) ? `<button type="button" class="cnew" data-new>＋ Agregar “${esc(t)}” como nuevo</button>` : ''); dl.dataset.more = s.total > s.rows.length ? 1 : ''; dl.scrollTop = same ? y : 0;
    };
    // Vista previa: un renglón por producto, sin − ni ＋
    const preIn = (x, k) => `<div class="cadd1">${x.photo}<span class="cnm"><b>${esc(x.name)}</b><small>${n2(x.q)} × ${esc(fmtSize({ size: x.size || 1, unit: x.unit || 'un' })) || 'unidad'}${x.p ? ` · ${fmt(x.p)}` : ''}</small></span><button type="button" class="btn sec sm" data-ed aria-expanded="${open === k}">${open === k ? 'Listo' : 'Editar'}</button></div>` +
      (open === k ? `<div class="cq3"><label>Cantidad<input type="text" data-f="q" inputmode="decimal" value="${String(x.q).replace('.', ',')}"></label><label>Tamaño<input type="text" data-f="z" placeholder="1 l, 500 g" value="${esc(fmtSize({ size: x.size || 1, unit: x.unit || 'un' }))}"></label><label>Precio<input type="text" data-f="p" inputmode="decimal" placeholder="$" value="${x.p ? Math.round(x.p).toLocaleString('es-AR') : ''}"></label></div><button type="button" class="cquit" data-quit>🗑️ Quitar</button>` : '');
    const preview = () => { el.querySelector('[data-prev]').innerHTML = [...D].map(([k, x]) => `<div data-k="${esc(k)}">${preIn(x, k)}</div>`).join(''); };
    const go = v => { prev = v; open = ''; el.querySelector('.sheet').classList.toggle('cprev', v); el.querySelector('h2').textContent = v ? `Revisá y confirmá (${D.size})` : 'Agregar al stock'; if (v) { preview(); el.querySelector('[data-prev]').scrollTop = 0; } else list(true); foot(); };
    const save = () => {
      const ops = [], pl = new Map(), placeOf = id => { if (!id) return ''; if (!pl.has(id)) pl.set(id, X.placeOf(id)); return pl.get(id); };
      D.forEach(x => {
        const z = { size: x.size || 1, unit: x.unit || 'un' }, last = x.p ? { last: { p: x.p, d: today(), ...z } } : {}, p = inStock(x);
        if (!p) { ops.push(['set', 'prods', { id: uid(), name: x.name, brand: x.brand || '', mode: 'n', qty: x.q, min: 1, cat: x.cat || '', place: placeOf(x.sid), ...z, ean: x.ean || '', ...last }]); return; }
        ops.push(['upd', 'prods', p.id, { want: false, ...(p.mode === 'lvl' ? { lvl: 2 } : {}), ...(x.ean && !p.ean ? { ean: x.ean } : {}), ...(x.ze ? z : {}), ...(x.pe || !lastPaid(p, B()) ? last : {}), ...(placeName(p.place) ? {} : { place: placeOf(x.sid) }) }]); if (p.mode !== 'lvl') ops.push(['inc', 'prods', p.id, 'qty', x.q]);
      });
      for (let i = 0; i < ops.length; i += 400) commit(ops.slice(i, i + 400)); toast(`${D.size} ${D.size === 1 ? 'producto cargado' : 'productos cargados'}`); D.clear(); keep();
    };
    const all = () => { n = 40; pills(); list(); }, wait = () => { if (!m) return; const id = m.id; X.ready(id).then(() => { if (el.isConnected && m.id === id && !prev) all(); }); };
    openModal({
      title: 'Agregar al stock',
      body: `<div class="cfrom" data-st>${ST.map(x => `<button type="button" data-sid="${esc(x.id)}" class="${m && x.id === m.id ? 'on' : ''}" aria-label="${esc(x.name)}">${x.logo}</button>`).join('')}</div><input type="text" name="pn" class="csearch" placeholder="🔍 Buscar" aria-label="Buscar producto" autocomplete="off"><div data-cats></div><div class="cdrop" data-pl></div><div class="cdrop" data-prev></div>`,
      onOpen: x => {
        el = x; el.querySelector('.sheet').classList.add('ctall'); const i = el.querySelector('[name=pn]'), dl = el.querySelector('[data-pl]'), pv = el.querySelector('[data-prev]'); let deb = 0;
        el.querySelector('[data-st]').addEventListener('click', e => { const b = e.target.closest('[data-sid]'); if (!b) return; m = ST.find(y => y.id === b.dataset.sid); top = sub = ''; ui.cmp = { ...st(), qs: m.id }; setUI(); el.querySelectorAll('[data-sid]').forEach(y => y.classList.toggle('on', y === b)); all(); wait(); });
        el.querySelector('[data-cats]').addEventListener('click', e => { const b = e.target.closest('.cpill'); if (!b) return; const x0 = b.parentElement.scrollLeft, isTop = b.dataset.top !== undefined; if (isTop) { top = b.dataset.top; sub = ''; } else sub = sub === b.dataset.sub ? '' : b.dataset.sub; all(); const bar = el.querySelectorAll('[data-cats] .cpills')[isTop ? 0 : 1]; if (bar) bar.scrollLeft = x0; });
        i.addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(() => { n = 40; list(); }, 200); });
        dl.addEventListener('scroll', () => { if (dl.dataset.more && dl.scrollTop + dl.clientHeight > dl.scrollHeight - 300) { n += 40; list(true); } });
        dl.addEventListener('click', e => {
          if (e.target.closest('[data-new]')) { const r = { name: i.value.trim(), hand: 1, size: 1, unit: 'un', photo: X.photo({ name: '' }) }; bump(r, 1); list(); return; }
          const w = e.target.closest('[data-n]'); if (!w) return; const r = R[+w.dataset.n], b = w.querySelector('.cstep'), q0 = (D.get(keyOf(r)) || {}).q || 0, inc = e.target.closest('[data-inc]'), dec = e.target.closest('[data-dec]');
          if (!inc && !dec && q0) return;   // ya elegido: solo valen los botones
          bump(r, dec ? -Math.min(1, q0) : 1); const q = (D.get(keyOf(r)) || {}).q || 0; if (q0 && q) b.querySelector('b').textContent = n2(q); else b.innerHTML = step(q);
        });
        const paint = k => { const w = [...pv.children].find(y => y.dataset.k === k); if (w && D.has(k)) w.innerHTML = preIn(D.get(k), k); };
        pv.addEventListener('click', e => {
          const w = e.target.closest('[data-k]'); if (!w) return; const k = w.dataset.k;
          if (e.target.closest('[data-quit]')) { D.delete(k); keep(); open = ''; if (D.size) { w.remove(); el.querySelector('h2').textContent = `Revisá y confirmá (${D.size})`; } else go(false); }
          else if (e.target.closest('[data-ed]')) { const o = open; open = o === k ? '' : k; if (o && o !== k) paint(o); paint(k); }
        });
        pv.addEventListener('input', e => {
          const f = e.target.closest('[data-f]'); if (!f) return; const k = f.closest('[data-k]').dataset.k, x = { ...D.get(k) }, v = f.value.trim(), num = plata(v);
          if (f.dataset.f === 'q') { if (num > 0) x.q = r3(num); } else if (f.dataset.f === 'p') { x.p = Math.max(0, num); x.pe = 1; } else if (v) { Object.assign(x, readSize(v)); x.ze = 1; }
          D.set(k, x); keep();
        });
        pv.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-f]')) { e.preventDefault(); const k = open; open = ''; paint(k); } });
        if (sid) { ui.cmp = { ...st(), qs: sid }; setUI(); } all(); wait(); foot(); X.rest().then(() => { if (el.isConnected && !prev) { pills(); list(true); } });
      },
      actions: [{ label: 'Volver', cls: 'sec hid', fn: () => { go(false); return false; } }, { label: 'Listo', fn: () => { if (!prev) { if (D.size) { go(true); return false; } return true; } save(); return true; } }]
    });
  }
  // app.js cierra la ventana después de cada acción: la siguiente se abre en el próximo turno
  const later = fn => { setTimeout(fn, 0); };
  function ask(what, sub, fn) { later(() => openModal({ title: '¿Borrar?', body: `<p>Se borra “${esc(what)}”. ${sub || ''}</p>`, actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Borrar', cls: 'danger', fn }] })); }

  // Stock por voz: lo nuevo se agrega y lo que ya estaba queda con la cantidad dictada
  const talk = o => openDictado({ esc, fmt, toast, match: x => ctx.precios.guess(x), loaded: () => ctx.precios.rest(), ...o });
  const sayStock = () => talk({
    title: 'Dictar el stock', label: 'Cargar al stock', ok: L => {
      const ops = [], seen = new Map();
      L.forEach(x => {
        const k = norm(x.name), pr = x.p || x.lp || 0, last = pr ? { last: { p: pr, d: today(), size: x.size, unit: x.unit } } : {}; if (seen.has(k)) { const o = seen.get(k); o.qty = r3((o.qty || 0) + x.q); return; }
        const p = (x.pid && prod(x.pid)) || P().find(y => (x.ean && y.ean === x.ean) || norm(y.name) === k || (y.alias || []).includes(k)); if (p && x.unit === 'un' && x.size === 1 && last.last) Object.assign(last.last, { size: p.size || 1, unit: p.unit || 'un' });
        if (p) { const f = p.mode === 'lvl' ? { lvl: 2, want: false, ...last } : { qty: x.q, want: false, ...last }; seen.set(k, f); ops.push(['upd', 'prods', p.id, f]); }
        else { const o = { id: uid(), name: x.name, mode: 'n', qty: x.q, min: 1, cat: x.cat || '', brand: x.brand || '', ean: x.ean || '', place: x.sid ? ctx.precios.placeOf(x.sid) : '', size: x.size, unit: x.unit, ...last }; seen.set(k, o); ops.push(['set', 'prods', o]); }
      });
      for (let i = 0; i < ops.length; i += 400) commit(ops.slice(i, i + 400)); toast(`${ops.length} cargados`);
    }
  });
  function pasteModal() {
    openModal({
      title: 'Pegar una lista',
      body: fld('Un producto por renglón', '<textarea name="t" rows="8" placeholder="Arroz; 2; 1; Cocina"></textarea>', 'Nombre; cuánto hay; mínimo; sector; lugar; precio. Solo el nombre es obligatorio.') + '<div class="mut" data-r></div>',
      onOpen: el => el.querySelector('textarea').addEventListener('input', e => { const L = fresh(e.target.value); el.querySelector('[data-r]').textContent = L.length ? `${L.length} para agregar` : ''; }),
      actions: [{
        label: 'Agregar', fn: el => {
          const L = fresh(gv(el, 't')); if (!L.length) { toast('No hay productos nuevos'); return false; }
          const pls = [...places()]; let np = false;
          const ops = L.map(x => {
            let pl = ''; if (x.place) { let f = pls.find(p => norm(p.name) === norm(x.place)); if (!f) { f = { id: uid(), name: x.place, every: 0 }; pls.push(f); np = true; } pl = f.id; }
            return ['set', 'prods', { id: uid(), name: x.name, mode: 'n', qty: x.qty, min: x.min, cat: x.cat, place: pl, size: 1, unit: 'un', ...(x.p ? { last: { p: x.p, d: today(), size: 1, unit: 'un' } } : {}) }];
          });
          if (np) { ctx.precios.seal(); S().places = pls; ctx.backend().saveSettings(); }
          for (let i = 0; i < ops.length; i += 400) commit(ops.slice(i, i + 400)); toast(`${L.length} agregados`);
        }
      }]
    });
  }
  const fresh = t => { const seen = new Set(P().map(p => norm(p.name))); return parseStock(t).filter(x => !seen.has(norm(x.name)) && seen.add(norm(x.name))); };

  /* ---------- lugares ---------- */
  /* ---------- compra ---------- */
  const taken = skip => new Set(B().filter(b => b.id !== skip).flatMap(b => linked(b).map(v => v.id)));
  function buyModal(id, pre, toStock) {   // toStock: viene de Stock, solo carga lo comprado; el gasto queda aparte
      // pre: compra ya armada desde Precios { place, placeName, lines, done }
    const old = B().find(b => b.id === id), pl0 = curPlace(), vs = old ? linked(old) : [], v0 = vs[0];
    const locked = vs.length > 1 || !!(v0 && v0.own);   // cuotas o gasto privado: el monto se cambia desde Gastos
    let lines = old ? old.lines.map(l => ({ ...l })) : [];
    function newLine(p, q, pr) { const l = lastPaid(p, B(), id); return { pid: p.id, name: p.name, q: q || (p.mode === 'lvl' ? 1 : need(p) || 1), p: pr ?? (l ? l.p : 0), size: p.size || 1, unit: p.unit || 'un' }; }
    const kn = ctx.precios.known(), k0 = pre && !pre.place && kn.find(k => k.src === pre.newPlace.src), newPl = pre && !pre.place ? k0 || { id: uid(), ...pre.newPlace } : null, PL = [...places().filter(p => seesP(p.id) || p.id === (old && old.place) || (pre && p.id === pre.place)), ...kn, ...(newPl && !k0 ? [newPl] : [])];
    const place0 = old ? old.place : pre ? pre.place || newPl.id : placeName(pl0) ? pl0 : '', lastCat = pl => { const b = [...B()].sort((a, c) => a.date < c.date ? 1 : -1).find(x => x.place === pl && linked(x).length); return b ? linked(b)[0].cat || '' : ''; };
    let plTouched = !!(old || pre || place0), manual = old ? Math.abs(buyTotal(old) - lineSum(old.lines)) > 1 : false, dupOk = false, catTouched = false, tkDate = '';
    const isNewCost = !v0, dl = 'cmp-dl';
    const alone = !EV() && String(S().nPeople) === '1';
    const free = () => { const t = taken(id); return XS().filter(v => !t.has(v.id)).sort((a, b) => (a.date || '') < (b.date || '') ? 1 : -1).slice(0, 40); };
    const lineHTML = (l, i) => `<div class="cline" data-i="${i}"><div class="cl1"><b>${esc(l.name)}</b><button type="button" class="x" data-rm aria-label="Quitar ${esc(l.name)}">✕</button></div><div class="cl2"><label>Cantidad<input type="text" inputmode="decimal" data-q value="${esc(String(l.q).replace('.', ','))}"></label><label>Precio c/u<input type="text" inputmode="decimal" data-p value="${l.p ? esc(String(l.p).replace('.', ',')) : ''}" placeholder="0"></label><span class="cdiff"></span></div>${l.isNew && P().length ? `<select class="csel cmap" data-map aria-label="Qué producto es ${esc(l.name)}"><option value="">Producto nuevo</option>${[...P()].sort(byName).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>` : ''}</div>`;
    const shot = more('Foto del ticket', '<div class="cshot"><label class="btn">📷 Sacar foto<input type="file" accept="image/*" capture="environment" data-shot></label><label class="btn sec">🖼️ Galería<input type="file" accept="image/*" multiple data-shot></label><label class="btn sec">📁 Archivos<input type="file" accept="*/*" multiple data-shot></label></div><p class="mut sm">Sacá una foto por tramo del ticket; podés repetir las veces que quieras, se van sumando.</p><div class="mut" data-ost role="status"></div>', toStock);
    const body = (toStock ? shot : '') + '<div class="sec-t">📦 Al stock</div>' + (PL.length ? fld('¿Dónde?', chips('place', PL.map(p => [p.id, esc(p.name)]), place0)) : '') +
      fld('Fecha', `<input type="date" name="date" value="${esc(v0 ? v0.date : old ? old.date : today())}"${locked ? ' disabled' : ''}>`) +
      `<div data-lines></div><div class="cquick"><input type="text" name="add" list="${dl}" placeholder="Agregar producto" aria-label="Agregar producto" autocomplete="off"><button type="button" class="btn" data-add aria-label="Agregar">＋</button></div><datalist id="${dl}">${[...P()].sort(byName).map(p => `<option value="${esc(p.name)}">`).join('')}</datalist>` +
      '<button type="button" class="btn sec wide cmt" data-say>🎤 Dictar la compra</button>' +
      (toStock ? '' : shot) +
      more('Pegar un ticket', fld('Un producto por renglón', '<textarea name="tk" rows="5" placeholder="Leche; 6; 1.850"></textarea>', 'Nombre; cantidad; precio de cada uno.') + '<button type="button" class="btn sec" data-tk>Sumar a la compra</button>') +
      '<div class="sec-t">💰 Gasto</div>' + (isNewCost ? fld('¿Anotarlo como gasto?', chips('cost', [['no', 'Sin gasto'], ['new', 'Crear gasto'], ['link', 'Ya lo cargué']], old || toStock ? 'no' : 'new')) : '') +
      `<div class="card hero ctotal"><label for="cmp-tot">Total pagado <small data-opt></small></label><input id="cmp-tot" type="text" inputmode="decimal" name="total"${locked ? ' disabled' : ''}><div class="mut" data-sum></div></div>` +
      `<div data-c="link">${fld('¿Cuál es?', `<select name="link" class="csel">${free().map(v => `<option value="${esc(v.id)}">${dm(v.date)} · ${esc(v.desc)} · ${esc(fmt(v.amt))}</option>`).join('')}</select>`)}</div>` +
      `<div data-c="new">${alone ? '' : fld('¿Quién pagó?', chips('who', EV() ? store.people.map(p => [p.id, esc(p.name)]) : [...ctx.people(), ['C', personName('C')]], v0 ? (EV() || v0.kind === 'comun' ? v0.paidBy : v0.p) : EV() ? ((store.people[0] || {}).id || '') : 'A'))}${fld('Categoría', inp('cat', v0 ? v0.cat : lastCat(place0)) + sugs('cat', S().categories || []))}${more('Comprobante y cuotas', fileFld('file', v0 && v0.fid) + (v0 ? '' : fld('Cuotas', numInp('n', '', '1'))))}</div><div data-dup></div>`;
    openModal({
      title: old ? 'Compra' : toStock ? 'Cargar ticket al stock' : 'Registrar compra', body,
      onOpen: el => {
        const box = el.querySelector('[data-lines]'), tot = el.querySelector('[name=total]'), sum = el.querySelector('[data-sum]');
        const recalc = () => {
          const s = lineSum(lines); if (!manual && !locked) tot.value = s ? Math.round(s) : '';
          const t = plata(tot.value), d = Math.round(s - t); sum.textContent = s && t && Math.abs(d) >= 1 ? (d > 0 ? `${fmt(d)} de descuento` : `${fmt(-d)} más que los productos`) : '';
          box.querySelectorAll('.cline').forEach((r, i) => { const l = lines[i], p = prod(l.pid), c = p && compare(l.p, l.size, l.unit, lastPaid(p, B(), id)), o = r.querySelector('.cdiff');
            o.className = 'cdiff ' + (c ? c.pct < 0 ? 'ok' : c.pct > 0 ? 'bad' : '' : ''); o.innerHTML = c ? `<b>${c.pct === 0 ? 'Igual' : Math.abs(c.pct) + '% ' + (c.pct < 0 ? 'más barato' : 'más caro')}</b><small>${fmt(c.was.v)}${c.was.k === 'un' ? '' : '/' + c.was.k} el ${dm(c.d)}</small>` : ''; });
        };
        const draw = () => { box.innerHTML = lines.map(lineHTML).join(''); recalc(); };
        const add = (name, q, p, ex) => {
          name = name.trim(); if (!name) return; ex = ex || {}; const on0 = ex.bc && cat && cat.by.get(ex.bc);
          let pr = (ex.pid && prod(ex.pid)) || (ex.bc && P().find(x => x.ean === ex.bc)) || P().find(x => norm(x.name) === norm(name) || (x.alias || []).includes(norm(name)));
          if (!pr && on0 && on0[1]) name = on0[1];
          const extra = ex.bc ? { bc: ex.bc, pl: ex.pl || p || 0, d: ex.d || 0, dn: ex.dn || '' } : {};
          if (ex.pid && pr && norm(pr.name) !== norm(name)) { extra.name = name; extra.al = [norm(name)]; }   // queda anotado con qué nombre lo vende la tienda
          const same = lines.find(l => pr ? l.pid === pr.id : norm(l.name) === norm(name)); if (same) { same.q = r3(same.q + (q || 1)); if (p) same.p = p; Object.assign(same, extra); return; }
          lines.push({ ...(pr ? newLine(pr, q, p || undefined) : { pid: uid(), isNew: true, name, q: q || 1, p: p || 0, size: 1, unit: ex.kg ? 'kg' : 'un' }), ...(ex.unit && ex.unit !== 'un' ? { size: ex.size || 1, unit: ex.unit } : {}), ...extra });
        };
        const sync = () => { const c = v0 ? 'new' : gc(el, 'cost'); el.querySelector('[data-opt]').textContent = c === 'no' ? '(opcional)' : ''; el.querySelectorAll('[data-c]').forEach(x => x.classList.toggle('hid', x.dataset.c !== c || locked)); if (!catTouched && !v0) { const i = el.querySelector('[name=cat]'), g = lastCat(gc(el, 'place')); if (g) i.value = g; } };
        box.addEventListener('change', e => { if (!e.target.matches('[data-map]') || !e.target.value) return; const i = +e.target.closest('.cline').dataset.i, l = lines[i], p = prod(e.target.value), o = lines.find(x => x.pid === p.id), al = [...((o && o.al) || []), norm(l.name)]; if (o) { o.q = r3(o.q + l.q); o.al = al; lines.splice(i, 1); } else lines[i] = { ...newLine(p, l.q, l.p || undefined), al }; draw(); });
        const ost = el.querySelector('[data-ost]');
        el.querySelectorAll('[data-shot]').forEach(shot => shot.addEventListener('change', async () => {
          const F = [...shot.files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)); if (!F.length) { shot.value = ''; return; } shot.disabled = true;
          try {
            const R = []; for (let i = 0; i < F.length; i++) R.push(parseTicket(await ctx.ocr(F[i], pc => { ost.textContent = `Leyendo foto ${i + 1} de ${F.length}${pc ? ` · ${pc}%` : '…'}`; })));
            const dtk = R.map(r => r.date).find(Boolean); if (dtk && !tkDate) { tkDate = dtk; const di = el.querySelector('[name=date]'); if (di && !di.disabled) { di.value = dtk; toast('Fecha del ticket: ' + dtk.slice(8, 10) + '/' + dtk.slice(5, 7)); } }
            const sr = R.map(r => r.store).find(Boolean), sc = sr && !plTouched && ctx.precios.storeOf(sr), sb = sc && el.querySelector(`.chips[data-name=place] [data-v="${CSS.escape(sc)}"]`); if (sb && !sb.classList.contains('on')) sb.click();
            const L = joinPages(R.map(r => r.lines)), t = Math.max(0, ...R.map(r => r.total)); if (L.some(x => x.bc)) await loadCat().catch(() => { }); L.forEach(x => add(x.name, x.q, x.p, x)); if (t && !manual) { manual = true; tot.value = Math.round(t); }
            const sm = L.reduce((a, x) => a + (x.t || 0), 0), ck = t && L.some(x => x.t) ? (Math.abs(sm - t) <= 1 ? ' ✓ La suma coincide con el total del ticket.' : ` Ojo: los productos suman ${fmt(sm)} y el ticket dice ${fmt(t)}; falta leer alguna parte o algún renglón.`) : '';
            ost.textContent = L.length ? `${L.length} renglones leídos.${ck} Revisalos antes de guardar.` : 'No pude leer productos. Probá con más luz y el ticket estirado.'; draw();
          } catch (e) { console.error(e); ost.textContent = 'No se pudo leer. Revisá la conexión y probá de nuevo.'; }
          shot.disabled = false; shot.value = '';
        }));
        box.addEventListener('input', e => { if (e.target.matches('[data-map]')) return; const l = lines[+e.target.closest('.cline').dataset.i]; if ('q' in e.target.dataset) l.q = Math.max(0, plata(e.target.value)); else l.p = Math.max(0, plata(e.target.value)); recalc(); });
        box.addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (!b) return; lines.splice(+b.closest('.cline').dataset.i, 1); draw(); });
        const ai = el.querySelector('[name=add]'), go = () => { add(ai.value); ai.value = ''; draw(); ai.focus(); };
        el.querySelector('[data-add]').onclick = go; ai.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
        el.querySelector('[data-say]').onclick = () => talk({ title: 'Dictar la compra', label: 'Sumar a la compra', ok: L => { L.forEach(x => add(x.name, x.q, x.p || x.lp, { size: x.size, unit: x.unit, pid: x.pid, bc: x.ean })); draw(); } });
        el.querySelector('[data-tk]').onclick = () => { const t = el.querySelector('[name=tk]'), L = parseLines(t.value); L.forEach(x => add(x.name, x.q, x.p)); if (L.length) { t.value = ''; t.closest('details').open = false; } draw(); };
        tot.addEventListener('input', () => { manual = !!tot.value.trim(); recalc(); }); el.querySelector('[name=cat]').addEventListener('input', () => { catTouched = true; });
        el.addEventListener('chip', e => { if (e.target.dataset.name === 'place') plTouched = true; sync(); });
        el.querySelector('[data-dup]').addEventListener('click', e => { const b = e.target.closest('[data-dk]'); if (!b) return; if (b.dataset.dk === 'other') dupOk = true; else { el.querySelector('.chips[data-name=cost] [data-v=link]').click(); el.querySelector('[name=link]').value = b.dataset.dk; } e.currentTarget.innerHTML = ''; });
        if (old) tot.value = Math.round(buyTotal(old)) || ''; if (pre) pre.lines.forEach(x => add(x.name, x.q, x.p, { ...x, pl: x.p })); draw(); sync();
      },
      actions: [old && { label: 'Borrar', cls: 'danger', fn: () => { later(() => delBuy(old)); } }, {
        label: 'Guardar', fn: async el => {
          const pend = gv(el, 'add').trim(); if (pend) { toast('Tocá ＋ para agregar ' + pend); return false; }
          const L = lines.filter(l => l.q > 0), total = plata(gv(el, 'total')), date = gv(el, 'date') || today(); let place = PL.length ? gc(el, 'place') : old ? old.place : '';
          const cost = v0 ? 'keep' : gc(el, 'cost'), link = cost === 'link' ? XS().find(v => v.id === gv(el, 'link')) : null;
          if (!L.length && !total) { toast('Agregá un producto o el total'); return false; }
          if ((cost === 'new' || (cost === 'keep' && !locked)) && !total) { toast(isNewCost ? 'Poné el total o elegí Sin gasto' : 'Poné el total'); return false; }
          if (cost === 'link' && !link) { toast('Elegí el gasto'); return false; }
          if (cost === 'new' && !dupOk) {
            const t = taken(id), near = XS().find(v => !t.has(v.id) && (EV() || v.date === date) && Math.abs(v.amt - total) <= Math.max(1, total * .01));
            if (near) { const d = el.querySelector('[data-dup]'); d.innerHTML = `<div class="card cdup"><b>¿Es este gasto?</b><p>${dm(near.date)} · ${esc(near.desc)} · ${fmt(near.amt)}</p><div class="cbtns"><button type="button" class="btn sm" data-dk="${esc(near.id)}">Sí, es ese</button><button type="button" class="btn sec sm" data-dk="other">No, es otro</button></div></div>`; d.scrollIntoView({ block: 'center' }); return false; }
          }
          const np = PL.find(p => p.id === place && !places().includes(p));   // primera compra en esa tienda: queda cargada
          if (np) { const { id: ni, ...o } = np; place = ni.startsWith('k:') ? uid() : ni; ctx.precios.seal(); S().places = [...places(), { every: 0, ...o, id: place }]; ctx.backend().saveSettings(); }
          const bid = old ? id : uid(), ops = [], who = alone ? 'A' : gc(el, 'who') || (EV() ? ((store.people[0] || {}).id || '') : 'A'), cat = gv(el, 'cat').trim();
          const b = { id: bid, date, place, total, lines: L.map(({ isNew, al, ...l }) => l), var: old && v0 ? old.var : '', grp: (old && v0 && old.grp) || '' };
          if (cost === 'link') { b.var = link.id; b.grp = link.grp || ''; ops.push(['upd', XC(), link.id, { buy: bid }]); }
          if (cost === 'new') {
            const fid = await saveFile(el, 'file', ''), n = Math.max(1, Math.min(60, Math.round(plata(gv(el, 'n'))) || 1)), desc = placeName(place) || 'Compra', me = ctx.email(), base = { cat, ...(EV() ? { paidBy: who, day: 'all' } : { kind: 'comun', paidBy: who, p: 'A', pd: true }), buy: bid, ...(me ? { cb: me } : {}) };
            if (n === 1) { b.var = uid(); ops.push(['set', XC(), { id: b.var, ...base, desc, amt: total, date, fid }]); }
            else {
              b.grp = uid(); const per = Math.round(total / n * 100) / 100, day = String(Math.min(+date.slice(8), 28)).padStart(2, '0');
              for (let k = 0; k < n; k++) { const vid = uid(); if (!k) b.var = vid; ops.push(['set', XC(), { id: vid, ...base, grp: b.grp, desc: `${desc} (${k + 1}/${n})`, amt: k === n - 1 ? Math.round((total - per * (n - 1)) * 100) / 100 : per, date: k ? ctx.addM(date.slice(0, 7), k) + '-' + day : date, fid: k ? '' : fid }]); }
            }
          }
          if (cost === 'keep' && !locked) { const fid = await saveFile(el, 'file', v0.fid || ''); ops.push(['upd', XC(), v0.id, { amt: total, date, cat, fid, buy: bid, ...(EV() || v0.kind === 'comun' ? { paidBy: who } : { p: who === 'C' ? 'A' : who }) }]); }
          const d = stockDelta(old ? old.lines : [], L);
          L.filter(l => l.isNew).forEach(l => { ops.push(['set', 'prods', { id: l.pid, name: l.name, mode: 'n', qty: l.q, min: toStock ? 1 : 0, cat: '', place, size: l.size || 1, unit: l.unit || 'un', ...(l.bc ? { ean: l.bc } : {}) }]); delete d[l.pid]; });
          L.filter(l => !l.isNew && l.bc && prod(l.pid) && !prod(l.pid).ean).forEach(l => ops.push(['upd', 'prods', l.pid, { ean: l.bc }]));
          Object.entries(d).forEach(([pid, q]) => { const p = prod(pid); if (!p) return; if (p.mode === 'lvl') { if (q > 0) ops.push(['upd', 'prods', pid, { lvl: 2, want: false }]); return; } ops.push(['inc', 'prods', pid, 'qty', q]); if (q > 0 && p.want) ops.push(['upd', 'prods', pid, { want: false }]); });
          Object.entries(d).forEach(([pid, q]) => { const p = prod(pid); if (p && q > 0) mates(p).filter(x => x.want && !(d[x.id] > 0)).forEach(x => { if (!ops.some(o => o[0] === 'upd' && o[2] === x.id && o[3].want === false)) ops.push(['upd', 'prods', x.id, { want: false }]); }); });
          L.filter(l => l.al && prod(l.pid)).forEach(l => ops.push(['upd', 'prods', l.pid, { alias: [...new Set([...(prod(l.pid).alias || []), ...l.al])].slice(-20) }]));
          ops.push(['set', 'buys', b]); commit(ops);
          if (!old) { if (pre) pre.done(); if (toStock) toast(`${L.length} al stock`); else { setSt({ t: 'compras' }); toast('Compra guardada'); } }
        }
      }].filter(Boolean)
    });
  }
  function delBuy(b) {
    const vs = linked(b).filter(v => !v.own);
    openModal({
      title: '¿Borrar la compra?', body: `<p>${esc(placeName(b.place) || 'Compra')} · ${dm(b.date)} · ${fmt(buyTotal(b))}</p>` + sw('st', true, 'Descontarla del stock') + (vs.length ? sw('vr', true, 'Borrar también el gasto') : ''),
      actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, {
        label: 'Borrar', cls: 'danger', fn: el => {
          const ops = [['del', 'buys', b.id]];
          if (gb(el, 'st')) Object.entries(stockDelta(b.lines, [])).forEach(([pid, q]) => { const p = prod(pid); if (p && p.mode !== 'lvl') ops.push(['inc', 'prods', pid, 'qty', Math.max(q, -(p.qty || 0))]); });
          vs.forEach(v => ops.push(gb(el, 'vr') ? ['del', XC(), v.id] : ['upd', XC(), v.id, { buy: '' }])); commit(ops);
        }
      }]
    });
  }

  const want = name => { const home = homeTxt({ name }); if (home) toast(home.replace(/&amp;/g, '&')); const p = P().find(x => norm(x.name) === norm(name)), pl = curPlace(); commit([p ? ['upd', 'prods', p.id, { want: true }] : ['set', 'prods', { id: uid(), name, mode: 'n', qty: 0, min: 0, cat: '', place: placeName(pl) ? pl : '', size: 1, unit: 'un', want: true }]]); };
  /* ---------- acciones ---------- */
  const ACT = {
    t: b => { flush(); delM = false; sq = ''; if (b.dataset.k === 'precios' && st().t === 'precios') ctx.precios.home(); setSt({ t: b.dataset.k }); window.scrollTo(0, 0); }, cat: b => setSt({ cat: b.dataset.k }), place: b => setSt({ pl: b.dataset.k }),
    less: b => tap(b, -1), more: b => tap(b, 1), lvl: b => commit([['upd', 'prods', b.dataset.id, { lvl: +b.dataset.k }]]),
    golist: b => { ctx.precios.openList(b.dataset.k); setSt({ t: 'precios' }); window.scrollTo(0, 0); },
    'tab-sw': b => { const off = prefs('c').off || [], k = b.dataset.k; if (!off.includes(k) && tabsOk().filter(t => t[0] !== 'ajustes').length < 2) { toast('Dejá al menos una prendida'); return; } setPrefs('c', { off: off.includes(k) ? off.filter(x => x !== k) : [...off, k] }); render(); },
    'del-mode': () => { delM = !delM; render(); }, kill: b => kill(b.dataset.id),
    ticket: () => buyModal('', null, true), new: () => addModal(), from: b => addModal(b.dataset.k), edit: b => prodModal(b.dataset.id), paste: () => pasteModal(), 'say-want': () => talk({ title: 'Dictar para comprar', label: 'Anotar', prices: false, ok: L => { L.forEach(x => want(x.name)); toast(`${L.length} anotados`); } }), say: () => sayStock(), places: () => ctx.precios.pick(), day: b => dayModal(+b.dataset.k), dish: b => dishModal(b.dataset.id), mt: b => { setSt({ mt: b.dataset.k }); window.scrollTo(0, 0); },
    want: b => { const p = prod(b.dataset.id); if (!p) return; if (need(p) > 0) { toast('Ya está para comprar: no queda en casa'); return; } commit([['upd', 'prods', p.id, { want: !p.want }]]); },
    'menu-want': () => { const L = [...new Set(DAYS.flatMap((_, i) => lacks(i)))].filter(p => !missing(p)); commit(L.map(p => ['upd', 'prods', p.id, { want: true }])); toast(`${L.length} anotados para comprar`); }, buy: () => buyModal(), 'buy-edit': b => buyModal(b.dataset.id)
  };
  // Al arrastrar se guarda lo visible; lo apagado conserva su lugar al final
  const reord = (k, ids) => setPrefs(k, { ord: [...ids, ...(k === 'c' ? allTabs().map(t => t[0]).filter(x => !ids.includes(x)) : [])] });
  holdDrag({ item: '.ctab', key: 'k', save: ids => reord(ui.mod === 'menu' ? 'm' : 'c', ids), done: render }); holdDrag({ item: '.ctrow', key: 'tk', save: ids => reord('c', ids), done: render });
  // − y ＋ solo valen si el dedo bajó y subió dentro del botón: abrir un producto nunca suma ni resta
  let down = null; const inside = (b, x, y) => { const r = b.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; };
  document.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; }, true);
  document.addEventListener('click', e => { const b = e.target.closest('.cstep button'); if (!b || !e.detail) return; if (!inside(b, e.clientX, e.clientY) || (down && !inside(b, down.x, down.y))) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  document.addEventListener('click', e => { const b = e.target.closest('[data-cmp]'); if (b && ACT[b.dataset.cmp] && (['t', 'mt', 'cat', 'place', 'golist', 'tab-sw'].includes(b.dataset.cmp) || ctx.canUse())) ACT[b.dataset.cmp](b); });
  document.addEventListener('input', e => {
    if (!e.target.matches('[data-cmpq]')) return; sq = e.target.value; const q = norm(sq);
    document.querySelectorAll('.cgrp').forEach(g => { let any = false; g.querySelectorAll('.crow').forEach(r => { const ok = r.dataset.n.includes(q); r.classList.toggle('hid', !ok); any = any || ok; }); g.classList.toggle('hid', !any); });
  });
  document.addEventListener('submit', e => {
    if (!e.target.matches('[data-cmpf=want]')) return; e.preventDefault(); const i = e.target.querySelector('input'), name = i.value.trim(); if (!name) return; i.blur();
    want(name);
  });
  return { view, nav, buy: buyModal, toBuy: () => P().filter(missing).length };
}
