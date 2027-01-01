// "Cargar con IA": una sola entrada para tickets, ofertas, carteles y facturas de servicios. Cada foto se lee en segundo plano, se reconoce qué es y queda lista para revisar. Nada se guarda sin revisión.
// Las fotos pendientes viven en IndexedDB de este celular: si se cierra la app, la lectura sigue al volver. Se borran al guardar o descartar.
import { CHANGOMAS, alike } from './tickets.js';
import { clean, unite, shop } from './ofertas.js';
const KINDS = { ticket: ['🧾', 'Ticket de compra'], ofertas: ['🔥', 'Ofertas o cartel'], factura: ['💡', 'Factura de servicio'] };
const low = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const MARKS = [/c\.?\s?u\.?\s?i\.?\s?t/, /consumidor final/, /\b(tique|ticket)\b/, /factura\s*["']?[abc]\b/, /\bcajer[oa]\b|\bcaja\b/, /\bi\.?v\.?a\b/, /\bvuelto\b|\befectivo\b|\bsu pago\b/, /ing(resos)?\.? brutos|inicio de actividades|\bcae\b|p\.?v\.? ?n/, /\bsubtotal\b|cant\.? ?art/];
const SERV = /camuzzi|\bedes\b|edenor|edesur|metrogas|naturgy|\babsa\b|\baysa\b|bvnet|bahia ?vision|liquidacion de servicio|codigo de pago electronico|proximo vencimiento|red link|banelco/;
// Qué es, por el texto leído. '' = no parece ticket ni factura: se prueba como oferta
export function sort(text) { const t = low(text); if (CHANGOMAS.test(text)) return 'ticket'; const n = MARKS.filter(m => m.test(t)).length; if (SERV.test(t) && /venc|vto/.test(t)) return 'factura'; return n >= 2 || (n === 1 && /\btotal\b/.test(t)) ? 'ticket' : ''; }
// Fotos de la misma tanda: las del mismo ticket y las del mismo comercio van juntas
export function group(R) {
  const out = []; for (const r of R) {
    const g = out.find(x => x.kind === r.kind && (r.kind === 'ticket' ? x.res.every(y => (!y.store || !r.res.store || y.store === r.res.store) && (!y.date || !r.res.date || y.date === r.res.date) && !(y.total > 0 && r.res.total > 0 && Math.abs(y.total - r.res.total) > 1)) : r.kind === 'ofertas' ? x.res.every(y => !y.store || !r.res.store || alike(y.store, r.res.store) > .6) : false));
    if (g) { g.res.push(r.res); g.ids.push(r.id); } else out.push({ kind: r.kind, res: [r.res], ids: [r.id] });
  } return out;
}

const db = () => new Promise((ok, no) => { const r = indexedDB.open('cuentas-ia', 1); r.onupgradeneeded = () => r.result.createObjectStore('f', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const idb = async (mode, fn) => { try { const d = await db(); return await new Promise((ok, no) => { const t = d.transaction('f', mode), q = fn(t.objectStore('f')); t.oncomplete = () => { d.close(); ok(q && q.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; }); } catch (e) { console.warn('ia', e); return null; } };

export function initIA(ctx) {
  const { openModal, closeModal, toast, esc, uid, ocr, parseTicket, readOffers, aiOn, review } = ctx;
  // { id, who, b: tanda, file, st: 'wait' | 'run' | 'ok' | 'err', kind, force, res, o: { stock, pid, name } }
  let J = [], busy = false, pc = 0, panel = null, loaded = '';
  const who = () => ctx.who(), mine = () => J.filter(j => j.who === who()), save = j => idb('readwrite', s => s.put({ ...j })), drop = ids => { J = J.filter(j => !ids.includes(j.id)); idb('readwrite', s => { ids.forEach(i => s.delete(i)); }); paint(); };
  // Lo listo se muestra cuando terminó toda su tanda, así un ticket en varias fotos llega entero
  const groups = () => { const M = mine(), B = new Map(); M.forEach(j => (B.get(j.b) || B.set(j.b, []).get(j.b)).push(j)); return [...B.values()].filter(L => L.every(j => j.st === 'ok' || j.st === 'err')).flatMap(L => group(L.filter(j => j.st === 'ok')).map(g => ({ ...g, o: L[0].o || {} }))); };
  const title = g => { const n = g.ids.length > 1 ? ` · ${g.ids.length} fotos` : ''; if (g.kind === 'ticket') { const s = g.res.map(r => r.store).find(Boolean), L = g.res.reduce((a, r) => a + r.lines.length, 0); return [s ? ctx.storeName(s) : 'Ticket', `${L} ${L === 1 ? 'renglón' : 'renglones'}${n}`]; } if (g.kind === 'ofertas') { const q = unite(g.res.map(r => r.offers)).length; return [g.o.name || shop(g.res.map(r => r.store)) || 'Comercio sin nombre', `${q} ${q === 1 ? 'precio' : 'precios'}${n}`]; } return [ctx.svcName(g.res[0]) || 'Factura', g.res[0].amt ? ctx.fmt(g.res[0].amt) : 'Completar importe']; };

  async function read(j) {
    let text = null, why = ''; const k0 = j.force || '', onPc = p => { pc = p; paint(); };
    if (k0 !== 'ofertas') try { text = await ocr(j.file, onPc); } catch (e) { why = 'red'; if (k0) throw e; }
    const kind = k0 || (text == null ? '' : sort(text)), tk = () => { const r = parseTicket(text || ''); return { lines: r.lines, total: r.total || 0, date: r.date || '', store: r.store || '' }; };
    if (kind === 'factura') return ['factura', await ctx.readBill(j.file, text)];
    if (kind === 'ticket') return ['ticket', tk()];
    if (aiOn()) { const r = clean(await readOffers(j.file)); if (r.offers.length || k0) return ['ofertas', r]; }
    else if (k0) throw new Error('apagada');
    if (text == null) throw new Error(why); const t = tk(); if (t.lines.length) return ['ticket', t]; throw new Error('nada');
  }
  async function run() {
    if (busy) return; busy = true;
    try { for (let j; (j = mine().find(x => x.st === 'wait'));) {
      j.st = 'run'; pc = 0; paint();
      try { [j.kind, j.res] = await read(j); j.st = 'ok'; j.why = ''; } catch (e) { console.error(e); j.st = 'err'; j.why = e.message === 'limite' ? 'Se llegó al límite de hoy. Probá más tarde.' : e.message === 'nada' ? 'No encontré datos en la foto.' : 'No se pudo leer. Revisá la conexión.'; }
      if (J.includes(j)) await save(j); paint();
      if (!mine().some(x => x.b === j.b && (x.st === 'wait' || x.st === 'run'))) told(j);
    } } finally { busy = false; paint(); }
  }
  // Aviso al terminar; si la app quedó atrás y los avisos están permitidos, también en el celular
  function told(j) {
    const ok = mine().some(x => x.b === j.b && x.st === 'ok'), t = ok ? '✓ Lectura lista para revisar' : 'No pude leer la foto'; toast(t);
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(r => r && r.showNotification('Cargar con IA', { body: t, tag: 'ia' })).catch(() => { });
  }
  function add(files, o) {
    const F = [...files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)); if (!F.length) return; const b = uid();
    F.forEach(f => { const j = { id: uid(), who: who(), b, file: f, st: 'wait', o: o || {}, ...(o && o.pid ? { force: 'ofertas' } : {}) }; J.push(j); save(j); }); closeModal(); toast(F.length === 1 ? 'Leyendo la foto. Podés seguir con otra cosa.' : `Leyendo ${F.length} fotos. Podés seguir con otra cosa.`); paint(); run();
  }

  /* ---------- pantalla ---------- */
  function paint() {
    let p = document.getElementById('iap'); const M = mine(), W = M.filter(j => j.st === 'wait' || j.st === 'run').length, G = groups(), bad = M.filter(j => j.st === 'err').length;
    if (!W && !G.length && !bad) { if (p) p.remove(); } else {
      if (!p) { p = document.createElement('button'); p.id = 'iap'; p.type = 'button'; p.onclick = () => { const g = groups(); if (g.length === 1 && !mine().some(j => j.st !== 'ok')) check(g[0]); else open(); }; document.body.appendChild(p); }
      p.className = W ? '' : G.length ? 'ok' : 'bad'; p.textContent = W ? `✨ Leyendo ${W === 1 ? '1 foto' : W + ' fotos'}${pc ? ` · ${pc}%` : '…'}` : G.length ? `✓ ${G.length === 1 ? title(G[0])[0] : G.length + ' lecturas'} · Revisar` : '⚠️ No pude leer una foto';
    }
    if (panel && panel.isConnected) panel.innerHTML = list();
  }
  const list = () => {
    const M = mine(), W = M.filter(j => j.st === 'wait' || j.st === 'run'), G = groups(), E = M.filter(j => j.st === 'err'); if (!M.length) return '';
    return (W.length ? `<div class="iar"><i>⏳</i><span><b>Leyendo ${W.length === 1 ? '1 foto' : W.length + ' fotos'}</b><small>${pc ? pc + '% de la actual' : 'Podés cerrar esto y seguir'}</small></span></div>` : '') +
      G.map((g, i) => { const [t, s] = title(g); return `<div class="iar ok"><i>${KINDS[g.kind][0]}</i><span><b>${esc(t)}</b><small>${esc(s)}</small><select data-iak="${i}" aria-label="Qué es">${Object.entries(KINDS).filter(([k]) => k !== 'ofertas' || aiOn() || g.kind === k).map(([k, v]) => `<option value="${k}"${k === g.kind ? ' selected' : ''}>${v[1]}</option>`).join('')}</select></span><button type="button" class="btn sm" data-iago="${i}">Revisar</button><button type="button" class="x" data-iarm="${i}" aria-label="Descartar ${esc(t)}">✕</button></div>`; }).join('') +
      E.map(j => `<div class="iar bad"><i>⚠️</i><span><b>No se pudo leer</b><small>${esc(j.why)}</small></span><button type="button" class="btn sec sm" data-iare="${esc(j.id)}">Reintentar</button><button type="button" class="x" data-iaer="${esc(j.id)}" aria-label="Descartar">✕</button></div>`).join('');
  };
  function check(g) { closeModal(); setTimeout(() => review[g.kind]({ res: g.res, o: g.o, offers: g.kind === 'ofertas' ? unite(g.res.map(r => r.offers)) : [], store: g.kind === 'ofertas' ? g.o.name || shop(g.res.map(r => r.store)) : '', done: () => drop(g.ids) }), 0); }
  // o: { stock: viene de Stock, pid/name: ofertas de un comercio puntual }
  function open(o = {}) {
    openModal({
      title: '✨ Cargar con IA', body: `<div class="ciabox"><b>${o.name ? esc(o.name) : 'Sacá o elegí fotos'}</b><p class="mut">${o.name ? 'Ofertas, carteles o pizarras.' : `Tickets, ${aiOn() ? 'ofertas, carteles ' : ''}o facturas. Reconozco qué es cada una.`}</p><div class="cshot"><label class="btn">📷 Sacar foto<input type="file" accept="image/*" capture="environment" data-ia></label><label class="btn sec">🖼️ Elegir fotos<input type="file" accept="image/*" multiple data-ia></label></div></div><div data-ial>${list()}</div>`,
      onOpen: el => {
        panel = el.querySelector('[data-ial]'); el.querySelectorAll('[data-ia]').forEach(i => i.addEventListener('change', () => add(i.files, o)));
        panel.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset, G = groups(); if ('iago' in d) check(G[+d.iago]); else if ('iarm' in d) drop(G[+d.iarm].ids); else if ('iaer' in d) drop([d.iaer]); else if ('iare' in d) { const j = J.find(x => x.id === d.iare); if (j) { j.st = 'wait'; save(j); paint(); run(); } } });
        panel.addEventListener('change', e => { const s = e.target.closest('[data-iak]'); if (!s) return; const g = groups()[+s.dataset.iak]; J.filter(j => g.ids.includes(j.id)).forEach(j => { Object.assign(j, { st: 'wait', force: s.value, res: null }); save(j); }); paint(); run(); });
      }
    });
  }
  // Al entrar: retoma lo que quedó de otra vez
  async function resume() { const w = who(); if (!w || loaded === w) return; loaded = w; const L = await idb('readonly', s => s.getAll()); (L || []).filter(j => j.who === w && !J.some(x => x.id === j.id)).forEach(j => { if (j.st === 'run') j.st = 'wait'; J.push(j); }); paint(); run(); }
  return { open, resume };
}
