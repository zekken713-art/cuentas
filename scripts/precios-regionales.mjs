// Lee el catálogo público de Regionales San Juan (vinoteca de Bahía Blanca): una sola página con todos sus productos.
const SITE = 'https://regionalessanjuan.com.ar';
const text = s => String(s).replace(/<[^>]*>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
const title = s => text(s).toLowerCase().replace(/(^|[\s(])\p{L}/gu, c => c.toUpperCase());
export function parse(html) {
  return html.split('<article').slice(1).map(a => {
    const g = r => (a.match(r) || [])[1] || '', slug = g(/href="\/productos\/([\w-]+)"/), name = title(g(/<h3[^>]*>([\s\S]*?)<\/h3>/)); if (!slug || !name) return null;
    return { id: 'r' + slug, name, p: +g(/data-stock="(-?[\d.]+)"/) > 0 ? +g(/data-price="([\d.]+)"/) || 0 : 0, list: 0, kg: 0, img: g(/src="\/images\/catalog\/([\w.-]+)"/), top: 'Bebidas', sub: title(g(/class="category"[^>]*>([^<]*)</)), brand: '' };
  }).filter(Boolean);
}
export async function collect({ fetchFn = fetch } = {}) {
  const r = await fetchFn(SITE + '/productos', { headers: { 'user-agent': 'precios-hogar/1.0' }, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const html = await r.text(), items = parse(html); return { items, total: html.split('<article').length - 1, seen: items.length, img: SITE + '/images/catalog/*' };
}
