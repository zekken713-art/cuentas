// Íconos de línea de Compras, del color del texto. Mismo estilo que los de app.js (clase "si")
const s = d => `<svg class="si" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const Ic = {
  mic: s('<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7"/>'),
  paste: s('<rect x="5" y="4" width="14" height="17.5" rx="2.5"/><path d="M9 2.5h6v3H9zM9 11h6M9 15.5h4"/>'),
  basket: s('<path d="M3 10h18l-1.8 9a2 2 0 0 1-2 1.6H6.8a2 2 0 0 1-2-1.6z"/><path d="m7.5 10 3-6.5M16.5 10l-3-6.5M10 14v3M14 14v3"/>'),
  trash: s('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6"/>'),
  x: s('<path d="M18 6 6 18M6 6l12 12"/>'), tick: s('<path d="m5 12.5 4.5 4.5L19 7.5"/>'), check: s('<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>'), half: s('<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>'),
  list: s('<path d="m3.5 6 1.5 1.5L7.5 5M3.5 12.5 5 14l2.5-2.5M3.5 19 5 20.5 7.5 18M11.5 6.5H21M11.5 13H21M11.5 19.5H21"/>'),
  receipt: s('<path d="M5 2.5v19l2.3-1.5 2.4 1.5L12 20l2.3 1.5 2.4-1.5 2.3 1.5v-19l-2.3 1.5-2.4-1.5L12 4 9.7 2.5 7.3 4z"/><path d="M9 9h6M9 13.5h6"/>'),
  cart: s('<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3.5h3l2.4 11.6a1.6 1.6 0 0 0 1.6 1.3h8.2a1.6 1.6 0 0 0 1.6-1.3L21 7.5H6.3"/>'),
  box: s('<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>'),
  tag: s('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/>'),
  sliders: s('<path d="M4 6h9M19 6h1M4 12h3M13 12h7M4 18h10M20 18h0"/><circle cx="16" cy="6" r="2.2"/><circle cx="10" cy="12" r="2.2"/><circle cx="17" cy="18" r="2.2"/>'),
  cal: s('<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
  pot: s('<path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM1.5 12H4M20 12h2.5"/><path d="M9 6.5c0-1.5 1.5-1.5 1.5-3M14 6.5c0-1.5 1.5-1.5 1.5-3"/>'),
  spark: s('<path d="M11 3.5 13 9l5.5 2L13 13l-2 5.5L9 13l-5.5-2L9 9z"/><path d="M18.5 15.5v5M16 18h5"/>'), treat: s('<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8z"/>'),
  search: s('<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.5-4.5"/>'), link: s('<path d="M10 14a4.5 4.5 0 0 0 6.5.4l3-3a4.5 4.5 0 0 0-6.4-6.4L11.5 6.5"/><path d="M14 10a4.5 4.5 0 0 0-6.5-.4l-3 3a4.5 4.5 0 0 0 6.4 6.400l1.6-1.5"/>'),
  warn: s('<path d="M10.4 4 2.3 18a1.9 1.9 0 0 0 1.6 2.800h16.200a1.9 1.9 0 0 0 1.6-2.800L13.6 4a1.9 1.9 0 0 0-3.2 0z"/><path d="M12 9.500v4M12 17h0"/>'),
  cam: s('<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.2"/>'), img: s('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m21 15.5-5-5L5.5 20"/>'),
  coin: s('<circle cx="12" cy="12" r="9"/><path d="M15 8.800c-.6-.9-1.7-1.3-3-1.3-1.8 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.3-1.2 2.2-3 2.2-1.4 0-2.6-.5-3.2-1.500M12 5.500v13"/>'),
  flame: s('<path d="M12 21.500c4 0 6.8-2.7 6.8-6.5 0-4.5-3.8-6-4.3-12-3 1.6-4.7 4.5-4.3 7.5-1-.5-1.7-1.5-2-2.700C6.3 9.5 5.2 12 5.2 15c0 3.8 2.8 6.5 6.8 6.500z"/>'),
  file: s('<path d="M14 2.500H7a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.500z"/><path d="M14 2.500v5h5M9 13h6M9 17h6"/>'), folder: s('<path d="M3 6.500a2 2 0 0 1 2-2h4l2.5 2.500H19a2 2 0 0 1 2 2v8.500a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  bulb: s('<path d="M9 17.500c0-2-3-3.5-3-7.500a6 6 0 0 1 12 0c0 4-3 5.5-3 7.500zM9.5 21h5"/>'), gift: s('<rect x="3.5" y="8" width="17" height="4.5" rx="1"/><path d="M5 12.500V21h14v-8.500M12 8v13M12 8S10.5 3 8 3.5 7.5 8 12 8zm0 0s1.5-5 4-4.500S16.5 8 12 8z"/>'),
  scale: s('<path d="M12 3.500V21M7.5 21h9M4.5 6.500h15"/><path d="m5.5 6.5-3 7a3 3 0 0 0 6 0zM18.5 6.500l-3 7a3 3 0 0 0 6 0z"/>'), pencil: s('<path d="M16.5 3.500a2.1 2.1 0 0 1 3 0l1 1a2.1 2.1 0 0 1 0 3L8 20l-5 1 1-5z"/><path d="m14 6 4 4"/>'),
  undo: s('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'), stop: s('<rect x="5.5" y="5.5" width="13" height="13" rx="2.5"/>'), up: s('<path d="M12 20V5M5.5 11 12 4.5 18.5 11"/>'), bell: s('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>'),
  cash: s('<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.8"/><path d="M6 12h0M18 12h0"/>'), back: s('<path d="M19 12H5M11 5.5 4.5 12l6.5 6.5"/>'), dots: s('<path d="M12 5.500h0M12 12h0M12 18.500h0" stroke-width="3.2"/>'), grip: s('<path d="M9 6h0M15 6h0M9 12h0M15 12h0M9 18h0M15 18h0" stroke-width="3"/>'),
  clock: s('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  eye: s('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'), eyeoff: s('<path d="M3 3l18 18"/><path d="M10.6 5.100A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 6.500C3.6 8.3 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 4-.9"/>'),
  // rubros y categorías
  meat: s('<path d="M13.5 4C9 4 4 7.5 4 12.500c0 3.5 2.5 5 5 5 3.5 0 4 3 6.5 3 3 0 5-4 5-8.500C20.5 7 17.5 4 13.5 4z"/><circle cx="13" cy="9.5" r="2.3"/>'), chicken: s('<path d="M13 14.500c-3 1.5-6.5-.5-6.5-4.5 0-4 3.5-7 7.5-7s6.5 2.5 6.5 6-3 6-7.5 5.500z"/><path d="m9.5 14-4 4M5.5 18a1.8 1.8 0 1 0-2.5 1.500A1.8 1.8 0 1 0 6 20.5 1.8 1.8 0 0 0 5.5 18z"/>'),
  leaf: s('<path d="M20.5 3.500C11 3.5 5 7 5 13a6 6 0 0 0 6 6c6.5 0 9.5-6 9.5-15.500z"/><path d="M3.5 21C6 15.5 10 12 14.5 9.5"/>'), bread: s('<path d="M5 11.500A3.8 3.8 0 0 1 6.5 4.500h11a3.8 3.8 0 0 1 1.5 7V18a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M9.5 9v3M14.5 9v3"/>'),
  nut: s('<path d="M4.5 9.500h15C19.5 16 16 20 12 21.5 8 20 4.5 16 4.5 9.500z"/><path d="M4 9.500C4 6.5 7.5 5 12 5s8 1.5 8 4.500zM12 5V2.5"/>'), store: s('<path d="M4 10.500V20h16v-9.500M9.5 20v-5.500h5V20"/><path d="M4.5 4h15l1.5 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z"/>'),
  tent: s('<path d="M12 3.5 3 11h18zM5 11v9.500M19 11v9.500M12 3.500V2M3.5 20.500h17M9.5 11v3M14.5 11v3"/>'), pill: s('<rect x="2" y="8" width="20" height="8" rx="4" transform="rotate(-45 12 12)"/><path d="m9 9 6 6"/>'), building: s('<rect x="4.5" y="3" width="15" height="18" rx="2"/><path d="M9 7.500h0M12 7.500h0M15 7.500h0M9 11.500h0M12 11.500h0M15 11.500h0M10 21v-5h4v5"/>'),
  can: s('<ellipse cx="12" cy="5" rx="6.5" ry="2.5"/><path d="M5.5 5v14c0 1.4 2.9 2.5 6.5 2.500s6.5-1.1 6.5-2.500V5M5.5 10c0 1.4 2.9 2.5 6.5 2.500s6.5-1.1 6.5-2.5"/>'), bottle: s('<path d="M10 2.500h4v4.500l2 3.500V20a1.5 1.5 0 0 1-1.5 1.500h-5A1.5 1.5 0 0 1 8 20v-9.500L10 7zM8 13h8M8 17h8"/>'),
  cheese: s('<path d="M3 11 17 4c2.5 1 4 4 4 7v8.500H3zM3 11h18"/><circle cx="8.5" cy="15" r="1.3"/><circle cx="15" cy="16" r="1.3"/>'), snow: s('<path d="M12 2.500v19M3.8 7.200l16.4 9.600M20.2 7.2 3.8 16.800M9.5 4 12 6.5 14.5 4M9.5 20l2.5-2.5 2.5 2.5"/>'), coffee: s('<path d="M4 9h13v6.500a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM17 10.500h1.500a2.7 2.7 0 0 1 0 5.500H17M8 3v2.500M12.5 3v2.5"/>'),
  spray: s('<path d="M9 10.500h6a2 2 0 0 1 1 1.800V20a1.5 1.5 0 0 1-1.5 1.500h-5A1.5 1.5 0 0 1 8 20v-7.700a2 2 0 0 1 1-1.800zM10 10.500V7H8V3h7l2 2.500M19.5 3.500h0M19.5 7h0"/>'), soap: s('<path d="M7 11h10v9a1.5 1.5 0 0 1-1.5 1.500h-7A1.5 1.5 0 0 1 7 20zM9.5 11V8h5v3M12 8V3.500h4.500M10 15.500h4"/>'), baby: s('<path d="M8.5 8.500h7V20a1.5 1.5 0 0 1-1.5 1.500h-4A1.5 1.5 0 0 1 8.5 20zM7.5 8.500h9M9.5 8.500C9.5 6 10.5 6 10.5 4a1.5 1.5 0 0 1 3 0c0 2 1 2 1 4.500M8.5 13h3M8.5 17h3"/>'),
  paw: s('<circle cx="6" cy="11" r="1.8"/><circle cx="10" cy="6.5" r="1.8"/><circle cx="15" cy="6.5" r="1.8"/><circle cx="19" cy="11" r="1.8"/><path d="M12.5 11.500c-3 0-5 3-5 5.3 0 2 1.5 2.7 2.7 2.7 1 0 1.5-.5 2.3-.5s1.3.5 2.3.5c1.2 0 2.7-.7 2.7-2.7 0-2.3-2-5.3-5-5.300z"/>'), home: s('<path d="M3.5 11 12 3.5 20.5 11M6 9v11.500h12V9M10 20.500V15h4v5.5"/>'), tree: s('<path d="m12 2.5 5 6.500h-3l5 7H5l5-7H7zM12 16v5.5"/>')
};
// "$" delante de un importe
export const money = input => `<span class="mny"><i>$</i>${input}</span>`;
// Aclaración que se abre con la ⓘ, sin ocupar lugar a la vista
export const tip = (label, hint) => `<div class="fld tipl"><label>${label} <button type="button" class="ii" data-tip aria-label="Más info">i</button></label><div class="hnt tip hid">${hint}</div></div>`;
