// Carga por voz: escucha, separa en productos y muestra un renglón editable por producto antes de guardar.
// El reconocimiento es el del navegador (gratis). Si no lo tiene, se usa el micrófono del teclado sobre el mismo cuadro.
import { Ic, money } from './iconos.js';
import { norm, plata } from './compras.js';

const r3 = n => Math.round(n * 1000) / 1000;
const NW = { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900, doscientas: 200, trescientas: 300, cuatrocientas: 400, quinientas: 500, seiscientas: 600, setecientas: 700, ochocientas: 800, novecientas: 900 };
const UN = { kilo: 'kg', kilos: 'kg', kg: 'kg', kgs: 'kg', k: 'kg', gramo: 'g', gramos: 'g', gr: 'g', grs: 'g', g: 'g', litro: 'l', litros: 'l', lt: 'l', lts: 'l', l: 'l', mililitros: 'ml', ml: 'ml', cc: 'ml', centimetros: 'ml' };
const PACK = /^(paquetes?|unidad(es)?|cajas?|latas?|botellas?|bolsas?|sachets?|potes?|frascos?|packs?|sobres?|bandejas?|atados?|maples?)$/;
const MARK = /^(a|por|sale|salen|salio|salieron|cuesta|cuestan|costo|costaron|vale|valen|precio|pague|\$)$/;
const JUNK = /^(de|del|y|e|a|por|con|el|la|los|las|un|una|unos|unas|tambien|despues|luego|cada|sale|precio|\$)$/;

