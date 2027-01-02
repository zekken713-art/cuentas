// Listas largas (de precios o de stock) leídas de una foto o un PDF: se revisan enteras y recién ahí se guardan, en los precios de un comercio o en el stock.
// En el comercio quedan en settings.places[].lp = { d: fecha, c: [rubros], t: 'nombre\tprecio\t1 si es por kilo\tcódigo\tn.º de rubro' por renglón }, compacto porque pueden ser cientos.
import { Ic, money } from './iconos.js';
import { alike, eanOk } from './tickets.js';
import { kindOf } from './ofertas.js';
const low = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), txt = (s, n) => String(s ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n), num = s => { const n = parseFloat(String(s ?? '').replace(/[^\d.-]/g, '')); return n > 0 && n < 1e9 ? Math.round(n * 1000) / 1000 : 0; };
// Renglón del puente: nombre|cantidad|unidad|precio|descuento|total|código|rubro
export function readRow(s) { const a = String(s).split('|').map(x => x.trim()), bc = (a[6] || '').replace(/\D/g, ''); return { name: txt(a[0], 90), q: num(a[1]) || 1, u: a[2] === 'kg' || a[2] === 'l' ? a[2] : 'un', p: num(a[3]), d: num(a[4]), t: num(a[5]), bc: bc.length > 7 && bc.length < 15 ? bc : '', cat: /^otros$/i.test(a[7] || '') ? '' : txt(a[7], 30) }; }
// El mismo producto en dos fotos queda una sola vez
export function joinRows(lists) { const M = new Map(); lists.flat().forEach(x => { const k = low(x.name) + '|' + x.u, o = M.get(k); if (!o || (!o.p && x.p)) M.set(k, x); }); return [...M.values()]; }
export function pack(rows, d) { const c = [], ci = n => n ? (c.includes(n) ? c.indexOf(n) : c.push(n) - 1) : ''; return { d, t: rows.map(x => [x.name.replace(/[\t\n]/g, ' '), x.p || 0, x.u === 'kg' ? 1 : '', x.bc || '', ci(x.cat)].join('\t')).join('\n'), c }; }
export function unpack(lp) { return !lp || !lp.t ? [] : lp.t.split('\n').map(s => { const a = s.split('\t'); return { name: a[0], p: +a[1] || 0, u: a[2] ? 'kg' : 'un', bc: eanOk(a[3]) ? a[3] : '', cat: a[4] === '' || a[4] == null ? '' : (lp.c || [])[+a[4]] || '', q: 1 }; }); }

