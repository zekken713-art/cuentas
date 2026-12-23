/* Módulo de compras y stock. No importa nada de app.js: recibe lo que necesita por initCompras(ctx).
   Datos: prods (productos), buys (compras), settings.places (lugares), vars[].buy (gasto → compra). */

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
export const need = p => p.mode === 'lvl' ? (p.lvl === 2 ? 0 : 1) : Math.max(0, r3((p.min || 0) - (p.qty || 0)));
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

/* ================= pantalla ================= */
export function initCompras(ctx) {
  const { store, ui, setUI, render, toast, openModal, closeModal, uid, esc, fmt, fld, inp, numInp, chips, sw, sugs, gv, gb, gc, fileFld, saveFile, personName } = ctx;
  const S = () => store.settings, P = () => store.prods || [], B = () => store.buys || [], places = () => S().places || [];
  const prod = id => P().find(p => p.id === id), placeName = id => (places().find(p => p.id === id) || {}).name || '';
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const dm = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '';
  const n2 = n => (Math.round(n * 100) / 100).toLocaleString('es-AR');
  const st = () => ui.cmp || (ui.cmp = {});
  const setSt = o => { ui.cmp = { ...st(), ...o }; setUI(); render(); };
  const commit = ops => {
    if (!ctx.canUse()) { toast('Tu rol no permite esto'); return; }
    // El servidor puede tardar o no haber señal: no se espera, solo se avisa si rechaza
    Promise.resolve(ctx.backend().batch(ops)).catch(e => { console.error(e); toast('No se pudo guardar'); });
  };
  const allVars = () => [...store.vars, ...(store.mine || []).filter(x => x.k === 'vars')];
  // El gasto es la única fuente del total, la fecha y quién pagó: si se edita o borra desde Gastos, acá se ve igual
  const linked = b => b.var ? allVars().filter(v => v.id === b.var || (b.grp && v.grp === b.grp)) : [];
  const buyTotal = b => { const v = linked(b); return v.length ? v.reduce((s, x) => s + x.amt, 0) : (b.total || 0); };
  const byName = (a, b) => a.name.localeCompare(b.name, 'es');
  const cats = () => [...new Set(P().map(p => p.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));

  /* ---------- vistas ---------- */
  const pill = (act, k, on, label) => `<button class="cpill ${on ? 'on' : ''}" data-cmp="${act}" data-k="${esc(k)}">${label}</button>`;
  const emptyBox = (icon, t, btn) => `<div class="empty"><div class="ei">${icon}</div><h3>${t}</h3>${btn || ''}</div>`;

  function vStock() {
    const all = [...P()].sort(byName), cs = cats(), f = cs.includes(st().cat) ? st().cat : '';
    if (!all.length) return emptyBox('🧺', 'Todavía no hay productos', '<div class="cbtns"><button class="btn" data-cmp="new">Agregar</button><button class="btn sec" data-cmp="paste">Pegar una lista</button></div>');
    const list = all.filter(p => !f || p.cat === f), groups = [...new Set(list.map(p => p.cat || ''))].sort((a, b) => !a - !b || a.localeCompare(b, 'es'));
    return `<input type="text" class="csearch" data-cmpq placeholder="Buscar" aria-label="Buscar producto">` +
      (cs.length ? `<div class="cpills">${pill('cat', '', !f, 'Todo')}${cs.map(c => pill('cat', c, f === c, esc(c))).join('')}</div>` : '') +
      groups.map(g => `<section class="cgrp">${cs.length ? `<div class="sec-t">${esc(g || 'Sin sector')}</div>` : ''}${list.filter(p => (p.cat || '') === g).map(stockRow).join('')}</section>`).join('') +
      '<button class="btn sec wide" data-cmp="paste">Pegar una lista</button>';
  }
  function stockRow(p) {
    const lack = need(p) > 0;
    const ctl = p.mode === 'lvl'
      ? `<div class="clvl" role="group" aria-label="Cuánto queda">${['No hay', 'Poco', 'Hay'].map((t, i) => `<button class="${(p.lvl ?? 2) === i ? 'on l' + i : ''}" data-cmp="lvl" data-id="${esc(p.id)}" data-k="${i}">${t}</button>`).join('')}</div>`
      : `<div class="cstep"><button data-cmp="less" data-id="${esc(p.id)}" aria-label="Usé uno"${p.qty > 0 ? '' : ' disabled'}>−</button><b>${n2(p.qty || 0)}</b><button data-cmp="more" data-id="${esc(p.id)}" aria-label="Sumar uno">＋</button></div>`;
    return `<div class="crow ${lack ? 'lack' : ''}" data-n="${esc(norm(p.name))}"><button class="cname" data-cmp="edit" data-id="${esc(p.id)}"><b>${esc(p.name)}</b>${p.place ? `<small>${esc(placeName(p.place))}</small>` : ''}</button>${ctl}</div>`;
  }

  const listFor = pl => P().filter(p => missing(p) && (pl === '*' || (pl === '-' ? !placeName(p.place) : p.place === pl))).sort(byName);
  const ticks = () => st().tick || {};
  const estOf = p => { const l = lastPaid(p, B()); return l ? l.p * (p.mode === 'lvl' ? 1 : need(p) || 1) : 0; };
  function nextVisit(pl) {
    if (!pl.every) return ''; const l = B().filter(b => b.place === pl.id).map(b => b.date).sort().pop(); if (!l) return '';
    const d = new Date(l + 'T12:00:00'); d.setDate(d.getDate() + pl.every); const s = d.toISOString().slice(0, 10);
    return s <= today() ? 'Ya toca ir' : 'Toca el ' + dm(s);
  }
  const curPlace = () => { const k = st().pl || '*'; return k === '*' || k === '-' || placeName(k) ? k : '*'; };
  function vFalta() {
    const pl = curPlace(), list = listFor(pl), T = ticks(), on = list.filter(p => T[p.id]);
    const est = list.reduce((s, p) => s + estOf(p), 0), noPrice = list.filter(p => !estOf(p)).length;
    const opts = [['*', 'Todo'], ...places().map(p => [p.id, esc(p.name)])]; if (P().some(p => missing(p) && !placeName(p.place))) opts.push(['-', 'Sin lugar']);
    const pp = places().find(p => p.id === pl), nv = pp ? nextVisit(pp) : '';
    return `<div class="cpills">${opts.map(([k, l]) => { const c = listFor(k).length; return pill('place', k, pl === k, l + (c ? ` <i>${c}</i>` : '')); }).join('')}<button class="cpill cadd" data-cmp="places" aria-label="Lugares de compra">＋ Lugar</button></div>
      <div class="card hero chero"><div><div class="mut">Falta comprar</div><div class="big">${list.length}</div></div>${est ? `<div><div class="mut">Costo aprox.</div><div class="big">${fmt(est)}</div>${noPrice ? `<div class="mut">${noPrice} sin precio</div>` : ''}</div>` : ''}${nv ? `<div class="cwhen">${nv}</div>` : ''}</div>
      <form class="cquick" data-cmpf="want"><input type="text" name="w" placeholder="Anotar algo más" aria-label="Anotar algo más" autocomplete="off"><button class="btn" aria-label="Anotar">＋</button></form>` +
      (list.map(p => { const l = lastPaid(p, B()), q = need(p); return `<button class="crow ctick ${T[p.id] ? 'on' : ''}" data-cmp="tick" data-id="${esc(p.id)}" aria-pressed="${!!T[p.id]}"><i class="cbox">${T[p.id] ? '✓' : ''}</i><span class="cname"><b>${esc(p.name)}</b><small>${[p.mode !== 'lvl' && q > 0 ? n2(q) : '', pl === '*' ? esc(placeName(p.place)) : ''].filter(Boolean).join(' · ')}</small></span>${l ? `<span class="cpr"><b>${fmt(l.p)}</b><small>${dm(l.d)}</small></span>` : ''}</button>`; }).join('') || emptyBox('🎉', 'No falta nada')) +
      `<button class="btn wide cbuy" data-cmp="buy">${on.length ? `Registrar compra (${on.length})` : 'Registrar compra'}</button>`;
  }
  function vCompras() {
    const L = [...B()].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
    if (!L.length) return emptyBox('🧾', 'Todavía no hay compras', '<button class="btn" data-cmp="buy">Registrar compra</button>');
    let m = ''; const MN = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    return L.map(b => { const k = b.date.slice(0, 7), h = k !== m ? `<div class="sec-t">${MN[+k.slice(5) - 1]} ${k.slice(0, 4)}</div>` : ''; m = k; const lost = b.var && !linked(b).length;
      return h + `<button class="crow" data-cmp="buy-edit" data-id="${esc(b.id)}"><span class="lf">🛒</span><span class="cname"><b>${esc(placeName(b.place) || 'Compra')}</b><small>${dm(b.date)} · ${b.lines.length} ${b.lines.length === 1 ? 'producto' : 'productos'}${!b.var || lost ? ' · sin gasto' : ''}</small></span><b class="lr">${fmt(buyTotal(b))}</b></button>`; }).join('');
  }
  function view() {
    const t = ['stock', 'falta', 'compras'].includes(st().t) ? st().t : 'falta';
    return `<div class="cmp"><div class="seg">${[['falta', 'Falta'], ['stock', 'Stock'], ['compras', 'Compras']].map(([k, l]) => `<button class="${t === k ? 'on' : ''}" data-cmp="t" data-k="${k}">${l}</button>`).join('')}</div>${{ stock: vStock, falta: vFalta, compras: vCompras }[t]()}${t === 'falta' ? '' : `<button class="fab" data-cmp="${t === 'stock' ? 'new' : 'buy'}" aria-label="Agregar">＋</button>`}</div>`;
  }

  /* ---------- producto ---------- */
  const unitSel = (name, v) => `<select name="${name}" class="csel" aria-label="Unidad">${[['un', 'unidades'], ['g', 'gramos'], ['kg', 'kilos'], ['ml', 'ml'], ['l', 'litros']].map(([k, l]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const more = (label, body, open) => `<details class="cmore"${open ? ' open' : ''}><summary>${label}</summary><div>${body}</div></details>`;
  function prodModal(id) {
    const old = prod(id), it = old || { id: uid(), name: '', cat: st().cat || '', place: '', mode: 'n', qty: '', min: 1, size: 1, unit: 'un' }, l = old && lastPaid(old, B()), hist = old ? B().flatMap(b => b.lines.filter(x => x.pid === old.id && x.p > 0).map(x => ({ d: b.date, pl: b.place, p: x.p }))).sort((a, b) => a.d < b.d ? 1 : -1).slice(0, 6) : [];
    openModal({
      title: old ? 'Producto' : 'Nuevo producto',
      body: fld('Nombre', inp('name', it.name)) + fld('¿Cómo lo medís?', chips('mode', [['n', 'Por cantidad'], ['lvl', 'A ojo']], it.mode)) +
        `<div class="two" data-s="n">${fld('Tengo', numInp('qty', it.qty, '0'))}${fld('Mínimo', numInp('min', it.min, '1'), 'Con menos que esto aparece en Falta.')}</div>` +
        `<div data-s="lvl">${fld('¿Cuánto queda?', chips('lvl', [['0', 'No hay'], ['1', 'Poco'], ['2', 'Hay']], String(it.lvl ?? 2)))}</div>` +
        (places().length ? fld('¿Dónde lo comprás?', chips('place', [...places().map(p => [p.id, esc(p.name)]), ['', 'Sin lugar']], placeName(it.place) ? it.place : '')) : '') +
        fld('Sector', inp('cat', it.cat) + sugs('cat', cats())) +
        more('Tamaño y precio', `<div class="two">${fld('Trae', numInp('size', it.size || 1, '1'), 'Contenido de cada paquete. Sirve para comparar por kilo, litro o unidad. Lo suelto por kilo: 1 kilo.')}${fld('Unidad', unitSel('unit', it.unit || 'un'))}</div>` + fld('Último precio', numInp('p', l ? l.p : '', '0')), false) +
        (hist.length ? more('Precios pagados', hist.map(h => `<div class="kv"><span>${dm(h.d)}${placeName(h.pl) ? ' · ' + esc(placeName(h.pl)) : ''}</span><b>${fmt(h.p)}</b></div>`).join('')) : ''),
      onOpen: el => { const sync = () => { const m = gc(el, 'mode'); el.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('hid', x.dataset.s !== m)); }; sync(); el.addEventListener('chip', sync); },
      actions: [old && { label: 'Borrar', cls: 'danger', fn: () => ask(it.name, 'Las compras anteriores quedan.', () => commit([['del', 'prods', it.id]])) }, {
        label: 'Guardar', fn: el => {
          const name = gv(el, 'name').trim(); if (!name) { toast('Poné un nombre'); return false; }
          if (P().some(p => p.id !== it.id && norm(p.name) === norm(name))) { toast('Ya existe ese producto'); return false; }
          const mode = gc(el, 'mode') || 'n', size = plata(gv(el, 'size')) || 1, unit = gv(el, 'unit') || 'un', p = plata(gv(el, 'p'));
          const f = { name, mode, cat: gv(el, 'cat').trim(), place: places().length ? gc(el, 'place') : it.place || '', min: Math.max(0, plata(gv(el, 'min'))), size, unit };
          if (mode === 'lvl') f.lvl = +(gc(el, 'lvl') || 2);
          if (p > 0 && (!l || p !== l.p)) f.last = { p, d: today(), size, unit };
          const qty = Math.max(0, plata(gv(el, 'qty')));
          if (!old) return commit([['set', 'prods', { id: it.id, ...f, qty }]]);
          const ops = [['upd', 'prods', it.id, f]], d = r3(qty - (old.qty || 0)); if (mode === 'n' && d) ops.push(['inc', 'prods', it.id, 'qty', d]);
          commit(ops);
        }
      }].filter(Boolean)
    });
  }
  // app.js cierra la ventana después de cada acción: la siguiente se abre en el próximo turno
  const later = fn => { setTimeout(fn, 0); };
  function ask(what, sub, fn) { later(() => openModal({ title: '¿Borrar?', body: `<p>Se borra “${esc(what)}”. ${sub || ''}</p>`, actions: [{ label: 'Cancelar', cls: 'sec', fn: () => { } }, { label: 'Borrar', cls: 'danger', fn }] })); }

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
          if (np) { S().places = pls; ctx.backend().saveSettings(); }
          for (let i = 0; i < ops.length; i += 400) commit(ops.slice(i, i + 400)); toast(`${L.length} agregados`);
        }
      }]
    });
  }
  const fresh = t => { const seen = new Set(P().map(p => norm(p.name))); return parseStock(t).filter(x => !seen.has(norm(x.name)) && seen.add(norm(x.name))); };

  /* ---------- lugares ---------- */
  const EVERY = [['0', 'Puntual'], ['3', '2 por semana'], ['7', 'Cada semana'], ['14', 'Semana por medio'], ['30', 'Cada mes']];
  function placesModal() {
    openModal({
      title: 'Lugares de compra',
      body: places().map(p => `<button type="button" class="crow" data-pe="${esc(p.id)}"><span class="cname"><b>${esc(p.name)}</b><small>${(EVERY.find(e => +e[0] === (p.every || 0)) || EVERY[0])[1]}</small></span></button>`).join(''),
      onOpen: el => el.addEventListener('click', e => { const b = e.target.closest('[data-pe]'); if (b) placeModal(b.dataset.pe); }),
      actions: [{ label: 'Agregar lugar', fn: () => { later(() => placeModal()); } }]
    });
  }
  function placeModal(id) {
    const old = places().find(p => p.id === id), save = L => { S().places = L; ctx.backend().saveSettings(); render(); };
    openModal({
      title: old ? 'Editar lugar' : 'Nuevo lugar', body: fld('Nombre', inp('name', old ? old.name : '')) + fld('¿Cada cuánto vas?', chips('every', EVERY, String(old ? old.every || 0 : 0))),
      actions: [old && { label: 'Borrar', cls: 'danger', fn: () => ask(old.name, 'Sus productos quedan sin lugar.', () => save(places().filter(p => p.id !== id))) }, {
        label: 'Guardar', fn: el => {
          const name = gv(el, 'name').trim(); if (!name) { toast('Poné un nombre'); return false; }
          if (places().some(p => p.id !== id && norm(p.name) === norm(name))) { toast('Ya existe ese lugar'); return false; }
          const x = { id: old ? id : uid(), name, every: +(gc(el, 'every') || 0) }; save(old ? places().map(p => p.id === id ? x : p) : [...places(), x]);
        }
      }].filter(Boolean)
    });
  }

  /* ---------- compra ---------- */
  const taken = skip => new Set(B().filter(b => b.id !== skip).flatMap(b => linked(b).map(v => v.id)));
  function buyModal(id) {
    const old = B().find(b => b.id === id), T = ticks(), pl0 = curPlace(), vs = old ? linked(old) : [], v0 = vs[0];
    const locked = vs.length > 1 || !!(v0 && v0.own);   // cuotas o gasto privado: el monto se cambia desde Gastos
    let lines = old ? old.lines.map(l => ({ ...l })) : listFor(pl0).filter(p => T[p.id]).map(p => newLine(p));
    function newLine(p, q, pr) { const l = lastPaid(p, B(), id); return { pid: p.id, name: p.name, q: q || (p.mode === 'lvl' ? 1 : need(p) || 1), p: pr ?? (l ? l.p : 0), size: p.size || 1, unit: p.unit || 'un' }; }
    const place0 = old ? old.place : placeName(pl0) ? pl0 : '', lastCat = pl => { const b = [...B()].sort((a, c) => a.date < c.date ? 1 : -1).find(x => x.place === pl && linked(x).length); return b ? linked(b)[0].cat || '' : ''; };
    let manual = old ? Math.abs(buyTotal(old) - lineSum(old.lines)) > 1 : false, dupOk = false, catTouched = false;
    const isNewCost = !v0, dl = 'cmp-dl';
    const alone = String(S().nPeople) === '1';
    const free = () => { const t = taken(id); return store.vars.filter(v => !t.has(v.id)).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 40); };
    const lineHTML = (l, i) => `<div class="cline" data-i="${i}"><div class="cl1"><b>${esc(l.name)}</b><button type="button" class="x" data-rm aria-label="Quitar ${esc(l.name)}">✕</button></div><div class="cl2"><label>Cantidad<input type="text" inputmode="decimal" data-q value="${esc(String(l.q).replace('.', ','))}"></label><label>Precio c/u<input type="text" inputmode="decimal" data-p value="${l.p ? esc(String(l.p).replace('.', ',')) : ''}" placeholder="0"></label><span class="cdiff"></span></div></div>`;
    const body = (places().length ? fld('¿Dónde?', chips('place', places().map(p => [p.id, esc(p.name)]), place0)) : '') +
      fld('Fecha', `<input type="date" name="date" value="${esc(v0 ? v0.date : old ? old.date : today())}"${locked ? ' disabled' : ''}>`) +
      `<div data-lines></div><div class="cquick"><input type="text" name="add" list="${dl}" placeholder="Agregar producto" aria-label="Agregar producto" autocomplete="off"><button type="button" class="btn" data-add aria-label="Agregar">＋</button></div><datalist id="${dl}">${[...P()].sort(byName).map(p => `<option value="${esc(p.name)}">`).join('')}</datalist>` +
      more('Pegar un ticket', fld('Un producto por renglón', '<textarea name="tk" rows="5" placeholder="Leche; 6; 1.850"></textarea>', 'Nombre; cantidad; precio de cada uno.') + '<button type="button" class="btn sec" data-tk>Sumar a la compra</button>') +
      `<div class="card hero ctotal"><label for="cmp-tot">Total pagado</label><input id="cmp-tot" type="text" inputmode="decimal" name="total"${locked ? ' disabled' : ''}><div class="mut" data-sum></div></div>` +
      (isNewCost ? fld('Gasto', chips('cost', [['new', 'Crear'], ['link', 'Ya lo cargué'], ['no', 'Sin gasto']], old ? 'no' : 'new')) : '') +
      `<div data-c="link">${fld('¿Cuál es?', `<select name="link" class="csel">${free().map(v => `<option value="${esc(v.id)}">${dm(v.date)} · ${esc(v.desc)} · ${esc(fmt(v.amt))}</option>`).join('')}</select>`)}</div>` +
      `<div data-c="new">${alone ? '' : fld('¿Quién pagó?', chips('who', [['A', personName('A')], ['B', personName('B')], ['C', personName('C')]], v0 ? (v0.kind === 'comun' ? v0.paidBy : v0.p) : 'A'))}${fld('Categoría', inp('cat', v0 ? v0.cat : lastCat(place0)) + sugs('cat', S().categories || []))}${more('Comprobante y cuotas', fileFld('file', v0 && v0.fid) + (v0 ? '' : fld('Cuotas', numInp('n', '', '1'))))}</div><div data-dup></div>`;
    openModal({
      title: old ? 'Compra' : 'Registrar compra', body,
      onOpen: el => {
        const box = el.querySelector('[data-lines]'), tot = el.querySelector('[name=total]'), sum = el.querySelector('[data-sum]');
        const recalc = () => {
          const s = lineSum(lines); if (!manual && !locked) tot.value = s ? Math.round(s) : '';
          const t = plata(tot.value), d = Math.round(s - t); sum.textContent = s && t && Math.abs(d) >= 1 ? (d > 0 ? `${fmt(d)} de descuento` : `${fmt(-d)} más que los productos`) : '';
          box.querySelectorAll('.cline').forEach((r, i) => { const l = lines[i], p = prod(l.pid), c = p && compare(l.p, l.size, l.unit, lastPaid(p, B(), id)), o = r.querySelector('.cdiff');
            o.className = 'cdiff ' + (c ? c.pct < 0 ? 'ok' : c.pct > 0 ? 'bad' : '' : ''); o.innerHTML = c ? `<b>${c.pct === 0 ? 'Igual' : Math.abs(c.pct) + '% ' + (c.pct < 0 ? 'más barato' : 'más caro')}</b><small>${fmt(c.was.v)}${c.was.k === 'un' ? '' : '/' + c.was.k} el ${dm(c.d)}</small>` : ''; });
        };
        const draw = () => { box.innerHTML = lines.map(lineHTML).join(''); recalc(); };
        const add = (name, q, p) => {
          name = name.trim(); if (!name) return; let pr = P().find(x => norm(x.name) === norm(name));
          const same = lines.find(l => pr ? l.pid === pr.id : norm(l.name) === norm(name)); if (same) { same.q = r3(same.q + (q || 1)); if (p) same.p = p; return; }
          lines.push(pr ? newLine(pr, q, p || undefined) : { pid: uid(), isNew: true, name, q: q || 1, p: p || 0, size: 1, unit: 'un' });
        };
        const sync = () => { const c = v0 ? 'new' : gc(el, 'cost'); el.querySelectorAll('[data-c]').forEach(x => x.classList.toggle('hid', x.dataset.c !== c || locked)); if (!catTouched && !v0) { const i = el.querySelector('[name=cat]'), g = lastCat(gc(el, 'place')); if (g) i.value = g; } };
        box.addEventListener('input', e => { const l = lines[+e.target.closest('.cline').dataset.i]; if ('q' in e.target.dataset) l.q = Math.max(0, plata(e.target.value)); else l.p = Math.max(0, plata(e.target.value)); recalc(); });
        box.addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (!b) return; lines.splice(+b.closest('.cline').dataset.i, 1); draw(); });
        const ai = el.querySelector('[name=add]'), go = () => { add(ai.value); ai.value = ''; draw(); ai.focus(); };
        el.querySelector('[data-add]').onclick = go; ai.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
        el.querySelector('[data-tk]').onclick = () => { const t = el.querySelector('[name=tk]'), L = parseLines(t.value); L.forEach(x => add(x.name, x.q, x.p)); if (L.length) { t.value = ''; t.closest('details').open = false; } draw(); };
        tot.addEventListener('input', () => { manual = !!tot.value.trim(); recalc(); }); el.querySelector('[name=cat]').addEventListener('input', () => { catTouched = true; });
        el.addEventListener('chip', sync);
        el.querySelector('[data-dup]').addEventListener('click', e => { const b = e.target.closest('[data-dk]'); if (!b) return; if (b.dataset.dk === 'other') dupOk = true; else { el.querySelector('.chips[data-name=cost] [data-v=link]').click(); el.querySelector('[name=link]').value = b.dataset.dk; } e.currentTarget.innerHTML = ''; });
        if (old) tot.value = Math.round(buyTotal(old)) || ''; draw(); sync();
      },
      actions: [old && { label: 'Borrar', cls: 'danger', fn: () => { later(() => delBuy(old)); } }, {
        label: 'Guardar', fn: async el => {
          const pend = gv(el, 'add').trim(); if (pend) { toast('Tocá ＋ para agregar ' + pend); return false; }
          const L = lines.filter(l => l.q > 0), total = plata(gv(el, 'total')), date = gv(el, 'date') || today(), place = places().length ? gc(el, 'place') : old ? old.place : '';
          const cost = v0 ? 'keep' : gc(el, 'cost'), link = cost === 'link' ? store.vars.find(v => v.id === gv(el, 'link')) : null;
          if (!L.length && !total) { toast('Agregá un producto o el total'); return false; }
          if ((cost === 'new' || (cost === 'keep' && !locked)) && !total) { toast('Poné el total'); return false; }
          if (cost === 'link' && !link) { toast('Elegí el gasto'); return false; }
          if (cost === 'new' && !dupOk) {
            const t = taken(id), near = store.vars.find(v => !t.has(v.id) && v.date === date && Math.abs(v.amt - total) <= Math.max(1, total * .01));
            if (near) { const d = el.querySelector('[data-dup]'); d.innerHTML = `<div class="card cdup"><b>¿Es este gasto?</b><p>${dm(near.date)} · ${esc(near.desc)} · ${fmt(near.amt)}</p><div class="cbtns"><button type="button" class="btn sm" data-dk="${esc(near.id)}">Sí, es ese</button><button type="button" class="btn sec sm" data-dk="other">No, es otro</button></div></div>`; d.scrollIntoView({ block: 'center' }); return false; }
          }
          const bid = old ? id : uid(), ops = [], who = alone ? 'A' : gc(el, 'who') || 'A', cat = gv(el, 'cat').trim();
          const b = { id: bid, date, place, total, lines: L.map(({ isNew, ...l }) => l), var: old && v0 ? old.var : '', grp: (old && v0 && old.grp) || '' };
          if (cost === 'link') { b.var = link.id; b.grp = link.grp || ''; ops.push(['upd', 'vars', link.id, { buy: bid }]); }
          if (cost === 'new') {
            const fid = await saveFile(el, 'file', ''), n = Math.max(1, Math.min(60, Math.round(plata(gv(el, 'n'))) || 1)), desc = placeName(place) || 'Compra', me = ctx.email(), base = { cat, kind: 'comun', paidBy: who, p: 'A', pd: true, buy: bid, ...(me ? { cb: me } : {}) };
            if (n === 1) { b.var = uid(); ops.push(['set', 'vars', { id: b.var, ...base, desc, amt: total, date, fid }]); }
            else {
              b.grp = uid(); const per = Math.round(total / n * 100) / 100, day = String(Math.min(+date.slice(8), 28)).padStart(2, '0');
              for (let k = 0; k < n; k++) { const vid = uid(); if (!k) b.var = vid; ops.push(['set', 'vars', { id: vid, ...base, grp: b.grp, desc: `${desc} (${k + 1}/${n})`, amt: k === n - 1 ? Math.round((total - per * (n - 1)) * 100) / 100 : per, date: k ? ctx.addM(date.slice(0, 7), k) + '-' + day : date, fid: k ? '' : fid }]); }
            }
          }
          if (cost === 'keep' && !locked) { const fid = await saveFile(el, 'file', v0.fid || ''); ops.push(['upd', 'vars', v0.id, { amt: total, date, cat, fid, buy: bid, ...(v0.kind === 'comun' ? { paidBy: who } : { p: who === 'B' ? 'B' : 'A' }) }]); }
          const d = stockDelta(old ? old.lines : [], L);
          L.filter(l => l.isNew).forEach(l => { ops.push(['set', 'prods', { id: l.pid, name: l.name, mode: 'n', qty: l.q, min: 0, cat: '', place, size: 1, unit: 'un' }]); delete d[l.pid]; });
          Object.entries(d).forEach(([pid, q]) => { const p = prod(pid); if (!p) return; if (p.mode === 'lvl') { if (q > 0) ops.push(['upd', 'prods', pid, { lvl: 2, want: false }]); return; } ops.push(['inc', 'prods', pid, 'qty', q]); if (q > 0 && p.want) ops.push(['upd', 'prods', pid, { want: false }]); });
          ops.push(['set', 'buys', b]); commit(ops);
          if (!old) { const T2 = { ...ticks() }; L.forEach(l => delete T2[l.pid]); setSt({ tick: T2, t: 'compras' }); toast('Compra guardada'); }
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
          vs.forEach(v => ops.push(gb(el, 'vr') ? ['del', 'vars', v.id] : ['upd', 'vars', v.id, { buy: '' }])); commit(ops);
        }
      }]
    });
  }

  /* ---------- acciones ---------- */
  const ACT = {
    t: b => { setSt({ t: b.dataset.k }); window.scrollTo(0, 0); }, cat: b => setSt({ cat: b.dataset.k }), place: b => setSt({ pl: b.dataset.k }),
    less: b => { const p = prod(b.dataset.id); if (p && p.qty > 0) commit([['inc', 'prods', p.id, 'qty', -Math.min(1, p.qty)]]); },
    more: b => commit([['inc', 'prods', b.dataset.id, 'qty', 1]]), lvl: b => commit([['upd', 'prods', b.dataset.id, { lvl: +b.dataset.k }]]),
    tick: b => { const T = { ...ticks() }; if (T[b.dataset.id]) delete T[b.dataset.id]; else T[b.dataset.id] = 1; setSt({ tick: T }); },
    new: () => prodModal(), edit: b => prodModal(b.dataset.id), paste: () => pasteModal(), places: () => places().length ? placesModal() : placeModal(), buy: () => buyModal(), 'buy-edit': b => buyModal(b.dataset.id)
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-cmp]'); if (b && ACT[b.dataset.cmp] && ctx.canUse()) ACT[b.dataset.cmp](b); });
  document.addEventListener('input', e => {
    if (!e.target.matches('[data-cmpq]')) return; const q = norm(e.target.value);
    document.querySelectorAll('.cgrp').forEach(g => { let any = false; g.querySelectorAll('.crow').forEach(r => { const ok = r.dataset.n.includes(q); r.classList.toggle('hid', !ok); any = any || ok; }); g.classList.toggle('hid', !any); });
  });
  document.addEventListener('submit', e => {
    if (!e.target.matches('[data-cmpf=want]')) return; e.preventDefault(); const i = e.target.querySelector('input'), name = i.value.trim(); if (!name) return; i.blur();
    const p = P().find(x => norm(x.name) === norm(name)), pl = curPlace();
    commit([p ? ['upd', 'prods', p.id, { want: true }] : ['set', 'prods', { id: uid(), name, mode: 'n', qty: 0, min: 0, cat: '', place: placeName(pl) ? pl : '', size: 1, unit: 'un', want: true }]]);
  });
  return { view };
}