// Pasa las palabras numéricas a números: "dos mil trescientos" → 2300
function tokens(text) {
  const raw = String(text || '').replace(/([\d\s])[-−–]\s*(?=\$?\s*\d)/g, '$1 menos ').replace(/(\d)\s*%/g, '$1 % ').replace(/\$\s*/g, ' $ ').replace(/(\d)\s*(kgs?|kilos?|gramos|grs?|g|lts?|litros?|l|ml|cc)\b/gi, '$1 $2').replace(/([,;])(?!\d)/g, ' $1 ').replace(/\.(?=\s|$)/g, ' ; ').replace(/\n+/g, ' ; ').split(/\s+/).filter(Boolean), out = [];
  let c = null;   // número en armado: { v, w: palabras, big: vino de "mil" }
  const end = () => { if (c) { out.push({ n: r3(c.v), t: c.w.join(' ') }); c = null; } };
  raw.forEach((t, i) => {
    const k = norm(t), next = norm(raw[i + 1]);
    if (k === 'mil') { if (c && c.v < 1000) { c.v = (c.v || 1) * 1000; c.w.push(t); c.big = true; } else { end(); c = { v: 1000, w: [t], big: true }; } return; }
    if (k === 'y' && c && c.word && c.v % 10 === 0 && c.v % 100 >= 30 && NW[next] > 0 && NW[next] < 10) { c.w.push(t); c.y = true; return; }
    const dig = /^\d[\d.,]*$/.test(k), v = dig ? plata(k.replace(/[.,]$/, '')) : NW[k];
    if (v === undefined) { end(); out.push({ t, k }); return; }
    const fits = c && Number.isInteger(v) && v > 0 && c.v % 10 ** String(v).length === 0 && (c.big || (!dig && c.word && (c.y || (c.v % 100 === 0 && v < 100))));
    if (fits) { c.v += v; c.w.push(t); c.word = !dig; c.y = false; if (v < 1000) c.big = c.big && v >= 100; if (!c.big && !dig) c.word = true; }
    else { end(); c = { v, w: [t], word: !dig }; }
  });
  end(); return out;
}
// Texto dictado → [{ name, q, size, unit, p }]
export function parseVoice(text) {
  const T = tokens(text), out = []; let x = null;
  const fresh = () => ({ w: [], q: null, m: null, u: '', p: null, tot: false }), has = o => o.w.some(w => !JUNK.test(norm(w)));
  const flush = () => {
    if (x && has(x)) {
      while (x.w.length && JUNK.test(norm(x.w[0])) && x.w.length > 1 && !/^(la|el|los|las)$/.test(norm(x.w[0]))) x.w.shift(); while (x.w.length > 1 && JUNK.test(norm(x.w[x.w.length - 1]))) x.w.pop();
      let name = x.w.join(' ').trim(); name = name.charAt(0).toUpperCase() + name.slice(1);
      let q = x.q, size = x.m || 1, unit = x.u || 'un'; if (unit === 'kg' && q == null) { q = size; size = 1; } q = q || 1; let p = x.p || 0; if (x.tot && p) p = Math.round(p / q * 100) / 100;
      out.push({ name, q: r3(q), size: r3(size), unit, p });
    }
    x = fresh();
  };
  x = fresh();
  const at = i => T[i] || {}, isU = i => at(i).k && UN[at(i).k];
  for (let i = 0; i < T.length; i++) {
    const t = T[i], k = t.k;
    // "4.999 menos 1.249,75", "menos 20 por ciento", "con descuento de 500": baja el precio del producto que se venía diciendo
    if (x.p != null) {
      let j = i, off = false; while (/^([,;]|coma|punto|y|con|un|una|de|del|el|\$|menos|descuento|desc|rebaja|bonificacion)$/.test(at(j).k || '') || (at(j).n === 1 && /^(descuento|rebaja)$/.test(at(j + 1).k || ''))) { if (/^(menos|descuento|desc|rebaja|bonificacion)$/.test(at(j).k || '')) off = true; j++; }
      if (off && at(j).n != null) { const n = at(j).n, pc = at(j + 1).k === '%' ? 1 : at(j + 1).k === 'por' && at(j + 2).n === 100 ? 2 : 0; x.p = Math.max(0, Math.round((pc ? x.p * (1 - n / 100) : x.p - n) * 100) / 100); i = j + pc; if (!pc && at(i + 1).k === 'pesos') i++; if (/^de$/.test(at(i + 1).k || '') && at(i + 2).k === 'descuento') i += 2; else if (at(i + 1).k === 'descuento') i++; continue; }
    }
    if (k === ';' || /^(siguiente|punto|coma)$/.test(k || '') && k !== 'coma') { flush(); continue; }
    if (k === ',' || k === 'coma') {
      const j = i + 1, a = at(j); if (!has(x)) continue; if (x.p != null) { if (!/^(el|la|cada|en|c\/u)$/.test(a.k || '') || !(isU(j + 1) || /^(uno|una|unidad|total)$/.test(at(j + 1).k || at(j + 1).t || ''))) flush(); continue; }
      if (a.n != null) { const b = at(j + 1); if (!(isU(j + 1) || PACK.test(b.k || '') || !b.t || /^([,;]|pesos|a|por|y)$/.test(b.k || '') || a.n >= 100)) flush(); }
      else if (a.k && !MARK.test(a.k) && !/^(medio|media|cuarto|kilo|litro)$/.test(a.k)) flush();
      continue;
    }
    if (k === 'medio' || k === 'media' || k === 'cuarto' || (t.n === 3 && at(i + 1).k === 'cuartos')) {
      let j = i + (t.n === 3 ? 2 : 1); const v = t.n === 3 ? .75 : k === 'cuarto' ? .25 : .5; if (at(j).k === 'de') j++;
      if (isU(j)) { if (x.p != null) flush(); x.m = v; x.u = UN[at(j).k]; i = j; continue; } if (at(j).k === 'docena') { if (x.p != null) flush(); x.q = 6; i = j; continue; }
    }
    if (k === 'y' && x.m != null && x.p == null && /^(medio|media|cuarto)$/.test(at(i + 1).k || '')) { x.m += at(i + 1).k === 'cuarto' ? .25 : .5; i++; continue; }
    if (t.n != null) {
      const j = i + 1, prev = at(i - 1).k || '', b = at(j).k || '';
      if (b === 'pesos' || prev === '$' || (MARK.test(prev) && !isU(j) && !PACK.test(b) && x.w.length && !(t.n < 10 && b))) {
        if (MARK.test(norm(x.w[x.w.length - 1]))) x.w.pop(); if (x.p != null) flush(); x.p = t.n; if (b === 'pesos') i++;
        // "el kilo", "cada uno", "en total"
        const c = at(i + 1), d = at(i + 2); if (/^(el|la|por|cada|c\/u|en)$/.test(c.k || '')) { if (d.k === 'total') { x.tot = true; i += 2; } else if (d.k && UN[d.k]) { if (!x.u) { x.u = UN[d.k]; } i += 2; } else if (d.n === 1 || /^(unidad|uno|una|paquete)$/.test(d.k || '')) i += 2; else if (c.k === 'c/u') i++; } continue;
      }
      if (/^docenas?$/.test(b)) { if (x.p != null) flush(); x.q = t.n * 12; i = j; if (at(i + 1).k === 'de') i++; continue; }
      if (isU(j)) { if (x.p != null) flush(); if (MARK.test(norm(x.w[x.w.length - 1]))) x.w.pop(); x.m = t.n; x.u = UN[b]; i = j; if (!x.w.length && at(i + 1).k === 'de') i++; continue; }
      if (PACK.test(b)) { if (x.p != null || (has(x) && x.q != null)) flush(); x.q = t.n; i = j; if (at(i + 1).k === 'de') i++; continue; }
      if (t.n >= 100 && has(x) && x.p == null) { x.p = t.n; continue; }
      if (x.p != null) flush();
      if (!has(x)) { x.q = t.n; x.w = []; continue; }
      if (x.q == null && (!b || /^[,;]$/.test(b) || MARK.test(b) || at(j).n != null)) { x.q = t.n; continue; }
      x.w.push(t.t); continue;
    }
    if (UN[k] && at(i + 1).k === 'y' && /^(medio|media)$/.test(at(i + 2).k || '') && !has(x) || (UN[k] && at(i + 1).k === 'y' && x.p != null && /^(medio|media)$/.test(at(i + 2).k || ''))) { flush(); x.m = 1.5; x.u = UN[k]; i += 2; continue; }
    if (UN[k] && !x.u && x.p == null && has(x) && k.length > 2) { x.m = 1; x.u = UN[k]; continue; }
    if (x.p != null && !JUNK.test(k)) flush(); if (x.p != null && k === 'y') { flush(); continue; }
    if (!(k === '$')) x.w.push(t.t);
  }
  flush(); return out;
}
export const fmtSize = l => l.unit === 'un' ? '' : (l.size === 1 && l.unit === 'kg' ? 'kg' : `${String(l.size).replace('.', ',')} ${l.unit}`);
export function readSize(s) { const m = norm(s).match(/^(\d+(?:[.,]\d+)?)?\s*([a-z]+)?$/), u = m && m[2] && UN[m[2]]; return u ? { size: m[1] ? plata(m[1].replace('.', ',')) || 1 : 1, unit: u } : { size: 1, unit: 'un' }; }

