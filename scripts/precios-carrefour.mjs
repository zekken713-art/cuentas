// Baja los productos de la tienda web de Carrefour. Usa la misma plataforma que Changomas.
import { collect as vtex } from './precios-changomas.mjs';
const SKIP = ['test', 'electro', 'indumentaria', 'gift', 'jugueteria', 'automotor', 'aire libre', 'garantia'];   // lo que no es del súper ni de la casa
export const collect = (opt = {}) => vtex({ base: 'https://www.carrefour.com.ar/api/catalog_system/pub', skip: SKIP, own: true, img: 'https://carrefourar.vteximg.com.br/arquivos/ids/*-300-300/p.jpg', ...opt });
