// Baja los productos de la tienda web de Changomas (masonline.com.ar). No usa datos de la app ni de ningún hogar.
const BASE = 'https://www.masonline.com.ar/api/catalog_system/pub', PAGE = 50, MAX = 2500;   // la tienda no pagina más allá de 2500
const SKIP = ['indumentaria', 'automotor', 'deportes', 'electro'];   // rubros que no son del súper ni de la casa
export const IMG = 'https://masonlineprod.vteximg.com.br/arquivos/ids/*-300-300/p.jpg';
const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
export async function get(path, { fetchFn = fetch, pause = 250, base = BASE } = {}) {
  for (let k = 0; ; k++) {
    try {
      const r = await fetchFn(base + path, { headers: { accept: 'application/json', 'user-agent': 'precios-hogar/1.0' }, signal: AbortSignal.timeout(30000) });
      if (r.ok) { const j = await r.json(); await wait(pause); return { j, total: +(r.headers.get('resources') || '').split('/')[1] || 0 }; }
      if (r.status !== 429 && r.status < 500) throw Object.assign(new Error(`HTTP ${r.status} en ${path}`), { fatal: true });
      throw new Error(`HTTP ${r.status}`);
    } catch (e) { if (e.fatal || k >= 3) throw e; await wait(pause * 10 * (k + 1)); }
  }
}
// own: solo lo que vende la propia tienda, sin vendedores externos
export function row(p, own) {
  const i = p.items?.[0], o = i?.sellers?.find(s => s.sellerId === '1')?.commertialOffer || (own ? null : i?.sellers?.[0]?.commertialOffer); if (!i?.ean || (own && !o)) return null;
  const [top = '', sub = ''] = String(p.categories?.[0] || '').split('/').filter(Boolean), ok = o?.Price > 0 && o.AvailableQuantity > 0;
  return { id: i.ean, name: p.productName.trim(), p: ok ? o.Price : 0, list: ok && o.ListPrice > o.Price ? o.ListPrice : 0, kg: i.measurementUnit === 'kg' ? 1 : 0, img: (String(i.images?.[0]?.imageUrl || '').match(/\/ids\/(\d+)/) || [])[1] || '', top, sub, brand: String(p.brand || '').trim() };
}
export async function collect(opt = {}) {
  const { j: tree } = await get('/category/tree/3', opt), items = new Map(), log = opt.log || console.log; let total = 0, seen = 0;
  const walk = async (path, name, kids) => {
    const first = await get(`/products/search?fq=C:/${path}/&_from=0&_to=${PAGE - 1}`, opt);
    if (first.total > MAX && kids?.length) { for (const k of kids) await walk(`${path}/${k.id}`, `${name} / ${k.name}`, k.children); return; }
    let list = first.j, n = 0; for (let a = PAGE; ; a += PAGE) { n += list.length; list.forEach(p => { const r = row(p, opt.own); if (r) items.set(r.id, r); }); if (a >= Math.min(first.total, MAX)) break; list = (await get(`/products/search?fq=C:/${path}/&_from=${a}&_to=${a + PAGE - 1}`, opt)).j; }
    total += first.total; seen += n; log(`${name}: ${n} de ${first.total}`);
  };
  for (const c of tree) if (!(opt.skip || SKIP).some(x => norm(c.name).startsWith(x))) await walk(c.id, c.name, c.children);
  return { items: [...items.values()], total, seen, img: opt.img || IMG };
}
