// Ofertas de un comercio desde fotos o capturas (folletos de WhatsApp o Instagram).
// El lector está afuera: ctx.readOffers(blob) → { store, offers: [{ name, p, alt: [{ l, p }], items: [texto], pick, note }] }. Acá se limpian, se unen y se revisan antes de guardar.
// Se guardan en el lugar: settings.places[].offers = [{ id, name, p, alt, items, pick, note, d }]
import { alike } from './tickets.js';
const low = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const txt = (s, n) => String(s ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n), price = v => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^\d,]/g, '').replace(',', '.')); return n > 0 && n < 1e9 ? Math.round(n * 100) / 100 : 0; };
// "2,5 kg de papas" → { q, u, n }
export function part(s) { const m = String(s).match(/^\s*(\d+(?:[.,]\d+)?)\s*(kgs?|kilos?|grs?|gramos?|g|lts?|litros?|l|un(?:idades)?|u)?\b\.?\s*(?:de\s+)?(.*)$/i); if (!m) return { q: 0, u: '', n: String(s).trim() }; const u = (m[2] || '').toLowerCase(), q = parseFloat(m[1].replace(',', '.')), kg = /^(k)/.test(u), g = /^g/.test(u); return { q: g ? q / 1000 : q, u: kg || g ? 'kg' : /^l/.test(u) ? 'l' : '', n: m[3].trim() }; }
// Precio por kilo: solo si todo lo que trae (sin contar regalos) se mide en kilos
export function perKg(o) { const one = !(o.items || []).length && String(o.name || '').match(/(\d+(?:[.,]\d+)?)\s*(?:kg|kilos?)\b/i); if (one && o.p) return Math.round(o.p / parseFloat(one[1].replace(',', '.'))) || 0; const L = (o.items || []).filter(x => !/regalo|gratis/i.test(x)).map(part); if (o.pick || !o.p || !L.length || L.some(x => x.u !== 'kg')) return 0; const k = L.reduce((a, x) => a + x.q, 0); return k > 0 ? Math.round(o.p / k) : 0; }
export function clean(r) {
  return { store: txt(r && r.store, 60), offers: (Array.isArray(r && r.offers) ? r.offers : []).slice(0, 60).map(o => ({ name: txt(o.name, 80), p: price(o.p), alt: (Array.isArray(o.alt) ? o.alt : []).map(a => ({ l: txt(a.l, 30), p: price(a.p) })).filter(a => a.p).slice(0, 4), items: (Array.isArray(o.items) ? o.items : []).map(x => txt(x, 90)).filter(Boolean).slice(0, 40), pick: !!o.pick, note: txt(o.note, 120) })).filter(o => o.name || o.p || o.items.length) };
}
// La misma oferta en dos fotos (o en una captura repetida) queda una sola vez, con la versión más completa
export function unite(lists) {
  const out = [], bag = o => o.items.map(low).sort().join('|');
  const same = (a, b) => (a.p === b.p || !a.p || !b.p) && ((low(a.name) === low(b.name) && (bag(a) === bag(b) || !a.items.length || !b.items.length || alike(bag(a), bag(b)) > .75)) || (a.items.length > 0 && bag(a) === bag(b) && alike(a.name, b.name) > .5));
  const full = o => o.items.length * 2 + (o.p ? 3 : 0) + o.alt.length + (o.note ? 1 : 0);
  for (const L of lists) { const taken = new Set(); for (const o of L) { const i = out.findIndex((x, k) => !taken.has(k) && x.from !== L && same(x.o, o)); if (i < 0) { out.push({ o, from: L }); taken.add(out.length - 1); } else { taken.add(i); if (full(o) > full(out[i].o)) out[i].o = o; } } }
  return out.map(x => x.o);
}
// Nombre del comercio: el más repetido entre las fotos
export const shop = N => { const C = new Map(); N.filter(Boolean).forEach(n => { const k = [...C.keys()].find(x => alike(x, n) > .6 || low(x).includes(low(n)) || low(n).includes(low(x))); C.set(k || n, (C.get(k || n) || 0) + 1); }); return [...C].sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || ''; };
const KINDS = [[/carn|frigor|res\b|vaca/, 'b-carni'], [/poll|granja|avic/, 'b-pollo'], [/verdu|frut/, 'b-verdu'], [/panad|panif/, 'b-pana'], [/diet|natural/, 'b-dietetica'], [/farma/, 'b-farmacia']];
export const kindOf = (n, offers = []) => { const t = low(n), k = KINDS.find(x => x[0].test(t)) || KINDS.find(x => x[0].test(low(offers.flatMap(o => [o.name, ...o.items]).join(' ')))); return k ? k[1] : ''; };

