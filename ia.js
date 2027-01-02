// "Cargar con IA": una sola entrada para tickets, ofertas, carteles y listas de precios o de stock, por foto o PDF.
// El archivo va al puente propio (Apps Script de la cuenta de Google del dueño + Gemini gratis), que lo lee y guarda el resultado aunque se cierre la app. Al volver se retira, se revisa y recién ahí se guarda.
// Con la IA apagada, tickets y facturas de servicios se leen en el celular.
// Lo pendiente vive en IndexedDB de este celular y se borra al guardar o descartar.
import { Ic, tip } from './iconos.js';
import { CHANGOMAS, alike, eanOk } from './tickets.js';
import { clean, unite, shop } from './ofertas.js';
import { readRow, joinRows } from './listas.js';
const KINDS = { ticket: [Ic.receipt, 'Ticket de compra'], ofertas: [Ic.flame, 'Ofertas o cartel'], lista: [Ic.file, 'Lista de precios'], stock: [Ic.box, 'Lista de stock'], factura: [Ic.bulb, 'Factura de servicio'], ingreso: [Ic.cash, 'Ingreso'] };
const low = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), r2 = n => Math.round(n * 100) / 100, wait = ms => new Promise(r => setTimeout(r, ms));
const MARKS = [/c\.?\s?u\.?\s?i\.?\s?t/, /consumidor final/, /\b(tique|ticket)\b/, /factura\s*["']?[abc]\b/, /\bcajer[oa]\b|\bcaja\b/, /\bi\.?v\.?a\b/, /\bvuelto\b|\befectivo\b|\bsu pago\b/, /ing(resos)?\.? brutos|inicio de actividades|\bcae\b|p\.?v\.? ?n/, /\bsubtotal\b|cant\.? ?art/];
const SERV = /camuzzi|\bedes\b|edenor|edesur|metrogas|naturgy|\babsa\b|\baysa\b|bvnet|bahia ?vision|liquidacion de servicio|codigo de pago electronico|proximo vencimiento|red link|banelco/;
// Lectura en el celular: qué es, por el texto
export function sort(text) { const t = low(text); if (CHANGOMAS.test(text)) return 'ticket'; const n = MARKS.filter(m => m.test(t)).length; if (SERV.test(t) && /venc|vto/.test(t)) return 'factura'; return n >= 2 || (n === 1 && /\btotal\b/.test(t)) ? 'ticket' : ''; }
// Lo que devolvió el puente → lo que espera cada revisión. También sirve para corregir el tipo sin volver a leer
export function shape(raw, kind, storeId = () => '') {
  const rows = (raw.rows || []).map(readRow).filter(x => x.name), O = clean(raw).offers, R = rows.length ? rows : O.map(o => ({ name: o.name, q: 1, u: o.u === 'kg' ? 'kg' : 'un', p: o.p, d: 0, t: 0, bc: '', cat: '' })), store = clean(raw).store;
  if (kind === 'ofertas') return { store, offers: O.length ? O : clean({ offers: rows.map(x => ({ name: x.name, p: x.p, u: x.u })) }).offers };
  if (kind !== 'ticket') return { store, rows: R, cut: !!raw.cut, date: day(raw.date) };
  return { store: storeId(store), shop: store, date: day(raw.date), total: +raw.total > 0 ? r2(+raw.total) : 0, lines: R.map(x => { const t = x.t || Math.max(0, r2(x.q * x.p - x.d)), pl = x.p || r2((t + x.d) / x.q), odd = Math.abs(x.q * pl - x.d - t) > Math.max(1, t * .005), ok = !!x.bc && eanOk(x.bc); return { name: x.name, q: x.q, p: r2(t / x.q), pl, d: x.d, dn: '', bc: ok ? x.bc : '', ...(x.bc && !ok ? { bx: x.bc } : {}), t, kg: x.u === 'kg', ...(!t || odd ? { chk: true } : {}) }; }) };
}
const day = s => /^20\d\d-\d\d-\d\d$/.test(s || '') && s <= new Date(Date.now() + 864e5).toISOString().slice(0, 10) ? s : '';
export const kindOfRaw = (raw, o = {}) => o.pid ? (raw.offers || []).length && !(raw.rows || []).length ? 'ofertas' : 'lista' : raw.kind === 'ofertas' && (raw.offers || []).length > 40 && !raw.offers.some(x => (x.items || []).length || (x.alt || []).length) ? 'lista' : raw.kind;
// Las fotos elegidas juntas van en el orden en que se sacaron: la galería las puede dar mezcladas y así se saca bien lo que se repite entre una y otra
export function inOrder(F) {
  if (F.length < 2) return F; const nm = f => (/(20\d{6}[_-]?\d{6,9})/.exec(f.name || '') || [])[1], N = F.map(nm); if (N.every(Boolean)) return [...F].sort((a, b) => nm(a).localeCompare(nm(b), 'en', { numeric: true }));
  return new Set(F.map(f => f.lastModified)).size === F.length ? [...F].sort((a, b) => a.lastModified - b.lastModified) : F;
}
// Archivos de la misma tanda: los del mismo ticket y los del mismo comercio van juntos
export function group(R) {
  const near = (a, b) => !a || !b || alike(a, b) > .6, out = []; for (const r of R) {   // un tramo de ticket sin comercio sigue al ticket anterior: su "total" puede ser el de un renglón
    const g = [...out].reverse().find(x => x.kind === r.kind && (r.kind === 'stock' || (r.kind === 'ticket' ? x.res.every(y => (!y.store || !r.res.store || y.store === r.res.store) && near(y.shop, r.res.shop) && (!y.date || !r.res.date || y.date === r.res.date) && !(y.shop && r.res.shop && y.total > 0 && r.res.total > 0 && Math.abs(y.total - r.res.total) > 1)) : r.kind === 'ofertas' || r.kind === 'lista' ? x.res.every(y => near(y.store, r.res.store)) : r.kind === 'ingreso')));
    if (g) { g.res.push(r.res); g.ids.push(r.id); } else out.push({ kind: r.kind, res: [r.res], ids: [r.id] });
  } return out;
}

// Importe tal como figura → número con sus centavos. Si no es claro, null: no se adivina
export function exact(s) {
  const t = String(s || '').replace(/^[^\d]*?(?=\d)|[^\d]+$/g, '').replace(/\s/g, ''); if (!/^\d[\d.,]*$/.test(t) || /^-|\(/.test(String(s).trim())) return null;
  const m = /^(\d{1,3}(?:([.,])\d{3}(?:\2\d{3})*)?|\d+)(?:([.,])(\d{1,2}))?$/.exec(t); if (!m || (m[2] && m[2] === m[3])) return null;
  const n = +(m[1].replace(/[.,]/g, '') + '.' + (m[4] || '0')); return n > 0 ? n : null;
}
// Factura de servicio leída por Google → lo mismo que arma el lector del celular: { prov, ref, cpe, amt, due, amt2, due2, tit, addr }; lo que no es seguro no viene
const ymd = d => /^20\d\d-\d\d-\d\d$/.test(d || '') ? d : '', dig = (v, n) => { const t = String(v || '').replace(/[^\dA-Za-z]/g, ''); return n ? (t.length === n && /^\d+$/.test(t) ? t : '') : t; };
export function billOf(b, provId) {
  const t = k => String((b || {})[k] || '').trim(), nom = t('prov'), l = low(nom), prov = (provId && provId(nom)) || (/camuzzi/.test(l) ? 'camuzzi' : /\bedes\b|energia sur/.test(l) ? 'edes' : /bvnet|\bbvc\b|bahia ?vision/.test(l) ? 'bvc' : ''), o = { nom, prov, ref: dig(t('ref')), cpe: dig(t('cpe')), tit: t('titular'), addr: t('direccion'), amt: exact(t('importe')), due: ymd(t('vence')) };
  if (prov === 'edes') { o.cpe = dig(t('cpe'), 9) || dig(t('ref'), 9); o.ref = dig(t('ref'), 7) || o.cpe; } if (prov === 'camuzzi') o.ref = dig(t('ref'), 17) || dig(t('cpe'), 17);
  const a = exact(t('importe2')), d = ymd(t('vence2')); if (a && d && d > o.due) Object.assign(o, { amt2: a, due2: d }); Object.keys(o).forEach(k => { if (!o[k]) delete o[k]; }); return o;
}
let CTX = null;
const val = x => String(x == null ? '' : x).trim() || null, incomeOf = o => ({ ok: true, kind: o.kind, items: (o.items || []).map(x => ({ desc: val(x.desc), amt: exact(x.amt), date: day(x.date) || null, periodo: /^20\d\d-(0[1-9]|1[0-2])$/.test(x.periodo || '') ? x.periodo : null, from: val(x.from) })), neto_texto: val(o.neto), nota: val(o.nota) });
// Lee un archivo suelto por Google, con la app abierta. Lo usan los formularios de app.js.
// kind 'factura' → { ok, kind, prov (id de la app o ''), prov_nombre, ref, cpe, titular, direccion, importe, vence, importe2, vence2, nota }
//      'ingreso' → { ok, kind: 'recibo'|'comprobante', items: [{ desc, amt, date, periodo ('AAAA-MM'), from }], neto_texto, nota }
//      'gasto'   → { ok, kind: 'ticket'|'comprobante', amt, date, shop, desc, rubro, monto_texto, nota }
//      'ticket'  → { ok, kind: 'ticket', store, shop, date, total, lines }
// Lo que no figura o no es seguro viene en null. Si no se pudo: { ok: false, why: 'off'|'otro' (no es lo que se pidió)|'archivo'|'limite'|'tiempo'|'red' }
export async function readWithAI(file, kind) {
  const no = why => ({ ok: false, why }), url = CTX && CTX.aiOn() && CTX.bridge(), v = x => String(x == null ? '' : x).trim() || null; if (!url) return no('off');
  let body; try { if (file.size > 15e6 && isPdf(file)) return no('archivo'); body = await body64(file); if (isPdf(file) && !body.startsWith('JVBER')) return no('archivo'); } catch (e) { return no('archivo'); }
  const id = crypto.randomUUID(), u = q => `${url}${url.includes('?') ? '&' : '?'}${q}`, get = async q => (await fetch(u(q), { credentials: 'omit' })).json(), t0 = Date.now(); let sent = null, o = null;
  fetch(u(`s=leer${kind === 'ticket' ? '' : '&t=' + kind}&m=${isPdf(file) ? 'pdf' : 'jpg'}&id=${id}`), { method: 'POST', body, credentials: 'omit' }).then(x => x.json()).catch(() => ({ ok: false, error: 'red' })).then(x => { sent = x; });
  while (!o && Date.now() - t0 < 240000) {
    for (let i = 0; i < 10 && !(sent && sent.ok); i++) await wait(300);
    const x = await get('s=estado&ids=' + id).catch(() => null), e = x && x.ok ? x.est[id] : null;
    if (e === 'ok') o = x.res[id]; else if (e === 'err') { get('s=olvidar&ids=' + id).catch(() => { }); return no(/limite|tiempo/.exec((x.res[id] || {}).error || '')?.[0] || 'red'); }
    else if (e === '' && sent && !sent.ok) return no(/limite|archivo/.exec(sent.error || '')?.[0] || 'red'); else if (sent) await wait(1500);
  }
  if (!o) return no('tiempo'); get('s=olvidar&ids=' + id).catch(() => { });   // el resultado no queda en el puente
  if (kind === 'factura' && o.kind === 'servicio') { const b = billOf(o.bill, CTX.provId); return { ok: true, kind, prov: b.prov || null, prov_nombre: b.nom || null, ref: b.ref || null, cpe: b.cpe || null, titular: b.tit || null, direccion: b.addr || null, importe: b.amt || null, vence: b.due || null, importe2: b.amt2 || null, vence2: b.due2 || null, nota: v(o.nota) }; }
  if (kind === 'ingreso' && /^(recibo|comprobante)$/.test(o.kind)) return incomeOf(o);
  if (kind === 'gasto' && /^(ticket|comprobante)$/.test(o.kind)) return { ok: true, kind: o.kind, amt: exact(o.amt), date: day(o.date) || null, shop: v(o.shop), desc: v(o.desc), rubro: v(o.rubro), monto_texto: v(o.neto), nota: v(o.nota) };
  if (kind === 'ticket' && o.kind === 'ticket' && (o.rows || []).length) return { ok: true, kind, ...shape(o, 'ticket', CTX.storeId) };
  return no('otro');
}

const db = () => new Promise((ok, no) => { const r = indexedDB.open('cuentas-ia', 1); r.onupgradeneeded = () => r.result.createObjectStore('f', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const idb = async (mode, fn) => { try { const d = await db(); return await new Promise((ok, no) => { const t = d.transaction('f', mode), q = fn(t.objectStore('f')); t.oncomplete = () => { d.close(); ok(q && q.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; }); } catch (e) { console.warn('ia', e); return null; } };
const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''), isImg = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name || '');
async function body64(f) {
  if (isPdf(f)) { const t = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); }); return t.slice(t.indexOf(',') + 1); }
  const url = URL.createObjectURL(f); try { const i = new Image(); i.src = url; await i.decode(); const k = Math.min(1, 2400 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); let t; for (const q of [.86, .7, .5]) { t = c.toDataURL('image/jpeg', q).split(',')[1]; if (t.length < 5.5e6) break; } return t; } finally { URL.revokeObjectURL(url); }
}
export function initIA(ctx) {
  const { openModal, closeModal, toast, esc, uid, ocr, parseTicket, aiOn, review } = ctx; CTX = ctx;
  // { id, who, b: tanda, file, rid: pedido en el puente, url, body, loc: se lee acá, kind, force, raw, res, o: { stock, pid, name },
  //   st: 'wait' | 'run' (lee el celular) | 'prep' | 'send' (subiendo) | 'read' (lo lee Google: se puede cerrar) | 'ok' | 'err' }
  let J = [], busy = false, sending = false, pc = 0, panel = null, loaded = '', timer = 0, polling = false;
  const who = () => ctx.who(), mine = () => J.filter(j => j.who === who()), OPEN = ['wait', 'run', 'prep', 'send', 'read'], going = j => OPEN.includes(j.st), save = j => J.includes(j) ? idb('readwrite', s => s.put({ ...j })) : null;
  const ask = async (q, url) => { const u = url || ctx.bridge(), c = new AbortController(), t = setTimeout(() => c.abort(), 30000); try { return await (await fetch(`${u}${u.includes('?') ? '&' : '?'}${q}`, { signal: c.signal, credentials: 'omit' })).json(); } finally { clearTimeout(t); } };
  const forget = L => { const R = L.filter(j => j.rid && j.url); if (R.length) ask('s=olvidar&ids=' + R.map(j => j.rid).join(','), R[0].url).catch(() => { }); };
  const drop = ids => { J = J.filter(j => !ids.includes(j.id)); idb('readwrite', s => { ids.forEach(i => s.delete(i)); }); paint(); };
  // Lo listo se muestra cuando terminó toda su tanda, así un ticket en varias fotos llega entero
  const groups = () => { const M = mine(), B = new Map(); M.forEach(j => (B.get(j.b) || B.set(j.b, []).get(j.b)).push(j)); return [...B.values()].filter(L => !L.some(going)).flatMap(L => group(L.filter(j => j.st === 'ok').map(j => mid(j, L))).map(g => ({ ...g, o: L[0].o || {} }))); };
  // Un tramo de ticket sin encabezado puede venir como lista: si en la tanda hay un ticket y no tiene nombre de comercio, es parte de él
  const mid = (j, L) => !j.man && j.raw && (j.kind === 'lista' || j.kind === 'stock') && !j.res.store && L.some(x => x.kind === 'ticket' && x.st === 'ok') ? { ...j, kind: 'ticket', res: shape(j.raw, 'ticket', ctx.storeId) } : j;
  const many = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const title = g => {
    const n = g.ids.length > 1 ? ` · ${g.ids.length} archivos` : '', S = () => shop(g.res.map(r => r.store));
    if (g.kind === 'ticket') { const s = g.res.map(r => r.store).find(Boolean); return [s ? ctx.storeName(s) : g.res.map(r => r.shop).find(Boolean) || 'Ticket', many(g.res.reduce((a, r) => a + r.lines.length, 0), 'renglón', 'renglones') + n]; }
    if (g.kind === 'ofertas') return [g.o.name || S() || 'Comercio sin nombre', many(unite(g.res.map(r => r.offers)).length, 'precio', 'precios') + n];
    if (g.kind === 'lista' || g.kind === 'stock') return [g.kind === 'stock' ? 'Lista de stock' : g.o.name || S() || 'Lista de precios', many(joinRows(g.res.map(r => r.rows)).length, 'producto', 'productos') + n];
    if (g.kind === 'ingreso') { const A = g.res.flatMap(r => r.items), t = A.reduce((a, x) => a + (x.amt || 0), 0); return [A.length === 1 ? A[0].desc || A[0].from || 'Ingreso' : 'Ingresos', (t ? ctx.fmt(t) : 'Completar importe') + n]; }
    return [ctx.svcName(g.res[0]) || 'Factura', g.res[0].amt ? ctx.fmt(g.res[0].amt) : 'Completar importe'];
  };
  const WHY = { nofac: 'No parece una factura de servicio.', noing: 'No parece un recibo ni un comprobante.', limite: 'Se terminó la lectura gratis de hoy. El archivo queda acá: reintentá mañana.', nada: 'No encontré productos ni precios.', archivo: 'No pude abrir el archivo.', tiempo: 'Tardó demasiado.', pdfsvc: 'Es una factura de servicio: cargala con una foto desde su botón.', largo: 'Es demasiado largo. Partilo en dos.' };
  const fail = (j, e) => { j.st = 'err'; j.body = null; j.why = WHY[e] || 'No se pudo leer. Revisá la conexión.'; };
  const ended = j => { paint(); if (!J.some(x => x.b === j.b && going(x))) { told(j); ctx.queueDone(j.b); } };

  /* ---------- en el celular ---------- */
  async function read(j) {
    if (j.force === 'factura') return ['factura', await ctx.readBill(j.file)];   // app.js la lee entera: achica la foto y, si ctx.billPdf, acepta PDF
    let text = null; try { text = await ocr(j.file, p => { pc = p; paint(); }); } catch (e) { if (j.force) throw e; }
    const kind = j.force || (text == null ? '' : sort(text)); if (kind === 'factura') return ['factura', await ctx.readBill(j.file, text)];
    if (text == null) throw new Error('red'); const r = parseTicket(text); if (!r.lines.length && !kind) throw new Error('nada'); return ['ticket', { lines: r.lines, total: r.total || 0, date: r.date || '', store: r.store || '' }];
  }
  async function run() {
    if (busy) return; busy = true;
    try { for (let j; (j = mine().find(x => x.st === 'wait'));) {
      j.st = 'run'; pc = 0; paint();
      try { [j.kind, j.res] = await read(j); j.st = 'ok'; } catch (e) { console.error(e); fail(j, e.message); }
      pc = 0; await save(j); ended(j);
    } } finally { busy = false; paint(); }
  }

  /* ---------- por Google ---------- */
  const lock = (id, fn) => navigator.locks ? navigator.locks.request('ia-' + id, fn) : fn();
  async function prep(j) {
    try { j.url = ctx.bridge(); j.rid ||= crypto.randomUUID(); j.body = await body64(j.file); if (isPdf(j.file) && !j.body.startsWith('JVBER')) throw new Error('archivo'); j.st = 'send'; } catch (e) { console.error(e); fail(j, 'archivo'); } await save(j); if (j.st === 'err') ended(j); else if (navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(r => r && r.sync && r.sync.register('ia')).catch(() => { });
  }
  // Sube un archivo. Apenas el puente empezó a leer ya no hace falta la app. Si se cierra antes, lo termina el service worker (sync), que usa el mismo candado
  const upload = j => lock(j.id, async () => {
    const k = await idb('readonly', s => s.get(j.id)); if (!J.includes(j)) return; if (k && k.st === 'read') { Object.assign(j, { st: 'read', body: null, at: k.at }); return; } if (j.st !== 'send') return;
    let r = null; fetch(`${j.url}${j.url.includes('?') ? '&' : '?'}s=leer${j.t ? '&t=' + j.t : ''}&m=${isPdf(j.file) ? 'pdf' : 'jpg'}&id=${j.rid}`, { method: 'POST', body: j.body, credentials: 'omit' }).then(x => x.json()).catch(() => ({ ok: false, error: 'red' })).then(x => { r = x; });
    for (; ;) {
      for (let i = 0; i < 8 && !r; i++) await wait(300); const e = await ask(`s=estado&solo=1&ids=${j.rid}`, j.url).then(x => x.ok && x.est[j.rid]).catch(() => ''); if (e || (r && r.ok)) break;
      if (r) { if (navigator.onLine !== false) j.n = (j.n || 0) + 1; if (/red|limite|consultas/.test(r.error) && j.n < 8) return; fail(j, r.error); await save(j); ended(j); return; }   // sin conexión: queda en la cola
    }
    Object.assign(j, { st: 'read', body: null, at: Date.now() }); await save(j);
  });
  async function flush() {
    if (sending) return; sending = true; clearTimeout(timer);
    try {
      const up = []; for (let j; (j = mine().find(x => x.st === 'prep'));) { const nw = !j.rid; await prep(j); if (nw && j.st === 'send') ctx.queue(j.b, J.filter(x => x.b === j.b && x.rid).map(x => x.rid), J.filter(x => x.b === j.b).length); paint(); if (j.st === 'send') up.push(upload(j).then(paint)); } await Promise.all(up);
      const L = mine().filter(x => x.st === 'send'); if (L.length) { let i = 0; await Promise.all([0, 1, 2].map(async () => { while (i < L.length) { await upload(L[i++]); paint(); } })); if (!mine().some(x => x.st === 'send' || x.st === 'prep') && mine().some(x => x.st === 'read')) toast('Listo, ya podés cerrar la app'); }
    } finally { sending = false; paint(); next(); }
  }
  const next = () => { clearTimeout(timer); const M = mine(); if (M.some(j => j.st === 'prep')) flush(); else if (M.some(j => j.st === 'send' || j.st === 'read')) timer = setTimeout(async () => { await poll(); if (mine().some(j => j.st === 'send')) flush(); else next(); }, M.some(j => j.st === 'send') ? 12000 : 4000); };
  async function poll() {
    const L = mine().filter(j => j.st === 'read').slice(0, 20); if (!L.length || polling) return; polling = true;
    try {
      const x = await ask('s=estado&ids=' + L.map(j => j.rid).join(','), L[0].url); if (!x.ok) return;
      for (const j of L) {
        const e = x.est[j.rid], r = x.res[j.rid]; if (!J.includes(j) || e === 'run' || (e === '' && Date.now() - j.at < 20000)) continue;
        if (e === 'ok') { take(j, r); } else if (e === 'err') { forget([j]); j.rid = ''; fail(j, r && r.error); } else if ((j.n = (j.n || 0) + 1) < 4) { j.rid = ''; j.st = 'prep'; } else fail(j, 'red');
        await save(j); if (!going(j)) ended(j); else if (j.st === 'wait') run();
      }
    } catch (e) { } finally { polling = false; paint(); }
  }
  function take(j, raw) {
    forget([j]); j.rid = ''; const k = raw && kindOfRaw(raw, j.o);
    if (k === 'servicio') { const b = billOf(raw.bill, ctx.provId); if (b.amt || b.due || b.prov || b.ref) Object.assign(j, { raw, kind: 'factura', res: b, st: 'ok', why: '' }); else Object.assign(j, { loc: 1, force: 'factura', st: 'wait' }); return; }   // Google no pudo: prueba el lector del celular
    if (j.t === 'ingreso') { if (raw && /^(recibo|comprobante)$/.test(raw.kind)) Object.assign(j, { raw, kind: 'ingreso', res: incomeOf(raw), st: 'ok', why: '' }); else fail(j, 'noing'); return; }
    if (j.t) { fail(j, 'nofac'); return; }
    if (!raw || !KINDS[k] || !((raw.rows || []).length + (raw.offers || []).length)) { fail(j, 'nada'); return; }
    Object.assign(j, { raw, kind: k, res: shape(raw, k, ctx.storeId), st: 'ok', why: '' });
  }
  // Aviso al terminar; si la app quedó atrás y los avisos están permitidos, también en el celular
  function told(j) {
    const ok = J.some(x => x.b === j.b && x.st === 'ok'), t = ok ? 'Lectura lista para revisar' : 'No pude leer el archivo'; toast(t);
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(r => r && r.showNotification('Cargar con IA', { body: t, tag: 'ia', icon: 'icons/icon-192.png', badge: 'badge-96.png', data: { cat: 'ia' } })).catch(() => { });
  }
  function add(files, o, svc) {
    const ai = aiOn(), t = svc ? 'factura' : (o && o.t) || '', all = inOrder([...files]), F = all.filter(f => isImg(f) || ((ai || (svc && ctx.billPdf)) && isPdf(f))); if (!F.length) { if (all.length) toast(all.some(isPdf) ? 'Para esto hace falta una foto' : 'Elegí fotos o un PDF'); return; }
    const big = F.filter(f => isPdf(f) && f.size > 15e6); if (big.length) { toast('Ese PDF pesa más de 15 MB. Partilo en dos.'); if (big.length === F.length) return; } const b = uid(), L = F.filter(f => !big.includes(f));
    const now = Date.now(), N = L.map((f, i) => ({ id: uid(), k: now + i / 1000, who: who(), b, file: f, o: o || {}, ...(ai ? { st: 'prep', rid: crypto.randomUUID(), ...(t ? { t } : {}) } : { st: 'wait', loc: 1, ...(svc ? { force: 'factura' } : {}) }) })); J.push(...N); paint(); if (panel && panel.isConnected) panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); else closeModal();
    Promise.all(N.map(save)).then(() => { if (!ai) { run(); return; } flush(); ctx.queue(b, N.map(j => j.rid), N.length); }); if (!ai) toast('Leyendo. Podés seguir con otra cosa.'); tick();
  }

  /* ---------- pantalla ---------- */
  // Avance: cada archivo vale lo mismo. Lo que tarda Google no se sabe de antes, así que mientras lee avanza cada vez más despacio y recién llega al final cuando termina
  const part = j => j.st === 'ok' || j.st === 'err' ? 1 : j.st === 'prep' ? .04 : j.st === 'send' ? .15 : j.st === 'read' ? .25 + .65 * (1 - Math.exp(-(Date.now() - (j.at || Date.now())) / 20000)) : j.st === 'run' ? pc / 100 : 0;
  function prog() {
    const M = mine(), on = new Set(M.filter(going).map(j => j.b)), L = M.filter(j => on.has(j.b)); if (!L.length) return null;
    const up = L.filter(j => j.st === 'prep' || j.st === 'send').length, lo = L.filter(j => j.st === 'wait' || j.st === 'run').length, done = L.filter(j => !going(j)).length, net = up && navigator.onLine === false;
    return { L, done, up, lo, free: !up && !lo, p: Math.round(100 * L.reduce((a, j) => a + part(j), 0) / L.length), t: net ? 'Sin conexión. Sigo cuando vuelva' : up ? `Enviando ${L.length - up} de ${L.length}` : lo ? 'Leyendo en este celu' : `Leyendo ${done} de ${L.length}` };
  }
  let beat = 0; function tick() { clearTimeout(beat); if (!document.hidden && mine().some(going)) beat = setTimeout(() => { paint(); tick(); }, 1000); }
  function paint() {
    let p = document.getElementById('iap'); const M = mine(), P = prog(), G = groups(), bad = M.filter(j => j.st === 'err').length;
    if (!P && !G.length && !bad) { if (p) p.remove(); } else {
      if (!p) { p = document.createElement('button'); p.id = 'iap'; p.type = 'button'; p.innerHTML = '<u></u><span></span>'; p.onclick = () => { const g = groups(); if (g.length === 1 && !mine().some(j => j.st !== 'ok')) check(g[0]); else open(); }; document.body.appendChild(p); }
      p.className = P ? '' : G.length ? 'ok' : 'bad'; p.firstChild.style.width = P ? P.p + '%' : '0'; p.lastChild.innerHTML = P ? `${P.up ? Ic.up : Ic.spark} ${P.free ? `${P.done} de ${P.L.length} · ya podés cerrar` : P.t + (P.up ? '…' : '')}` : G.length ? `${Ic.tick} ${G.length === 1 ? title(G[0])[0] : G.length + ' lecturas'} · Revisar` : `${Ic.warn} No pude leer un archivo`;
    }
    if (!panel || !panel.isConnected || (panel.contains(document.activeElement) && document.activeElement.tagName === 'SELECT')) return;
    let b = panel.querySelector('.iabox'), r = panel.querySelector('.iares'); if (!b) { panel.innerHTML = '<div class="iabox" role="status"></div><div class="iares"></div>'; b = panel.firstChild; r = panel.lastChild; }
    const h = P ? bar(P) : ''; if (b._h !== h) { b.innerHTML = h; b._h = h; } const q = list(); if (r._h !== q) { r.innerHTML = q; r._h = q; }
    if (P) { b.querySelector('.iapb i').style.width = P.p + '%'; b.querySelector('.iapc').textContent = P.p + '%'; b.querySelectorAll('.iaf i').forEach((x, i) => { x.style.width = Math.round(100 * part(P.L[i])) + '%'; }); }
  }
  const SAY = { prep: 'en espera', send: 'enviando', read: 'leyendo', wait: 'en espera', run: 'leyendo', ok: 'lista', err: 'no se pudo' };
  const bar = P => `<div class="iaph"><b>${P.t}</b><span class="iapc"></span></div><div class="iapb"><i></i></div><div class="iafs">${P.L.map((j, i) => `<span class="iaf ${j.st}" role="img" aria-label="Archivo ${i + 1}: ${SAY[j.st]}"><i></i><b>${j.st === 'ok' ? Ic.tick : j.st === 'err' ? '!' : i + 1}</b></span>`).join('')}</div>` +
    (P.free ? `<div class="iafree">${Ic.tick} Ya podés cerrar la app${ctx.notif && !ctx.notif.on() ? '' : '<small>Te aviso cuando estén todas</small>'}</div>` : `<div class="iahold">${P.up ? 'No cierres todavía: falta enviar ' + many(P.up, 'archivo', 'archivos') : 'Dejá la app abierta'}</div>`) +
    (ctx.notif && !ctx.notif.on() ? `<button type="button" class="iabell" data-iant>${Ic.bell} Avisame cuando termine</button>` : '');
  const kinds = g => { const j = J.find(x => x.id === g.ids[0]) || {}, pdf = j.file && isPdf(j.file); return Object.entries(KINDS).filter(([k]) => g.kind === 'ingreso' || k === 'ingreso' ? k === g.kind : k === g.kind || (k === 'factura' ? !pdf || ctx.billPdf : aiOn() || k === 'ticket')); };
  const list = () => {
    const G = groups(), E = mine().filter(j => j.st === 'err');
    return G.map((g, i) => { const [t, s] = title(g); return `<div class="iar ok"><i>${KINDS[g.kind][0]}</i><span><b>${esc(t)}</b><small>${esc(s)}</small><select data-iak="${i}" aria-label="Qué es">${kinds(g).map(([k, v]) => `<option value="${k}"${k === g.kind ? ' selected' : ''}>${v[1]}</option>`).join('')}</select></span><button type="button" class="btn sm" data-iago="${i}">Revisar</button><button type="button" class="x" data-iarm="${i}" aria-label="Descartar ${esc(t)}">${Ic.x}</button></div>`; }).join('') +
      E.map(j => `<div class="iar bad"><i>${Ic.warn}</i><span><b>No se pudo leer</b><small>${esc(j.why)}</small></span><button type="button" class="btn sec sm" data-iare="${esc(j.id)}">Reintentar</button><button type="button" class="x" data-iaer="${esc(j.id)}" aria-label="Descartar">${Ic.x}</button></div>`).join('');
  };
  function check(g) {
    const of = g.kind === 'ofertas', li = g.kind === 'lista' || g.kind === 'stock'; closeModal();
    setTimeout(() => review[g.kind]({ res: g.res, o: g.o, offers: of ? unite(g.res.map(r => r.offers)) : [], rows: li ? joinRows(g.res.map(r => r.rows)) : [], dest: g.kind, files: g.ids.map(i => (J.find(j => j.id === i) || {}).file), cut: g.res.some(r => r.cut), date: g.res.map(r => r.date).find(Boolean) || '', store: of || li ? g.o.name || shop(g.res.map(r => r.store)) : '', done: () => drop(g.ids) }), 0);
  }
  const again = j => { j.why = ''; j.n = 0; if (j.loc || !aiOn()) j.st = 'wait'; else { j.rid = ''; j.st = 'prep'; } save(j); };
  function turn(g, k) {   // corregir qué es: lo que leyó Google se reacomoda sin volver a leer
    J.filter(j => g.ids.includes(j.id)).forEach(j => {
      const R = j.raw, F = R && (R.rows || []).length + (R.offers || []).length; if (k !== 'factura' && F) Object.assign(j, { kind: k, man: 1, res: shape(R, k, ctx.storeId) });
      else if (k === 'factura' && aiOn()) { Object.assign(j, { t: 'factura', loc: 0, force: '', raw: null, res: null }); again(j); return; }
      else Object.assign(j, { t: '', loc: 1, force: k === 'factura' ? k : 'ticket', raw: null, res: null, st: 'wait' });
      save(j); }); paint(); run(); next();
  }
  // Activar el aviso de un toque; si app.js no lo permite, abre sus opciones
  async function bell() {
    if (!ctx.notif.enable) { closeModal(); setTimeout(() => ctx.notif.ask(), 0); return; }
    const ok = await ctx.notif.enable().catch(() => false); toast(ok ? 'Te aviso cuando termine' : 'No se activó el aviso: el celu lo tiene bloqueado'); if (ok) document.querySelectorAll('.iasv[data-iant]').forEach(x => x.remove()); paint();
  }
  // o: { stock: viene de Stock, pid/name: precios de un comercio puntual, t: 'ingreso' }
  function open(o = {}) {
    const ai = aiOn(), nt = ai && ctx.notif && !ctx.notif.on();
    openModal({
      title: `${Ic.spark} Cargar con IA`, body: `<div data-ial></div><div class="ciabox">${tip(o.name ? esc(o.name) : o.svc ? 'Factura de servicio' : o.t === 'ingreso' ? 'Recibos y comprobantes' : ai ? 'Compras y precios' : 'Sacá o elegí fotos', o.svc ? 'Luz, gas, agua, internet, impuestos o seguros.' : o.t === 'ingreso' ? 'Podés elegir varios juntos.' : !ai ? 'Tickets o facturas. Reconozco qué es cada una.' : o.name ? 'Ofertas, carteles, pizarras o su lista de precios.' : 'Tickets, ofertas, carteles y listas de precios o de stock. Podés elegir varias fotos juntas.')}<div class="cshot"><label class="btn">${Ic.cam} Sacar foto<input type="file" accept="image/*" capture="environment" data-ia></label><label class="btn sec">${ai ? `${Ic.folder} Fotos o PDF` : `${Ic.img} Elegir fotos`}<input type="file" accept="image/*${ai || (o.svc && ctx.billPdf) ? ',application/pdf' : ''}" multiple data-ia></label></div></div>${ai && !o.name && !o.svc && !o.t ? `<label class="iasv"><i>${Ic.bulb}</i><span><b>Factura de servicio</b></span><input type="file" accept="image/*${ctx.billPdf ? ',application/pdf' : ''}" data-iasv></label>` : ''}${nt ? `<button type="button" class="iasv" data-iant><i>${Ic.bell}</i><span><b>Avisarme al terminar</b></span></button>` : ''}`,
      onOpen: el => {
        panel = el.querySelector('[data-ial]'); el.querySelectorAll('[data-ia]').forEach(i => i.addEventListener('change', () => add(i.files, o, !!o.svc))); const sv = el.querySelector('[data-iasv]'), nb = el.querySelector('[data-iant]'); if (sv) sv.addEventListener('change', () => add(sv.files, o, true)); if (nb) nb.onclick = bell; paint(); tick();
        panel.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset, G = groups(); if ('iant' in d) { bell(); return; } if ('iago' in d) check(G[+d.iago]); else if ('iarm' in d) drop(G[+d.iarm].ids); else if ('iaer' in d) drop([d.iaer]); else if ('iare' in d) { const j = J.find(x => x.id === d.iare); if (j) { again(j); paint(); run(); next(); } } });
        panel.addEventListener('change', e => { const s = e.target.closest('[data-iak]'); if (!s) return; s.blur(); turn(groups()[+s.dataset.iak], s.value); });
      }
    });
  }
  // Al entrar o volver: retoma lo que quedó y retira lo que Google ya leyó
  async function resume() {
    const w = who(); if (!w || loaded === w) return; loaded = w; const L = await idb('readonly', s => s.getAll());
    (L || []).sort((a, b) => (a.k || 0) - (b.k || 0)).filter(j => j.who === w && !J.some(x => x.id === j.id)).forEach(j => { if (j.st === 'run') j.st = 'wait'; J.push(j); }); paint(); tick(); run(); await poll(); next();
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { paint(); tick(); } if (!document.hidden && mine().some(j => j.st === 'read' || j.st === 'send')) poll().then(next); });
  return { open, resume };
}