/* ventana: primero se dicta, después se revisa. ok(renglones) al confirmar */
export function openDictado({ esc, fmt, toast, title = 'Dictar', label = 'Cargar', prices = true, match, loaded, ok }) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, el = document.createElement('div'); let rows = [], rec = null, on = false, base = '', wake = 0;
  el.className = 'ov cdict'; el.innerHTML = `<div class="sheet" role="dialog" aria-label="${esc(title)}"><div class="sh-h"><h2>${esc(title)}</h2><button type="button" class="x" data-x aria-label="Cerrar">${Ic.x}</button></div><div class="sh-b"></div><div class="sh-f"></div></div>`;
  const B = el.querySelector('.sh-b'), F = el.querySelector('.sh-f'), $ = s => el.querySelector(s);
  const stop = () => { on = false; if (rec) { try { rec.stop(); } catch (e) { } } }, close = () => { stop(); el.remove(); if (!document.querySelector('.ov')) document.body.classList.remove('noscroll'); };
  const paintMic = () => { const b = $('[data-mic]'); if (b) { b.classList.toggle('on', on); b.innerHTML = on ? `${Ic.stop} Listo` : `${Ic.mic} Hablar`; } };
  // Algunos celulares repiten lo ya dicho en cada resultado: se queda solo el más largo
  const heard = R => { const a = []; for (const r of R) { const t = r[0].transcript.trim(); if (!t) continue; const l = a[a.length - 1]; if (l && norm(t).startsWith(norm(l))) a[a.length - 1] = t; else a.push(t); } return a.join(', '); };
  function listen() {
    const ta = $('textarea'); base = ta.value.trim(); rec = new SR(); rec.lang = 'es-AR'; rec.continuous = true; rec.interimResults = true; const t0 = Date.now();
    rec.onresult = e => { const t = heard(e.results); ta.value = base + (base && t ? ', ' : '') + t; ta.scrollTop = ta.scrollHeight; };
    rec.onerror = e => { if (e.error === 'no-speech' || e.error === 'aborted') return; on = false; toast(/not-allowed|service/.test(e.error) ? 'Sin permiso para el micrófono. Usá el del teclado.' : e.error === 'network' ? 'Sin conexión para dictar' : 'No se pudo escuchar'); paintMic(); };
    rec.onend = () => { if (!el.isConnected) return; if (on && Date.now() - t0 > 400) { clearTimeout(wake); wake = setTimeout(() => on && listen(), 150); return; } const was = on; on = false; paintMic(); if (!was && ta.isConnected && el.dataset.go) { delete el.dataset.go; review(); } };
    try { rec.start(); } catch (e) { on = false; paintMic(); }
  }
  // Si el navegador no avisa que terminó, se sigue igual
  const finish = () => { el.dataset.go = '1'; stop(); paintMic(); setTimeout(() => { if (el.isConnected && el.dataset.go) { delete el.dataset.go; review(); } }, 1500); };
  // Reconoce cada renglón contra el stock y las listas; se puede cambiar en la vista previa
  const spot = r => { if (!match || r.own) return; r.opts = r.name ? match(r) : []; r.pick = r.opts.findIndex(o => o.sure); };
  const sel = r => !match || !r.opts || !r.opts.length ? '' : `<select class="csel cvm ${r.pick >= 0 ? 'on' : ''}" data-m aria-label="Qué producto es ${esc(r.name)}"><option value="-1">Como lo dije: ${esc(r.name)}</option>${r.opts.map((o, i) => `<option value="${i}"${i === r.pick ? ' selected' : ''}>${o.kind === 'stock' ? 'En casa: ' : ''}${esc(o.name)}${o.store ? ` · ${esc(o.store)} ${fmt(o.p)}` : ''}</option>`).join('')}</select>`;
  const review = () => { const ta = $('textarea'), N = ta ? parseVoice(ta.value) : []; if (!N.length && !rows.length) { toast('No entendí ningún producto'); return; } N.forEach(spot); rows = [...rows, ...N]; list(); };
  function talk() {
    B.innerHTML = `${SR ? '<button type="button" class="btn wide cmic" data-mic></button>' : ''}<textarea rows="5" aria-label="Lo que dictaste" placeholder="Papas 1 kilo a 1500, 2 leches La Serenísima 1 litro a 2400"></textarea>${SR ? '' : '<p class="mut">Tocá el cuadro y usá el micrófono del teclado.</p>'}`;
    F.innerHTML = `${rows.length ? '<button type="button" class="btn sec" data-back>Volver</button>' : ''}<button type="button" class="btn" data-see>Ver la lista</button>`; paintMic();
  }
  function list() {
    B.innerHTML = `<div class="cvh"><span>Producto</span><span>Cant.</span><span>Medida</span>${prices ? '<span>Precio</span>' : ''}<span></span></div><div data-rows>${rows.map((r, i) => `<div class="cvr" data-i="${i}"><input type="text" data-f="name" value="${esc(r.name)}" aria-label="Producto"><input type="text" data-f="q" inputmode="decimal" value="${String(r.q).replace('.', ',')}" aria-label="Cantidad"><input type="text" data-f="z" value="${esc(fmtSize(r))}" placeholder="u" aria-label="Medida">${prices ? money(`<input type="text" data-f="p" inputmode="decimal" value="${r.p ? r.p.toLocaleString('es-AR', { maximumFractionDigits: 2 }) : ''}" placeholder="0" aria-label="Precio">`) : ''}<button type="button" data-del aria-label="Quitar ${esc(r.name)}">${Ic.x}</button>${sel(r)}</div>`).join('')}</div><button type="button" class="btn sec sm" data-more>${Ic.mic} Seguir dictando</button>`;
    foot();
  }
  const foot = () => { const s = rows.reduce((a, r) => a + r.q * r.p, 0); F.innerHTML = `${prices && s ? `<div class="cvt">Total <b>${fmt(s)}</b></div>` : ''}<button type="button" class="btn" data-ok${rows.length ? '' : ' disabled'}>${label} (${rows.length})</button>`; };
  el.addEventListener('change', e => { const c = e.target.closest('.cvr'); if (!c) return; const r = rows[+c.dataset.i]; if (e.target.matches('[data-m]')) { r.pick = +e.target.value; r.own = 1; e.target.classList.toggle('on', r.pick >= 0); } else if (e.target.dataset.f === 'name') { r.own = 0; spot(r); const o = c.querySelector('[data-m]'); if (o) o.remove(); c.insertAdjacentHTML('beforeend', sel(r)); } });
  if (match && loaded) loaded().then(() => { if (!el.isConnected || !$('[data-rows]') || el.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName)) return; rows.forEach(spot); list(); });
  el.addEventListener('input', e => { const c = e.target.closest('.cvr'); if (!c || e.target.matches('[data-m]')) return; const r = rows[+c.dataset.i], v = e.target.value, f = e.target.dataset.f; if (f === 'name') { r.name = v.trim(); return; } if (f === 'z') Object.assign(r, readSize(v)); else r[f] = Math.max(0, plata(v)); foot(); });
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('x' in d) close(); else if ('mic' in d) { if (on) finish(); else { on = true; paintMic(); listen(); } }
    else if ('see' in d) { if (on) finish(); else review(); } else if ('back' in d) { stop(); list(); } else if ('more' in d) talk();
    else if ('del' in d) { rows.splice(+b.closest('.cvr').dataset.i, 1); if (rows.length) list(); else talk(); }
    else if ('ok' in d) { const L = rows.filter(r => r.name && r.q > 0); if (!L.length) { toast('Revisá las cantidades'); return; } close(); ok(L.map(({ opts, pick, own, ...r }) => { const o = opts && opts[pick]; if (!o) return r; const z = r.unit === 'un' && r.size === 1; return { ...r, name: o.name, said: r.name, ...(o.pid ? { pid: o.pid } : { ean: o.ean, cat: o.cat, brand: o.brand, sid: o.sid, lp: o.p, ...(z ? { size: o.size, unit: o.unit } : {}) }) }; })); }
  });
  document.body.appendChild(el); document.body.classList.add('noscroll'); talk(); return el;
}