/* ctx: { openModal, toast, esc, places, saveList(id, { name, cat }, filas, reemplazar), addStock(filas), edit: lugar ya cargado, pre: { rows, store, dest, cut, done } } */
export function openLista(ctx) {
  const { openModal, toast, esc, edit } = ctx, pre = ctx.pre || {}, STEP = 60, price = v => { const n = parseFloat(String(v).replace(/[^\d.,]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return n > 0 && n < 1e9 ? n : 0; }, show = n => n ? String(n).replace('.', ',') : '';
  let R = (edit ? unpack(edit.lp) : pre.rows || []).map(x => ({ ...x })), name = edit ? edit.name : pre.store || '', stock = !edit && pre.dest === 'stock', wipe = false, q = '', bad = false, n = STEP, el;
  const match = () => { const t = low(name); return t ? ctx.places().find(p => low(p.name) === t) || ctx.places().find(p => alike(p.name, name) > .75) : null; }, miss = () => R.filter(x => !x.p || !x.name).length;
  const hit = () => { if (edit || stock) return ''; const m = match(); return m ? `<small>Se suma a ${esc(m.name)}.</small>${m.lp ? `<label class="ofw"><input type="checkbox" data-wipe${wipe ? ' checked' : ''}> Reemplazar la lista que tenía</label>` : ''}` : `<small>${name.trim() ? 'Se crea este comercio.' : `${Ic.warn} No vi el nombre. Escribilo para guardar.`}</small>`; };
  const row = (x, i) => `<div class="lir ${x.name && (stock || x.p) ? '' : 'chk'}" data-i="${i}"><input type="text" data-f="name" value="${esc(x.name)}" aria-label="Producto">${stock ? `<input type="text" inputmode="decimal" data-f="q" value="${show(x.q)}" aria-label="Cantidad">` : money(`<input type="text" inputmode="decimal" data-f="p" value="${show(x.p)}" placeholder="0" aria-label="Precio">`)}<select data-f="u" aria-label="Unidad">${(stock ? [['un', 'un.'], ['kg', 'kg'], ['l', 'l']] : [['un', 'c/u'], ['kg', 'x kg']]).map(([v, t]) => `<option value="${v}"${x.u === v ? ' selected' : ''}>${t}</option>`).join('')}</select><button type="button" class="x" data-rm aria-label="Quitar ${esc(x.name)}">${Ic.x}</button></div>`;
  const rows = () => { const t = low(q).split(' ').filter(Boolean), L = R.map((x, i) => [x, i]).filter(([x]) => (!bad || stock || !x.p || !x.name) && t.every(w => low(x.name).includes(w))), m = miss(); el.querySelector('[data-cnt]').innerHTML = `<b>${R.length} ${R.length === 1 ? 'producto' : 'productos'}</b>${!stock && (m || bad) ? `<button type="button" class="chip ${bad ? 'on' : ''}" data-bad>${Ic.warn} ${m} sin precio</button>` : ''}`; el.querySelector('[data-rows]').innerHTML = L.slice(0, n).map(([x, i]) => row(x, i)).join('') + (L.length > n ? `<button type="button" class="btn sec wide" data-more>Ver más (${L.length - n})</button>` : '') || '<p class="mut">Sin resultados</p>'; };
  const top = () => { el.querySelector('[data-top]').innerHTML = (edit ? '' : `<div class="liseg" role="tablist"><button type="button" role="tab" aria-selected="${!stock}" class="${stock ? '' : 'on'}" data-to="precios">${Ic.tag} Precios</button><button type="button" role="tab" aria-selected="${stock}" class="${stock ? 'on' : ''}" data-to="stock">${Ic.box} Mi stock</button></div>`) + (stock || edit ? '' : `<div class="ofs"><label>Comercio<input type="text" data-store value="${esc(name)}" placeholder="¿Cómo se llama?"></label><div data-hit>${hit()}</div></div>`); };
  openModal({
    title: edit ? `${Ic.file} Lista de ${esc(edit.name)}` : `${Ic.file} Revisar lista`,
    body: `${pre.cut ? `<p class="liw">${Ic.warn} La lista sigue: leí los primeros ${R.length}. Cargá el resto en otra foto o archivo.</p>` : ''}<div data-top></div><div class="lih" data-cnt></div>${R.length > 12 ? '<input type="text" class="csearch" data-q placeholder="Buscar en la lista" aria-label="Buscar en la lista" autocomplete="off">' : ''}<div data-rows></div>`,
    onOpen: x => {
      el = x; top(); rows();
      el.addEventListener('input', e => { const t = e.target, r = t.closest('.lir'); if ('q' in t.dataset) { q = t.value; n = STEP; rows(); } else if ('store' in t.dataset) { name = t.value; el.querySelector('[data-hit]').innerHTML = hit(); } else if ('wipe' in t.dataset) wipe = t.checked; else if (r) { const o = R[+r.dataset.i], f = t.dataset.f; o[f] = f === 'p' || f === 'q' ? price(t.value) : t.value; r.classList.toggle('chk', !(o.name.trim() && (stock || o.p))); } });
      el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.to) { stock = d.to === 'stock'; bad = false; top(); rows(); } else if ('bad' in d) { bad = !bad; n = STEP; rows(); } else if ('more' in d) { n += 200; rows(); } else if ('rm' in d) { R.splice(+b.closest('.lir').dataset.i, 1); rows(); } });
    },
    actions: [{ label: 'Guardar', fn: () => {
      const L = R.map(x => ({ ...x, name: x.name.trim() })).filter(x => x.name); if (!L.length && !edit) { toast('No quedó ningún producto'); return false; }
      if (stock) { ctx.addStock(L); if (pre.done) pre.done(); return; }
      const nm = name.trim(); if (!nm) { toast('Escribí el nombre del comercio'); el.querySelector('[data-store]').focus(); return false; }
      const m = edit || match(), P = L.filter(x => x.p), out = L.length - P.length; if (!P.length && !edit) { toast('Ningún producto tiene precio'); return false; }
      if (ctx.saveList(m ? m.id : '', { name: nm, cat: kindOf(nm, []) }, P, !!edit || wipe) === false) return false; if (pre.done) pre.done(); toast(`${P.length} precios guardados${out ? ` · ${out} sin precio quedaron afuera` : ''}`);
    } }]
  });
}
