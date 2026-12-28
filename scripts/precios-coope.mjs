// Baja los productos de la tienda web de la Cooperativa Obrera (lacoopeencasa.coop). No usa datos de la app ni de ningún hogar.
const API = 'https://api.lacoopeencasa.coop/api', TOP = 2 ** 24;
const ROOTS = { 2: 'Almacén', 3: 'Frescos', 4: 'Bebidas', 5: 'Perfumería', 6: 'Limpieza', 7: 'Casa y Jardín' };
export const IMG = 'https://www.lacoopeencasa.coop/media/lcec/publico/articulos/*';
const wait = ms => new Promise(r => setTimeout(r, ms));
export async function call(path, body, { fetchFn = fetch, pause = 200 } = {}) {
  for (let k = 0; ; k++) {
    try {
      const r = await fetchFn(API + path, { method: body ? 'POST' : 'GET', headers: { accept: 'application/json', 'user-agent': 'precios-hogar/1.0', ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30000) });
      if (r.ok) { const j = await r.json(); await wait(pause); return j; }
      throw Object.assign(new Error(`HTTP ${r.status} en ${path}`), { fatal: r.status !== 429 && r.status < 500 });
    } catch (e) { if (e.fatal || k >= 3) throw e; await wait(pause * 10 * (k + 1)); }
  }
}
const cap = s => s && s[0].toUpperCase() + s.slice(1);
export function row(a, names = new Map()) {
  const p = parseFloat(a?.precio), b = parseFloat(a?.precio_anterior), n = String(a?.descripcion || '').replace(/\s+/g, ' ').trim(); if (!a?.cod_interno || !n || !(p > 0)) return null;
  // La tienda no informa el código de barras: el identificador es c + su código interno
  return { id: 'c' + a.cod_interno, name: cap(n), p, list: b > p ? b : 0, kg: /^kg/i.test(String(a.unimed_desc || '').trim()) && parseFloat(a.gramaje || 1) === 1 ? 1 : 0, img: String(a.imagen || '').split('/articulos/')[1] || '', top: ROOTS[a.id_categoria_inicial] || names.get(String(a.id_categoria_inicial)) || '', sub: names.get(String(a.id_categoria_secundaria)) || '', brand: String(a.marca_desc || '').trim().toLowerCase().replace(/(^|[\s.-])\p{L}/gu, x => x.toUpperCase()) };
}
const listing = (id, a, b) => ({ id_busqueda: id, pagina: 0, filtros: { tipo_seleccion: 'categoria', categoria: [], marca: [], preciomenor: a, preciomayor: b, filtros_gramaje: [], filtros_descuento: [], cant_articulos: 0, ofertas: false, modificado: true, primer_filtro: 'precio' } });
export async function collect(opt = {}) {
  const log = opt.log || console.log, items = new Map(), all = (await call('/categorias/listado', null, opt)).datos || [], names = new Map(all.map(c => [String(c.id_categoria), String(c.descripcion).trim()]));
  const kids = id => all.filter(c => String(c.id_categoria_padre) === id && String(c.id_categoria) !== id).map(c => String(c.id_categoria)); let total = 0, seen = 0;
  for (const [id, name] of Object.entries(ROOTS)) {
    const got = new Set(); let count = 0;
    // La tienda corta los listados largos: se parte el rango de precios (en enteros) hasta que cada tramo entra completo
    const go = async (a, b, cat = id) => {
      const d = (await call('/articulos/pagina', listing(cat, a, b), opt)).datos || {}, L = d.articulos || [], n = +d.cantidad_articulos || 0; if (b === TOP) count = Math.max(count, a === 0 ? n : 0);
      L.forEach(x => { got.add(x.cod_interno); const r = row(x, names); if (r) items.set(r.id, r); });
      if (n <= L.length) return;
      if (b - a <= 1) { for (const k of kids(cat)) await go(a, b, k); return; }   // muchos al mismo precio: se separan por subcategoría
      const m = Math.floor((a + b) / 2); await go(a, m); await go(m, b);
    };
    await go(0, TOP); total += count; seen += got.size; log(`${name}: ${got.size} de ${count}`);
  }
  return { items: [...items.values()], total, seen, img: IMG };
}
