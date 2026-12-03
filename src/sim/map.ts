// Sternenkarte eines Sektors: Knoten in Spalten von links (Start) nach rechts (Endgegner).
// Von jedem Knoten führen Sprungwege zu Knoten der nächsten Spalte.
import { nextRandom } from './rng';

export type NodeKind = 'start' | 'fight' | 'event' | 'shop' | 'boss';

export interface MapNode {
  id: number;
  col: number;
  /** Senkrechte Lage, 0 (oben) bis 1 (unten). */
  y: number;
  kind: NodeKind;
  /** Gegner bei Kampf- und Endgegnerknoten. */
  enemy?: string;
  /** Erreichbare Knoten der nächsten Spalte. */
  links: number[];
}

export interface SectorMap {
  name: string;
  columns: number;
  nodes: MapNode[];
}

export const COLUMNS = 8;

/** Gegner je Spalte: weiter rechts wird es gefährlicher. */
export const ENEMY_POOLS: string[][] = [
  [],
  ['rostwespe', 'schrotthai'],
  ['rostwespe', 'schrotthai'],
  ['schrotthai', 'giftwespe'],
  ['giftwespe', 'schrotthai'],
  ['giftwespe', 'rudelfuehrer'],
  ['rudelfuehrer', 'giftwespe'],
];
export const BOSS = 'eisenrochen';

const SECTOR_NAMES = ['Glutnebel', 'Aschegürtel', 'Kobaltweite', 'Rostdrift', 'Splitterfeld'];

/** Zieht einen Gegner passend zur Spalte. */
export function enemyForColumn(col: number, random: () => number): string {
  const pool = ENEMY_POOLS[Math.max(1, Math.min(ENEMY_POOLS.length - 1, col))];
  return pool[Math.floor(random() * pool.length)];
}

export function generateMap(seed: number): SectorMap {
  const rng = { rng: seed | 0 };
  const random = () => nextRandom(rng);
  const nodes: MapNode[] = [];
  const columns: MapNode[][] = [];

  for (let col = 0; col < COLUMNS; col++) {
    const last = col === COLUMNS - 1;
    const count = col === 0 || last ? 1 : 2 + Math.floor(random() * 3);
    const list: MapNode[] = [];
    for (let i = 0; i < count; i++) {
      const base = count === 1 ? 0.5 : 0.12 + (0.76 * i) / (count - 1);
      const jitter = count === 1 ? 0 : (random() - 0.5) * 0.12;
      const node: MapNode = {
        id: nodes.length,
        col,
        y: Math.max(0.05, Math.min(0.95, base + jitter)),
        kind: col === 0 ? 'start' : last ? 'boss' : random() < 0.55 ? 'fight' : 'event',
        links: [],
      };
      if (node.kind === 'boss') node.enemy = BOSS;
      nodes.push(node);
      list.push(node);
    }
    columns.push(list);
  }

  // Ein Händler in der Mitte des Sektors ist sicher, ein zweiter möglich
  const shopCol = columns[3 + Math.floor(random() * 3)];
  shopCol[Math.floor(random() * shopCol.length)].kind = 'shop';
  if (random() < 0.5) {
    const extra = columns[1 + Math.floor(random() * 2)];
    extra[Math.floor(random() * extra.length)].kind = 'shop';
  }
  // Die erste Spalte hat immer mindestens einen Kampf
  if (!columns[1].some((n) => n.kind === 'fight')) columns[1][0].kind = 'fight';
  for (const node of nodes) if (node.kind === 'fight') node.enemy = enemyForColumn(node.col, random);

  // Sprungwege: nach Rang verbinden, damit sich Wege kaum kreuzen
  for (let col = 0; col + 1 < COLUMNS; col++) {
    const from = columns[col];
    const to = columns[col + 1];
    from.forEach((node, i) => {
      const j = from.length === 1 ? -1 : Math.round((i * (to.length - 1)) / (from.length - 1));
      if (j < 0) {
        node.links = to.map((n) => n.id);
        return;
      }
      node.links.push(to[j].id);
      const side = random() < 0.5 ? -1 : 1;
      if (random() < 0.55 && to[j + side]) node.links.push(to[j + side].id);
    });
    // Jeder Knoten braucht mindestens einen Zugang
    for (const target of to) {
      if (from.some((n) => n.links.includes(target.id))) continue;
      const nearest = from.reduce((a, b) => (Math.abs(b.y - target.y) < Math.abs(a.y - target.y) ? b : a));
      nearest.links.push(target.id);
    }
    for (const node of from) node.links.sort((a, b) => nodes[a].y - nodes[b].y);
  }

  return { name: SECTOR_NAMES[Math.floor(random() * SECTOR_NAMES.length)], columns: COLUMNS, nodes };
}
