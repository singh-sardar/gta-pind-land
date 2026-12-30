import * as THREE from 'three';

/*  Kapde di hatti: winter wear, bought once and then worn from the almirah.
    base = outfit mesh worn underneath, layer = woollen garment built on top (actors.js), sleeves = tint the base sleeves too. */
export const CLOTHES = {
  m: [
    { k: 'wear_sweater', base: 'outfit_shirt', layer: 'sweater', sleeves: true, price: 900, color: '#6b4a2e', name: ['Woollen sweater', 'ਊਨੀ ਸਵੈਟਰ'] },
    { k: 'wear_jacket', base: 'outfit_shirt', layer: 'jacket', sleeves: true, price: 2200, color: '#2b2b2e', name: ['Jacket and jeans', 'ਜੈਕਟ ਤੇ ਜੀਨਜ਼'] },
    { k: 'wear_loi', base: 'outfit_kurta', layer: 'shawl', price: 1500, color: '#c9b99a', name: ['Kurta and woollen loi', 'ਕੁੜਤਾ ਤੇ ਊਨੀ ਲੋਈ'] },
  ],
  f: [
    { k: 'wear_cardigan', base: 'outfit_suit', layer: 'sweater', price: 900, color: '#7a1022', name: ['Suit and cardigan', 'ਸੂਟ ਤੇ ਕਾਰਡੀਗਨ'] },
    { k: 'wear_jacket_f', base: 'outfit_suit', layer: 'jacket', price: 2200, color: '#16264f', name: ['Suit and jacket', 'ਸੂਟ ਤੇ ਜੈਕਟ'] },
    { k: 'wear_shawl', base: 'outfit_suit', layer: 'shawl', price: 1500, color: '#e8dcc4', name: ['Suit and woollen shawl', 'ਸੂਟ ਤੇ ਊਨੀ ਸ਼ਾਲ'] },
  ],
};
export const garment = k => CLOTHES.m.find(c => c.k === k) ?? CLOTHES.f.find(c => c.k === k);

/** Winter wear is cheaper in Vaisakh (season 2), when nobody wants wool. */
export const price = (item, season) => season === 2 ? Math.round(item.price * 0.7) : item.price;

/** 'ok' (paid, now in save.wardrobe), 'owned' or 'poor'. */
export function buy(save, item) {
  const own = save.wardrobe ??= [], p = price(item, save.season);
  if (own.includes(item.k)) return 'owned';
  if (save.money < p) return 'poor';
  save.money -= p; own.push(item.k); return 'ok';
}

/** The stall: a low takht with folded woollens and shawls hanging from a bamboo rail. Local +z is the front. */
export function stall() {
  const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x6e4a2c, roughness: 0.85 }), box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  box(1.6, 0.08, 0.8, wood, 0, 0.5, 0); for (const x of [-0.75, 0.75]) for (const z of [-0.35, 0.35]) box(0.06, 0.5, 0.06, wood, x, 0.25, z);
  const cols = ['#6b4a2e', '#2b2b2e', '#c9b99a', '#7a1022', '#16264f', '#e8dcc4', '#0f5a3c'], wool = c => new THREE.MeshStandardMaterial({ color: c, roughness: 1 });
  cols.slice(0, 6).forEach((c, i) => box(0.36, 0.07, 0.3, wool(c), -0.55 + (i % 3) * 0.55, 0.575 + Math.floor(i / 3) * 0.075, -0.15 + Math.floor(i / 3) * 0.02));
  for (const x of [-0.8, 0.8]) box(0.04, 1.9, 0.04, wood, x, 0.95, -0.55); box(1.7, 0.04, 0.04, wood, 0, 1.85, -0.55);
  cols.forEach((c, i) => { const o = box(0.2, 0.9, 0.012, wool(c), -0.66 + i * 0.22, 1.38, -0.55); o.rotation.y = 0.15 * Math.sin(i * 2.1); });
  return g;
}
