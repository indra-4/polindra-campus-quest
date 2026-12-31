export interface CollectibleItem {
  id: string;
  name: string;
  emoji: string;
  coord: [number, number];
  xpBonus: number;
  pointBonus: number;
}

/**
 * Item koleksi & easter egg kampus yang tersebar di sekitar koridor teduh (is_shaded)
 * agar pemain terdorong menjelajah area rindang Polindra.
 */
export const CAMPUS_COLLECTIBLES: CollectibleItem[] = [
  {
    id: 'item-buku-panduan',
    name: 'Buku Panduan Maba',
    emoji: '📘',
    coord: [108.28148, -6.40805],
    xpBonus: 30,
    pointBonus: 60,
  },
  {
    id: 'item-tumbler-hijau',
    name: 'Tumbler Kampus Hijau',
    emoji: '🧴',
    coord: [108.28082, -6.40822],
    xpBonus: 35,
    pointBonus: 70,
  },
  {
    id: 'item-ktm-emas',
    name: 'KTM Edisi Spesial',
    emoji: '💳',
    coord: [108.28182, -6.40792],
    xpBonus: 40,
    pointBonus: 80,
  },
  {
    id: 'item-kopi-kantin',
    name: 'Es Kopi Kampus',
    emoji: '🧋',
    coord: [108.28082, -6.40791],
    xpBonus: 30,
    pointBonus: 65,
  },
  {
    id: 'item-kunci-lab',
    name: 'Koin Smart Campus',
    emoji: '🪙',
    coord: [108.28083, -6.40872],
    xpBonus: 45,
    pointBonus: 90,
  },
];
