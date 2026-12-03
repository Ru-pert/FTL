// Darstellung der Sternenkarte: Knoten als Symbole, Sprungwege als Linien, das eigene Schiff
// am aktuellen Standort. Liest den Durchlauf nur, ändert ihn nie.
import { SHIPS } from '../data/ships';
import type { MapNode, NodeKind } from '../sim/map';
import { reachable, type RunState } from '../sim/run';
import { buildBackground } from './background';
import { VIEW_H, VIEW_W } from './layout';
import { buildShipMiniature, drawIcon } from './sprites';

const LEFT = 92;
const RIGHT = 868;
const TOP = 118;
const BOTTOM = 420;

/** Bildschirmposition eines Knotens. */
export function nodePos(node: MapNode, columns: number): { x: number; y: number } {
  return {
    x: Math.round(LEFT + ((RIGHT - LEFT) * node.col) / (columns - 1)),
    y: Math.round(TOP + (BOTTOM - TOP) * node.y),
  };
}

/** Knoten unter dem Mauszeiger. */
export function nodeAt(run: RunState, x: number, y: number): MapNode | null {
  for (const node of run.map.nodes) {
    const p = nodePos(node, run.map.columns);
    if (Math.abs(p.x - x) <= 16 && Math.abs(p.y - y) <= 16) return node;
  }
  return null;
}

const ICONS: Record<NodeKind, { color: string; icon: string[] }> = {
  start: {
    color: '#c5cde0',
    icon: ['...###...', '..#...#..', '.#.....#.', '#...#...#', '#..###..#', '#...#...#', '.#.....#.', '..#...#..', '...###...'],
  },
  fight: {
    color: '#ff5d4d',
    icon: ['....#....', '....#....', '..#####..', '.#..#..#.', '###.#.###', '.#..#..#.', '..#####..', '....#....', '....#....'],
  },
  event: {
    color: '#ffd75e',
    icon: ['..#####..', '.##...##.', '.......##', '......##.', '....##...', '....##...', '.........', '....##...', '....##...'],
  },
  shop: {
    color: '#6ee07a',
    icon: ['#########', '#.......#', '#.#####.#', '#.#...#.#', '#.#####.#', '#.......#', '#########', '.#.....#.', '.#.....#.'],
  },
  boss: {
    color: '#ff3a6a',
    icon: ['.#######.', '#########', '##..#..##', '##..#..##', '#########', '.###.###.', '..#####..', '..#.#.#..', '.........'],
  },
};

export const NODE_NAMES: Record<NodeKind, string> = {
  start: 'Startpunkt',
  fight: 'Feindkontakt',
  event: 'Unbekanntes Signal',
  shop: 'Händler',
  boss: 'Endgegner',
};

export class StarmapRenderer {
  private ctx: CanvasRenderingContext2D;
  private background = buildBackground(11);
  private time = 0;
  scale = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  draw(run: RunState, hover: number | null, dtReal: number): void {
    const ctx = this.ctx;
    this.time += dtReal;
    const t = this.time;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.drawImage(this.background, 0, 0);
    ctx.fillStyle = 'rgba(4, 6, 16, 0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Raster der Navigationskarte
    ctx.fillStyle = 'rgba(80, 120, 200, 0.12)';
    for (let x = 40; x < VIEW_W; x += 40) ctx.fillRect(x, 70, 1, 380);
    for (let y = 70; y <= 450; y += 40) ctx.fillRect(40, y, VIEW_W - 80, 1);

    const nodes = run.map.nodes;
    const cols = run.map.columns;
    const next = new Set(reachable(run));
    const path = new Set<string>();
    for (let i = 1; i < run.visited.length; i++) path.add(`${run.visited[i - 1]}-${run.visited[i]}`);

    // Sprungwege
    for (const node of nodes) {
      const a = nodePos(node, cols);
      for (const id of node.links) {
        const b = nodePos(nodes[id], cols);
        const travelled = path.has(`${node.id}-${id}`);
        const open = node.id === run.node && next.has(id);
        const color = travelled ? '#5ee6ff' : open ? '#ffd75e' : '#34406a';
        this.line(a.x, a.y, b.x, b.y, color, travelled ? 2 : 1, travelled ? 0 : open ? 3 : 5, open ? t * 12 : 0);
      }
    }

    // Knoten
    for (const node of nodes) {
      const p = nodePos(node, cols);
      const visited = run.visited.includes(node.id);
      const isNext = next.has(node.id);
      const big = node.kind === 'boss' ? 2 : 1;
      const r = 12 * big;
      // Ring
      ctx.fillStyle = '#0a0e1c';
      this.disc(p.x, p.y, r);
      const ring = isNext ? (Math.sin(t * 5) > 0 ? '#ffd75e' : '#a88a2a') : visited ? '#3a4466' : '#56648e';
      this.circle(p.x, p.y, r, node.id === hover ? '#ffffff' : ring);
      if (isNext) this.circle(p.x, p.y, r + 3 + Math.round((t * 6) % 4), 'rgba(255, 215, 94, 0.35)');
      const { color, icon } = ICONS[node.kind];
      ctx.globalAlpha = visited && node.id !== run.node ? 0.45 : 1;
      if (big > 1) {
        ctx.save();
        ctx.translate(p.x - 9, p.y - 9);
        ctx.scale(2, 2);
        drawIcon(ctx, icon, 0, 0, color);
        ctx.restore();
      } else {
        drawIcon(ctx, icon, p.x - 4, p.y - 4, color);
      }
      ctx.globalAlpha = 1;
    }

    // Eigenes Schiff am Standort, leicht schwebend
    const here = nodePos(nodes[run.node], cols);
    const ship = buildShipMiniature(SHIPS.eisvogel, 4);
    const bob = Math.round(Math.sin(t * 2) * 1.5);
    ctx.drawImage(ship.canvas, Math.round(here.x - ship.canvas.width / 2), Math.round(here.y - 34 - ship.canvas.height / 2 + bob));
  }

  /** Gestrichelte Pixellinie; dash = 0 zeichnet durchgehend. */
  private line(x0: number, y0: number, x1: number, y1: number, color: string, w: number, dash: number, offset: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
    for (let i = 14; i <= steps - 14; i++) {
      if (dash && Math.floor((i - offset) / dash) % 2 === 1) continue;
      const x = Math.round(x0 + ((x1 - x0) * i) / steps);
      const y = Math.round(y0 + ((y1 - y0) * i) / steps);
      ctx.fillRect(x, y, w, w);
    }
  }

  private circle(cx: number, cy: number, r: number, color: string): void {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    const n = Math.ceil(r * 6.3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
    }
  }

  private disc(cx: number, cy: number, r: number): void {
    const ctx = this.ctx;
    for (let y = -r; y <= r; y++) {
      const w = Math.floor(Math.sqrt(r * r - y * y));
      ctx.fillRect(cx - w, cy + y, w * 2 + 1, 1);
    }
  }
}
