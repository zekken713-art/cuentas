// "Cargar con IA": una sola entrada para tickets, ofertas, carteles y listas de precios o de stock, por foto o PDF.
// El archivo va al puente propio (Apps Script de la cuenta de Google del dueño + Gemini gratis), que lo lee y guarda el resultado aunque se cierre la app. Al volver se retira, se revisa y recién ahí se guarda.
// Las facturas de servicios NO van a Google: se leen en el celular, por su botón o porque se detectan antes de enviar (personal). Con la IA apagada, los tickets también.
// Lo pendiente vive en IndexedDB de este celular y se borra al guardar o descartar.
import { CHANGOMAS, alike, eanOk, peekText } from './tickets.js';
import { clean, unite, shop } from './ofertas.js';
import { readRow, joinRows } from './listas.js';
const KINDS = { ticket: ['🧾', 'Ticket de compra'], ofertas: ['🔥', 'Ofertas o cartel'], lista: ['📄', 'Lista de precios'], stock: ['📦', 'Lista de stock'], factura: ['💡', 'Factura de servicio'] };
const low = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), r2 = n => Math.round(n * 100) / 100, wait = ms => new Promise(r => setTimeout(r, ms));
const MARKS = [/c\.?\s?u\.?\s?i\.?\s?t/, /consumidor final/, /\b(tique|ticket)\b/, /factura\s*["']?[abc]\b/, /\bcajer[oa]\b|\bcaja\b/, /\bi\.?v\.?a\b/, /\bvuelto\b|\befectivo\b|\bsu pago\b/, /ing(resos)?\.? brutos|inicio de actividades|\bcae\b|p\.?v\.? ?n/, /\bsubtotal\b|cant\.? ?art/];
const SERV = /camuzzi|\bedes\b|edenor|edesur|metrogas|naturgy|\babsa\b|\baysa\b|bvnet|bahia ?vision|liquidacion de servicio|codigo de pago electronico|proximo vencimiento|red link|banelco/;
// Lectura en el celular: qué es, por el texto
export function sort(text) { const t = low(text); if (CHANGOMAS.test(text)) return 'ticket'; const n = MARKS.filter(m => m.test(t)).length; if (SERV.test(t) && /venc|vto/.test(t)) return 'factura'; return n >= 2 || (n === 1 && /\btotal\b/.test(t)) ? 'ticket' : ''; }
// Antes de mandar algo a Google se mira acá de qué se trata. 'svc': factura de servicio; 'doc': recibo, resumen o movimientos. Esos no salen del celular
const FIRM = /camuzzi|edenor|edesur|\bedes\b|energia ?sur|metrogas|naturgy|litoral ?gas|ecogas|\babsa\b|aguas bonaerenses|\baysa\b|bvnet|bahia ?vision|telecentro|directv|movistar|telecom|\bflow\b|codigo de pago electronico|liquidacion de servicio|tasa (municipal|por|de)/;
const BILL = [/vencimiento|\bvto\b/, /\bper[io]+do\b/, /medidor/, /\bkwh?\b|\bm3\b|metros cubicos/, /suministro/, /\bconsumos?\b/, /cargo fijo|cuadro tarifario|\btarifa/, /lectura (anterior|actual)/, /\babono\b/, /poliza/, /partida|contribuyente|alumbrado/, /n(ro|umero|[°ºo])?\.? ?(de )?(cliente|cuenta|socio)/];
const MONEY = /recibo de (haberes|sueldo)|sueldo basico|remuneraci|resumen de (cuenta|tarjeta)|pago minimo|saldo (anterior|actual|inicial)|caja de ahorro|cuenta corriente|extracto|ultimos movimientos|\bcbu\b/;
export function personal(text) { const t = low(text).replace(/\bc\.?a\.?e\.?a?\b[^\n]*/g, ' '); if (MONEY.test(t)) return 'doc'; return FIRM.test(t) || BILL.filter(m => m.test(t)).length >= 2 ? 'svc' : ''; }
// Lo que devolvió el puente → lo que espera cada revisión. También sirve para corregir el tipo sin volver a leer
export function shape(raw, kind, storeId = () => '') {
  const rows = (raw.rows || []).map(readRow).filter(x => x.name), O = clean(raw).offers, R = rows.length ? rows : O.map(o => ({ name: o.name, q: 1, u: o.u === 'kg' ? 'kg' : 'un', p: o.p, d: 0, t: 0, bc: '', cat: '' })), store = clean(raw).store;
  if (kind === 'ofertas') return { store, offers: O.length ? O : clean({ offers: rows.map(x => ({ name: x.name, p: x.p, u: x.u })) }).offers };
  if (kind !== 'ticket') return { store, rows: R, cut: !!raw.cut, date: day(raw.date) };
  return { store: storeId(store), shop: store, date: day(raw.date), total: +raw.total > 0 ? r2(+raw.total) : 0, lines: R.map(x => { const t = x.t || Math.max(0, r2(x.q * x.p - x.d)), pl = x.p || r2((t + x.d) / x.q), odd = Math.abs(x.q * pl - x.d - t) > Math.max(1, t * .005), ok = !!x.bc && eanOk(x.bc); return { name: x.name, q: x.q, p: r2(t / x.q), pl, d: x.d, dn: '', bc: ok ? x.bc : '', ...(x.bc && !ok ? { bx: x.bc } : {}), t, kg: x.u === 'kg', ...(!t || odd ? { chk: true } : {}) }; }) };
}
const day = s => /^20\d\d-\d\d-\d\d$/.test(s || '') && s <= new Date(Date.now() + 864e5).toISOString().slice(0, 10) ? s : '';
export const kindOfRaw = (raw, o = {}) => o.pid ? (raw.offers || []).length && !(raw.rows || []).length ? 'ofertas' : 'lista' : raw.kind === 'ofertas' && (raw.offers || []).length > 40 && !raw.offers.some(x => (x.items || []).length || (x.alt || []).length) ? 'lista' : raw.kind;
// Archivos de la misma tanda: los del mismo ticket y los del mismo comercio van juntos
export function group(R) {
  const near = (a, b) => !a || !b || alike(a, b) > .6, out = []; for (const r of R) {
    const g = out.find(x => x.kind === r.kind && (r.kind === 'stock' || (r.kind === 'ticket' ? x.res.every(y => (!y.store || !r.res.store || y.store === r.res.store) && near(y.shop, r.res.shop) && (!y.date || !r.res.date || y.date === r.res.date) && !(y.total > 0 && r.res.total > 0 && Math.abs(y.total - r.res.total) > 1)) : r.kind === 'ofertas' || r.kind === 'lista' ? x.res.every(y => near(y.store, r.res.store)) : false)));
    if (g) { g.res.push(r.res); g.ids.push(r.id); } else out.push({ kind: r.kind, res: [r.res], ids: [r.id] });
  } return out;
}

const db = () => new Promise((ok, no) => { const r = indexedDB.open('cuentas-ia', 1); r.onupgradeneeded = () => r.result.createObjectStore('f', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const idb = async (mode, fn) => { try { const d = await db(); return await new Promise((ok, no) => { const t = d.transaction('f', mode), q = fn(t.objectStore('f')); t.oncomplete = () => { d.close(); ok(q && q.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; }); } catch (e) { console.warn('ia', e); return null; } };
const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''), isImg = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name || '');
async function body64(f) {
  if (isPdf(f)) { const t = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); }); return t.slice(t.indexOf(',') + 1); }
  const url = URL.createObjectURL(f); try { const i = new Image(); i.src = url; await i.decode(); const k = Math.min(1, 2400 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); let t; for (const q of [.86, .7, .5]) { t = c.toDataURL('image/jpeg', q).split(',')[1]; if (t.length < 5.5e6) break; } return t; } finally { URL.revokeObjectURL(url); }
}
// Las boletas de luz, gas y agua traen un código de barras de 30 números: con eso alcanza para no mandarla
async function isBill(f) { try { if (!('BarcodeDetector' in window) || isPdf(f)) return false; return (await new BarcodeDetector().detect(await createImageBitmap(f))).some(x => (x.rawValue || '').replace(/\D/g, '').length === 30); } catch (e) { return false; } }

async function pdfText(f) {
  const P = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs'); P.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
  const d = await P.getDocument({ data: await f.arrayBuffer() }).promise; let t = ''; try { for (let i = 1; i <= Math.min(2, d.numPages); i++) t += (await (await d.getPage(i)).getTextContent()).items.map(x => x.str + (x.hasEOL ? '\n' : ' ')).join('') + '\n'; if (t.replace(/\s/g, '').length > 40) return t;
    const g = await d.getPage(1), v = g.getViewport({ scale: 2 }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await g.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; return peekText(c); } finally { d.destroy(); }   // escaneado: se lee la imagen
}

export function initIA(ctx) {
  const { openModal, closeModal, toast, esc, uid, ocr, parseTicket, aiOn, review } = ctx;
  // { id, who, b: tanda, file, rid: pedido en el puente, url, body, loc: se lee acá, kind, force, raw, res, o: { stock, pid, name },
  //   st: 'wait' | 'run' (lee el celular) | 'prep' | 'send' (subiendo) | 'read' (lo lee Google: se puede cerrar) | 'ok' | 'err' }
  let J = [], busy = false, sending = false, pc = 0, panel = null, loaded = '', timer = 0, polling = false;
  const who = () => ctx.who(), mine = () => J.filter(j => j.who === who()), OPEN = ['wait', 'run', 'prep', 'send', 'read'], going = j => OPEN.includes(j.st), save = j => J.includes(j) ? idb('readwrite', s => s.put({ ...j })) : null;
  const ask = async (q, url) => { const u = url || ctx.bridge(), c = new AbortController(), t = setTimeout(() => c.abort(), 30000); try { return await (await fetch(`${u}${u.includes('?') ? '&' : '?'}${q}`, { signal: c.signal, credentials: 'omit' })).json(); } finally { clearTimeout(t); } };
  const forget = L => { const R = L.filter(j => j.rid && j.url); if (R.length) ask('s=olvidar&ids=' + R.map(j => j.rid).join(','), R[0].url).catch(() => { }); };
  const drop = ids => { J = J.filter(j => !ids.includes(j.id)); idb('readwrite', s => { ids.forEach(i => s.delete(i)); }); paint(); };
  // Lo listo se muestra cuando terminó toda su tanda, así un ticket en varias fotos llega entero
  const groups = () => { const M = mine(), B = new Map(); M.forEach(j => (B.get(j.b) || B.set(j.b, []).get(j.b)).push(j)); return [...B.values()].filter(L => !L.some(going)).flatMap(L => group(L.filter(j => j.st === 'ok')).map(g => ({ ...g, o: L[0].o || {} }))); };
  const many = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const title = g => {
    const n = g.ids.length > 1 ? ` · ${g.ids.length} archivos` : '', S = () => shop(g.res.map(r => r.store));
    if (g.kind === 'ticket') { const s = g.res.map(r => r.store).find(Boolean); return [s ? ctx.storeName(s) : g.res.map(r => r.shop).find(Boolean) || 'Ticket', many(g.res.reduce((a, r) => a + r.lines.length, 0), 'renglón', 'renglones') + n]; }
    if (g.kind === 'ofertas') return [g.o.name || S() || 'Comercio sin nombre', many(unite(g.res.map(r => r.offers)).length, 'precio', 'precios') + n];
    if (g.kind === 'lista' || g.kind === 'stock') return [g.kind === 'stock' ? 'Lista de stock' : g.o.name || S() || 'Lista de precios', many(joinRows(g.res.map(r => r.rows)).length, 'producto', 'productos') + n];
    return [ctx.svcName(g.res[0]) || 'Factura', g.res[0].amt ? ctx.fmt(g.res[0].amt) : 'Completar importe'];
  };
  const WHY = { doc: 'Parece un recibo o resumen. No lo mandé a Google.', nose: 'No pude revisar qué es, así que no lo mandé a Google.', limite: 'Se terminó la lectura gratis de hoy. El archivo queda acá: reintentá mañana.', nada: 'No encontré productos ni precios.', archivo: 'No pude abrir el archivo.', tiempo: 'Tardó demasiado.', pdfsvc: 'Es una factura de servicio: cargala con una foto desde su botón.', largo: 'Es demasiado largo. Partilo en dos.' };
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
    let what = ''; if (!j.okd) { if (await isBill(j.file)) what = 'svc'; else try { what = personal(await (isPdf(j.file) ? pdfText(j.file) : peekText(j.file))); } catch (e) { console.error(e); what = 'nose'; } }
    if (!J.includes(j)) return; if (what === 'doc' || what === 'nose') { j.ask = 1; fail(j, what); await save(j); ended(j); return; }
    if (what) { Object.assign(j, { loc: 1, force: 'factura', st: 'wait' }); await save(j); run(); return; }
    try { j.url = ctx.bridge(); j.rid ||= crypto.randomUUID(); j.body = await body64(j.file); if (isPdf(j.file) && !j.body.startsWith('JVBER')) throw new Error('archivo'); j.st = 'send'; } catch (e) { console.error(e); fail(j, 'archivo'); } await save(j); if (j.st === 'err') ended(j); else if (navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(r => r && r.sync && r.sync.register('ia')).catch(() => { });
  }
  // Sube un archivo. Apenas el puente empezó a leer ya no hace falta la app. Si se cierra antes, lo termina el service worker (sync), que usa el mismo candado
  const upload = j => lock(j.id, async () => {
    const k = await idb('readonly', s => s.get(j.id)); if (!J.includes(j)) return; if (k && k.st === 'read') { Object.assign(j, { st: 'read', body: null, at: k.at }); return; } if (j.st !== 'send') return;
    let r = null; fetch(`${j.url}${j.url.includes('?') ? '&' : '?'}s=leer&m=${isPdf(j.file) ? 'pdf' : 'jpg'}&id=${j.rid}`, { method: 'POST', body: j.body, credentials: 'omit' }).then(x => x.json()).catch(() => ({ ok: false, error: 'red' })).then(x => { r = x; });
    for (; ;) {
      for (let i = 0; i < 8 && !r; i++) await wait(300); const e = await ask(`s=estado&solo=1&ids=${j.rid}`, j.url).then(x => x.ok && x.est[j.rid]).catch(() => ''); if (e || (r && r.ok)) break;
      if (r) { if (navigator.onLine !== false) j.n = (j.n || 0) + 1; if (/red|limite|consultas/.test(r.error) && j.n < 8) return; fail(j, r.error); await save(j); ended(j); return; }   // sin conexión: queda en la cola
    }
    Object.assign(j, { st: 'read', body: null, at: Date.now() }); await save(j);
  });
  async function flush() {
    if (sending) return; sending = true; clearTimeout(timer);
    try {
      const up = []; for (let j; (j = mine().find(x => x.st === 'prep'));) { await prep(j); paint(); if (j.st === 'send') up.push(upload(j).then(paint)); } await Promise.all(up);
      const L = mine().filter(x => x.st === 'send'); if (L.length) { let i = 0; await Promise.all([0, 1, 2].map(async () => { while (i < L.length) { await upload(L[i++]); paint(); } })); if (!mine().some(x => x.st === 'send' || x.st === 'prep') && mine().some(x => x.st === 'read')) toast('Enviado. Ya podés cerrar la app.'); }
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
    if (k === 'servicio') { if (isPdf(j.file) && !ctx.billPdf) fail(j, 'pdfsvc'); else Object.assign(j, { loc: 1, force: 'factura', st: 'wait' }); return; }
    if (!raw || !KINDS[k] || !((raw.rows || []).length + (raw.offers || []).length)) { fail(j, 'nada'); return; }
    Object.assign(j, { raw, kind: k, res: shape(raw, k, ctx.storeId), st: 'ok', why: '' });
  }
  // Aviso al terminar; si la app quedó atrás y los avisos están permitidos, también en el celular
  function told(j) {
    const ok = J.some(x => x.b === j.b && x.st === 'ok'), t = ok ? '✓ Lectura lista para revisar' : 'No pude leer el archivo'; toast(t);
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(r => r && r.showNotification('Cargar con IA', { body: t, tag: 'ia', icon: 'icons/icon-192.png', badge: 'badge-96.png', data: { cat: 'ia' } })).catch(() => { });
  }
  function add(files, o, svc) {
    const ai = aiOn() && !svc, all = [...files], F = all.filter(f => isImg(f) || ((ai || (svc && ctx.billPdf)) && isPdf(f))); if (!F.length) { if (all.length) toast(all.some(isPdf) ? 'Para esto hace falta una foto' : 'Elegí fotos o un PDF'); return; }
    const big = F.filter(f => isPdf(f) && f.size > 15e6); if (big.length) { toast('Ese PDF pesa más de 15 MB. Partilo en dos.'); if (big.length === F.length) return; } const b = uid(), L = F.filter(f => !big.includes(f));
    const N = L.map(f => ({ id: uid(), who: who(), b, file: f, o: o || {}, ...(ai ? { st: 'prep', rid: crypto.randomUUID() } : { st: 'wait', loc: 1, ...(svc ? { force: 'factura' } : {}) }) })); J.push(...N); closeModal(); paint();
    Promise.all(N.map(save)).then(() => { if (!ai) { run(); return; } flush(); ctx.queue(b, N.map(j => j.rid), N.length); }); toast(ai ? 'Enviando. Te aviso cuando puedas cerrar.' : 'Leyendo. Podés seguir con otra cosa.');
  }

  /* ---------- pantalla ---------- */
  function paint() {
    let p = document.getElementById('iap'); const M = mine(), W = M.filter(going), up = W.filter(j => j.st === 'prep' || j.st === 'send').length, rd = W.filter(j => j.st === 'read').length, G = groups(), bad = M.filter(j => j.st === 'err').length;
    if (!W.length && !G.length && !bad) { if (p) p.remove(); } else {
      if (!p) { p = document.createElement('button'); p.id = 'iap'; p.type = 'button'; p.onclick = () => { const g = groups(); if (g.length === 1 && !mine().some(j => j.st !== 'ok')) check(g[0]); else open(); }; document.body.appendChild(p); }
      p.className = W.length ? '' : G.length ? 'ok' : 'bad'; p.textContent = up ? `⬆️ Enviando ${many(up, 'archivo', 'archivos')}…` : rd === W.length && rd ? `✨ Leyendo ${rd} · ya podés cerrar` : W.length ? `✨ Leyendo ${W.length}${pc ? ` · ${pc}%` : '…'}` : G.length ? `✓ ${G.length === 1 ? title(G[0])[0] : G.length + ' lecturas'} · Revisar` : '⚠️ No pude leer un archivo';
    }
    if (panel && panel.isConnected && !(panel.contains(document.activeElement) && document.activeElement.tagName === 'SELECT')) panel.innerHTML = list();
  }
  const kinds = g => { const j = J.find(x => x.id === g.ids[0]) || {}, pdf = j.file && isPdf(j.file); return Object.entries(KINDS).filter(([k]) => k === g.kind || (k === 'factura' ? !pdf || ctx.billPdf : aiOn() || k === 'ticket')); };
  const list = () => {
    const M = mine(), G = groups(), E = M.filter(j => j.st === 'err'), up = M.filter(j => j.st === 'prep' || j.st === 'send').length, rd = M.filter(j => j.st === 'read').length, lo = M.filter(j => j.st === 'wait' || j.st === 'run').length, w = (i, a, b) => `<div class="iar"><i>${i}</i><span><b>${a}</b><small>${b}</small></span></div>`;
    return (up ? w('⬆️', `Enviando ${many(up, 'archivo', 'archivos')}`, 'No cierres la app todavía') : '') + (rd ? w('✨', `Leyendo ${many(rd, 'archivo', 'archivos')}`, 'Ya podés cerrar la app') : '') + (lo ? w('⏳', `Leyendo ${many(lo, 'foto', 'fotos')} en este celu`, pc ? pc + '% de la actual' : 'Dejá la app abierta') : '') +
      G.map((g, i) => { const [t, s] = title(g); return `<div class="iar ok"><i>${KINDS[g.kind][0]}</i><span><b>${esc(t)}</b><small>${esc(s)}</small><select data-iak="${i}" aria-label="Qué es">${kinds(g).map(([k, v]) => `<option value="${k}"${k === g.kind ? ' selected' : ''}>${v[1]}</option>`).join('')}</select></span><button type="button" class="btn sm" data-iago="${i}">Revisar</button><button type="button" class="x" data-iarm="${i}" aria-label="Descartar ${esc(t)}">✕</button></div>`; }).join('') +
      E.map(j => `<div class="iar bad"><i>⚠️</i><span><b>${j.ask ? 'No se envió' : 'No se pudo leer'}</b><small>${esc(j.why)}</small></span><button type="button" class="btn sec sm" data-iare="${esc(j.id)}">${j.ask ? 'Es de compras' : 'Reintentar'}</button><button type="button" class="x" data-iaer="${esc(j.id)}" aria-label="Descartar">✕</button></div>`).join('');
  };
  function check(g) {
    const of = g.kind === 'ofertas', li = g.kind === 'lista' || g.kind === 'stock'; closeModal();
    setTimeout(() => review[g.kind]({ res: g.res, o: g.o, offers: of ? unite(g.res.map(r => r.offers)) : [], rows: li ? joinRows(g.res.map(r => r.rows)) : [], dest: g.kind, cut: g.res.some(r => r.cut), date: g.res.map(r => r.date).find(Boolean) || '', store: of || li ? g.o.name || shop(g.res.map(r => r.store)) : '', done: () => drop(g.ids) }), 0);
  }
  const again = j => { if (j.ask) { j.okd = 1; j.ask = 0; } j.why = ''; j.n = 0; if (j.loc || !aiOn()) j.st = 'wait'; else { j.rid = crypto.randomUUID(); j.st = 'prep'; } save(j); };
  function turn(g, k) {   // corregir qué es: lo que leyó Google se reacomoda sin volver a leer
    J.filter(j => g.ids.includes(j.id)).forEach(j => { if (k === 'factura') Object.assign(j, { loc: 1, force: k, res: null, st: 'wait' }); else if (j.raw) Object.assign(j, { kind: k, res: shape(j.raw, k, ctx.storeId) }); else { j.okd = 1; j.loc = aiOn() ? 0 : 1; j.force = aiOn() ? '' : k; j.res = null; again(j); return; } save(j); }); paint(); run(); next();
  }
  // o: { stock: viene de Stock, pid/name: precios de un comercio puntual }
  function open(o = {}) {
    const ai = aiOn() && !o.svc, nt = ai && ctx.notif && !ctx.notif.on();
    openModal({
      title: '✨ Cargar con IA', body: `<div class="ciabox"><b>${o.name ? esc(o.name) : ai ? 'Compras y precios' : 'Sacá o elegí fotos'}</b><p class="mut">${o.svc ? 'Facturas de servicios. Se leen en este celu, no van a Google.' : !ai ? 'Tickets o facturas. Reconozco qué es cada una.' : o.name ? 'Ofertas, carteles, pizarras o su lista de precios.' : 'Tickets, ofertas, carteles y listas de precios o de stock.'}</p><div class="cshot"><label class="btn">📷 Sacar foto<input type="file" accept="image/*" capture="environment" data-ia></label><label class="btn sec">${ai ? '📁 Fotos o PDF' : '🖼️ Elegir fotos'}<input type="file" accept="image/*${ai || (o.svc && ctx.billPdf) ? ',application/pdf' : ''}" multiple data-ia></label></div></div>${ai && !o.name ? `<label class="iasv"><i>💡</i><span><b>Factura de servicio</b><small>Se lee en este celu, no va a Google</small></span><input type="file" accept="image/*${ctx.billPdf ? ',application/pdf' : ''}" data-iasv></label>` : ''}${nt ? '<button type="button" class="iasv" data-iant><i>🔔</i><span><b>Avisarme al terminar</b><small>Activá los avisos en este celu</small></span></button>' : ''}<div data-ial>${list()}</div>`,
      onOpen: el => {
        panel = el.querySelector('[data-ial]'); el.querySelectorAll('[data-ia]').forEach(i => i.addEventListener('change', () => add(i.files, o, !!o.svc))); const sv = el.querySelector('[data-iasv]'), nb = el.querySelector('[data-iant]'); if (sv) sv.addEventListener('change', () => add(sv.files, o, true)); if (nb) nb.onclick = () => { closeModal(); setTimeout(() => ctx.notif.ask(), 0); };
        panel.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset, G = groups(); if ('iago' in d) check(G[+d.iago]); else if ('iarm' in d) drop(G[+d.iarm].ids); else if ('iaer' in d) drop([d.iaer]); else if ('iare' in d) { const j = J.find(x => x.id === d.iare); if (j) { again(j); paint(); run(); next(); } } });
        panel.addEventListener('change', e => { const s = e.target.closest('[data-iak]'); if (!s) return; s.blur(); turn(groups()[+s.dataset.iak], s.value); });
      }
    });
  }
  // Al entrar o volver: retoma lo que quedó y retira lo que Google ya leyó
  async function resume() {
    const w = who(); if (!w || loaded === w) return; loaded = w; const L = await idb('readonly', s => s.getAll());
    (L || []).filter(j => j.who === w && !J.some(x => x.id === j.id)).forEach(j => { if (j.st === 'run') j.st = 'wait'; J.push(j); }); paint(); run(); await poll(); next();
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && mine().some(j => j.st === 'read' || j.st === 'send')) poll().then(next); });
  return { open, resume };
}