export function offerCard(o, { esc, fmt, add }) {
  const k = perKg(o); return `<div class="ofc"><div class="ofh"><b>${esc(o.name || 'Oferta')}</b><span>${o.p ? fmt(o.p) : 'Sin precio'}</span></div>${o.alt && o.alt.length ? `<div class="ofa">${o.alt.map(a => `${esc(a.l || 'Otro precio')}: <b>${fmt(a.p)}</b>`).join(' · ')}</div>` : ''}${o.items && o.items.length ? `<ul>${o.pick ? '<li class="mut">Elegís entre:</li>' : ''}${o.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${o.note ? `<small class="mut">${esc(o.note)}</small>` : ''}<div class="off">${k ? `<small>${fmt(k)} el kilo</small>` : '<small></small>'}${add ? `<button class="btn sec sm" data-prc="of-add" data-k="${esc(o.id)}">＋ A mi lista</button>` : ''}</div></div>`;
}

/* Pantalla: elegir fotos → leer → revisar → guardar */
export function openOffers(ctx) {
  const { openModal, toast, esc, fmt, uid } = ctx; let R = [], name = '', busy = false, touched = false;
  const match = () => { const t = low(name); return t ? ctx.places().find(p => low(p.name) === t) || ctx.places().find(p => alike(p.name, name) > .75) : null; };
  const row = (o, i) => `<div class="ofe ${o.p && o.name ? '' : 'chk'}" data-i="${i}"><div class="ofr"><input type="text" data-f="name" value="${esc(o.name)}" placeholder="Nombre" aria-label="Nombre"><label>$<input type="text" inputmode="decimal" data-f="p" value="${o.p ? esc(String(o.p).replace('.', ',')) : ''}" placeholder="0" aria-label="Precio"></label><button type="button" class="x" data-rm aria-label="Quitar ${esc(o.name)}">✕</button></div>${o.alt.map((a, k) => `<div class="ofr alt"><input type="text" data-f="al" data-a="${k}" value="${esc(a.l)}" placeholder="Medio de pago" aria-label="Medio de pago"><label>$<input type="text" inputmode="decimal" data-f="ap" data-a="${k}" value="${esc(String(a.p).replace('.', ','))}" aria-label="Precio"></label></div>`).join('')}${o.items.length ? `<small class="mut">${o.pick ? 'Elegís entre' : 'Trae'}</small><textarea data-f="items" rows="${o.items.length}" aria-label="Contenido">${esc(o.items.join('\n'))}</textarea>` : ''}${o.note ? `<small class="mut">${esc(o.note)}</small>` : ''}</div>`;
  let el; const draw = () => { const m = match(); el.querySelector('[data-res]').innerHTML = R.length ? `<div class="ofs"><label>Comercio<input type="text" data-store value="${esc(name)}" placeholder="Nombre del comercio"></label><small data-hit>${hit(m)}</small></div>${R.map(row).join('')}` : ''; };
  const hit = m => m ? `Se guarda en ${esc(m.name)}.${(m.offers || []).length ? ' Reemplaza sus ofertas anteriores.' : ''}` : name ? 'Se crea este comercio.' : '⚠️ Poné el nombre.';
  openModal({
    title: '🔥 Cargar ofertas', body: `<div class="ciabox"><b>✨ Cargar con IA</b><p class="mut">Folletos o capturas de WhatsApp o Instagram. Podés elegir varias.</p><div class="cshot"><label class="btn">📷 Sacar foto<input type="file" accept="image/*" capture="environment" data-of></label><label class="btn sec">🖼️ Elegir fotos<input type="file" accept="image/*" multiple data-of></label></div><div class="mut" data-ost role="status"></div></div><div data-res></div>`,
    onOpen: x => {
      el = x; const ost = el.querySelector('[data-ost]');
      el.querySelectorAll('[data-of]').forEach(inp => inp.addEventListener('change', async () => {
        const F = [...inp.files].filter(f => /^image\//.test(f.type)); inp.value = ''; if (!F.length || busy) return; busy = true; el.querySelectorAll('[data-of]').forEach(i => { i.disabled = true; });
        const got = [], names = []; let bad = 0, why = '';
        for (let i = 0; i < F.length; i++) { ost.textContent = `Leyendo foto ${i + 1} de ${F.length}…`; try { const r = clean(await ctx.readOffers(F[i])); got.push(r.offers); names.push(r.store); } catch (e) { console.error(e); bad++; why = e.message || ''; } }
        const n0 = R.length; R = unite([R, ...got]); if (!touched && !name) name = shop(names);
        busy = false; if (!el.isConnected) return; el.querySelectorAll('[data-of]').forEach(i => { i.disabled = false; }); const q = got.flat().length, nw = R.length - n0;
        ost.textContent = q ? `✓ ${nw} ${nw === 1 ? 'oferta' : 'ofertas'}${q > nw ? ` · ${q - nw} repetidas, no se duplican` : ''}.${bad ? ` ${bad} fotos no se pudieron leer.` : ''}` : bad ? `No se pudo leer. ${why === 'limite' ? 'Se llegó al límite de hoy; probá más tarde.' : 'Revisá la conexión y probá de nuevo.'}` : 'No encontré ofertas en esas fotos.'; draw();
      }));
      const res = el.querySelector('[data-res]');
      res.addEventListener('input', e => { const t = e.target; if ('store' in t.dataset) { name = t.value; touched = true; res.querySelector('[data-hit]').innerHTML = hit(match()); return; } const r = t.closest('.ofe'); if (!r) return; const o = R[+r.dataset.i], f = t.dataset.f; if (f === 'name') o.name = t.value; else if (f === 'p') o.p = price(t.value.replace(/\./g, '')); else if (f === 'items') o.items = t.value.split('\n').map(s => s.trim()).filter(Boolean); else if (f === 'al') o.alt[+t.dataset.a].l = t.value; else if (f === 'ap') o.alt[+t.dataset.a].p = price(t.value.replace(/\./g, '')); r.classList.toggle('chk', !(o.p && o.name)); });
      res.addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) { R.splice(+b.closest('.ofe').dataset.i, 1); draw(); } });
    },
    actions: [{ label: 'Guardar', fn: () => {
      if (busy) { toast('Todavía estoy leyendo'); return false; } if (!R.length) { toast('Elegí una foto'); return false; } if (!name.trim()) { toast('Poné el nombre del comercio'); return false; } if (R.some(o => !o.name.trim())) { toast('Falta el nombre de una oferta'); return false; }
      const d = new Date(), iso = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10), m = match();
      ctx.saveOffers(m ? m.id : '', { name: name.trim(), cat: kindOf(name, R) }, R.map(o => ({ id: uid(), d: iso, ...o, name: o.name.trim(), alt: o.alt.filter(a => a.p) }))); toast(`${R.length} ${R.length === 1 ? 'oferta guardada' : 'ofertas guardadas'}`);
    } }]
  });
}
