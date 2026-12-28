// Baja los precios de la tienda web de la Cooperativa Obrera (lacoopeencasa.coop). No usa datos de la app ni de ningún hogar.
const API = 'https://api.lacoopeencasa.coop/api', ROOTS = ['2', '3', '4', '5', '6', '7'];   // almacén, frescos, bebidas, perfumería, limpieza, casa y jardín
const wait = ms => new Promise(r => setTimeout(r, ms));
export async function call(path, body, { fetchFn = fetch, pause = 250 } = {}) {
  for (let k = 0; ; k++) {
    try {
      const r = await fetchFn(API + path, { method: body ? 'POST' : 'GET', headers: { accept: 'application/json', 'user-agent': 'precios-hogar/1.0', ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30000) });
      if (r.ok) { const j = await r.json(); await wait(pause); return j; }
      throw Object.assign(new Error(`HTTP ${r.status} en ${path}`), { fatal: r.status !== 429 && r.status < 500 });
    } catch (e) { if (e.fatal || k >= 3) throw e; await wait(pause * 10 * (k + 1)); }
  }
}
// [c + código interno, nombre, precio, precio anterior (0 si no bajó), 1 si el precio es por kilo]. La tienda no informa el código de barras.
export function row(a) {
  const p = parseFloat(a?.precio), b = parseFloat(a?.precio_anterior), n = String(a?.descripcion || '').replace(/\s+/g, ' ').trim(); if (!a?.cod_interno || !n || !(p > 0)) return null;
  return ['c' + a.cod_interno, n[0].toUpperCase() + n.slice(1), p, b > p ? b : 0, /^kg/i.test(String(a.unimed_desc || '').trim()) && parseFloat(a.gramaje || 1) === 1 ? 1 : 0];
}
const listing = (id, page) => ({ id_busqueda: id, pagina: page, filtros: { tipo_seleccion: 'categoria', categoria: [], marca: [], preciomenor: -1, preciomayor: -1, filtros_gramaje: [], filtros_descuento: [], cant_articulos: 0, ofertas: false, modificado: false, primer_filtro: '' } });
export async function collect(opt = {}) {
  const log = opt.log || console.log, rows = new Map(), cats = (await call('/categorias/listado', null, opt)).datos || [];
  const kids = new Map(); cats.forEach(c => { const k = String(c.id_categoria_padre); kids.set(k, [...(kids.get(k) || []), c]); });
  const leaves = [], seen = new Set(), walk = (id, name) => { if (seen.has(id)) return; seen.add(id); const K = kids.get(id) || []; if (!K.length) leaves.push({ id, name }); K.forEach(k => walk(String(k.id_categoria), k.descripcion)); };
  ROOTS.forEach(r => walk(r, r)); log(`${leaves.length} categorías`);
  // Suma una página y dice si trajo algo que no estuviera ya en esa misma recorrida
  const take = (list, own) => { let fresh = 0; list.forEach(a => { const r = row(a); if (a?.cod_interno && !own.has(a.cod_interno)) { own.add(a.cod_interno); fresh++; } if (r) rows.set(r[0], r); }); return fresh; };
  const drain = async (name, page) => { const own = new Set(); try { for (let n = 0; n < 200; n++) if (!take(await page(n, own.size), own)) break; return true; } catch (e) { log(`${name}: ${e.message}`); return false; } };
  let bad = 0;
  for (const c of leaves) { bad = await drain(c.name, async n => (await call('/articulos/pagina', listing(c.id, n), opt)).datos?.articulos || []) ? 0 : bad + 1; if (bad >= 5) { log('El listado por categoría no responde'); break; } }
  log(`Por categoría: ${rows.size}`);
  // Si el listado falla o viene corto, se usa el buscador de la tienda con el nombre de cada categoría
  if (rows.size < (opt.enough ?? 5000)) {
    bad = 0;
    for (const t of [...new Set(leaves.map(c => c.name))]) { bad = await drain(t, async (n, got) => { const d = (await call(`/buscar/articulos?q=${encodeURIComponent(t)}&offset=${got}&pedido=0`, null, opt)).datos; return Array.isArray(d) ? d : []; }) ? 0 : bad + 1; if (bad >= 5) break; }
    log(`Con el buscador: ${rows.size}`);
  }
  return [...rows.values()].sort((a, b) => a[1].localeCompare(b[1], 'es'));
}
