// Baja los precios de la tienda web de Changomas (masonline.com.ar) y arma changomas.json.
// Uso: node precios-changomas.mjs <archivo de salida>. No usa datos de la app ni de ningún hogar.
import { writeFileSync } from 'node:fs';
const BASE = 'https://www.masonline.com.ar/api/catalog_system/pub', PAGE = 50, MAX = 2500;   // la tienda no pagina más allá de 2500
const CATS = ['almacen', 'desayunos y meriendas', 'bebidas', 'limpieza', 'panaderia', 'frescos', 'congelados', 'carniceria', 'frutas y verduras', 'perfumeria', 'farmacia', 'bebes y ninos', 'mascotas'];
const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
export async function get(path, { fetchFn = fetch, pause = 300 } = {}) {
  for (let k = 0; ; k++) {
    try {
      const r = await fetchFn(BASE + path, { headers: { accept: 'application/json', 'user-agent': 'precios-hogar/1.0' }, signal: AbortSignal.timeout(30000) });
      if (r.ok) { const j = await r.json(); await wait(pause); return { j, total: +(r.headers.get('resources') || '').split('/')[1] || 0 }; }
      if (r.status !== 429 && r.status < 500) throw Object.assign(new Error(`HTTP ${r.status} en ${path}`), { fatal: true });
      throw new Error(`HTTP ${r.status}`);
    } catch (e) { if (e.fatal || k >= 3) throw e; await wait(pause * 10 * (k + 1)); }
  }
}
// [código de barras, nombre, precio, precio de lista (0 si es igual), 1 si el precio es por kilo]
export function row(p) {
  const i = p.items?.[0], o = i?.sellers?.[0]?.commertialOffer; if (!i?.ean || !(o?.Price > 0) || !(o.AvailableQuantity > 0)) return null;
  return [i.ean, p.productName.trim(), o.Price, o.ListPrice > o.Price ? o.ListPrice : 0, i.measurementUnit === 'kg' ? 1 : 0];
}
export async function collect(opt = {}) {
  const { j: tree } = await get('/category/tree/2', opt), rows = new Map(), log = opt.log || console.log;
  const missing = CATS.filter(c => !tree.some(t => norm(t.name).startsWith(c))); if (missing.length) log('Categorías que no están:', missing.join(', '));
  const walk = async (path, name, kids) => {
    const first = await get(`/products/search?fq=C:/${path}/&_from=0&_to=${PAGE - 1}`, opt);
    if (first.total > MAX && kids?.length) { for (const k of kids) await walk(`${path}/${k.id}`, `${name} / ${k.name}`, null); return; }
    let list = first.j; for (let a = PAGE; ; a += PAGE) { list.forEach(p => { const r = row(p); if (r) rows.set(r[0], r); }); if (a >= Math.min(first.total, MAX)) break; list = (await get(`/products/search?fq=C:/${path}/&_from=${a}&_to=${a + PAGE - 1}`, opt)).j; }
    log(`${name}: ${first.total}`);
  };
  for (const c of tree) if (CATS.some(x => norm(c.name).startsWith(x))) await walk(c.id, c.name, c.children);
  return [...rows.values()].sort((a, b) => a[1].localeCompare(b[1], 'es'));
}
if (process.argv[1] && import.meta.url.endsWith('precios-changomas.mjs') && process.argv[2]) {
  const rows = await collect(); if (rows.length < 5000) throw new Error(`Solo ${rows.length} productos: algo cambió en la tienda. No se publica.`);
  writeFileSync(process.argv[2], JSON.stringify({ d: new Date().toISOString(), rows })); console.log(rows.length, 'productos');
}
