// Die Homebase: eine große Ringstation, als kleine 3D-Szene mit Licht und Schatten gezeichnet
// (siehe station3d.ts). Jedes ausgebaute Modul ist als Körper an der Station zu sehen, noch nicht
// gebaute Module erscheinen als Bauplan-Hologramm. Das eigene Schiff liegt klein am Dock.
import type { ModuleId } from '../data/modules';
import { SHIPS } from '../data/ships';
import type { Profile } from '../meta/profile';
import { buildBackground } from './background';
import { VIEW_H, VIEW_W } from './layout';
import { buildShieldSprite, buildShipMiniature, drawGlow } from './sprites';
import {
  box,
  cylinder,
  type Emit,
  lathe,
  type Levels,
  Mod,
  project,
  type Rendered,
  renderHologram,
  renderScene,
  sphere,
  torus,
  type V3,
} from './station3d';

// Bildgröße der Station und Lage ihres Mittelpunkts im Bild
const W = 700;
const H = 500;
const CX = 425;
const CY = 262;
/** Bildschirmposition des Stationsmittelpunkts. */
const SC = { x: 410, y: 246 };

const RING_R = 210;
const RING_TUBE = 13;
/** Wo das Schiff liegt (Mitte, in Weltkoordinaten x und y) und wie groß eine Kachel gezeichnet wird. */
const SHIP_POS = { x: -312, y: 0 };
const SHIP_TILE = 9;

const ALL: ModuleId[] = ['werft', 'reaktor', 'waffen', 'schild', 'antrieb', 'dock'];

/** Muster für den Ring: Plattenfugen, Fensterreihen außen, Gewächshäuser oben. */
function ringDecor(theta: number, phi: number): Mod {
  const arc = theta * RING_R;
  // Gewächshäuser: oben auf dem Ring, in sechs Abschnitten
  const sector = Math.floor((theta / (Math.PI * 2)) * 12);
  if (sector % 2 === 0 && Math.sin(phi) > 0.55 && (arc % 60) > 8 && (arc % 60) < 52) return Mod.Greenhouse;
  if (arc % 30 < 0.8) return Mod.Seam;
  // Fensterreihe an der Außenseite
  if (Math.abs(phi) < 0.22 || Math.abs(phi - Math.PI * 2) < 0.22) {
    const k = arc % 10;
    const lit = Math.floor(arc / 10) % 7 !== 3;
    if (k > 3 && k < 5.5 && lit) return sector % 3 === 1 ? Mod.WindowCold : Mod.WindowWarm;
  }
  if (Math.abs(Math.sin(phi)) < 0.08) return Mod.Seam;
  return Mod.None;
}

/** Fensterbänder an der Säule. */
function spireDecor(y: number, angle: number, r: number): Mod {
  const band = ((y % 22) + 22) % 22;
  if (band < 0.7) return Mod.Seam;
  const floor = Math.floor(y / 22);
  if (floor % 2 === 0 && band > 8 && band < 10.5 && ((angle * r) % 11) < 2.2 && Math.abs(y) > 20) {
    return (Math.floor((angle * r) / 11) + floor) % 5 === 0 ? Mod.None : Mod.WindowWarm;
  }
  return Mod.None;
}

/** Grundgerüst, das immer steht: Ring, Speichen, Nabe, Säule, Sonnensegel, Andockleitung. */
function baseGeometry(emit: Emit): void {
  torus(emit, [0, 0, 0], RING_R, RING_TUBE, 'hull', ringDecor);
  // Speichen
  for (const a of [0.25, 0.75, 1.25, 1.75].map((k) => k * Math.PI)) {
    cylinder(emit, [Math.cos(a) * 68, 0, Math.sin(a) * 68], [Math.cos(a) * (RING_R - 10), 0, Math.sin(a) * (RING_R - 10)], 3.5, 'metal');
  }
  // Säule mit Nabe (Drehkörper, Profil von oben nach unten)
  lathe(
    emit,
    [
      [152, 0],
      [152, 16],
      [146, 22],
      [124, 28],
      [124, 33],
      [114, 33],
      [114, 28],
      [62, 28],
      [62, 33],
      [54, 33],
      [54, 28],
      [14, 28],
    ],
    'hull',
    spireDecor,
  );
  lathe(
    emit,
    [
      [14, 28],
      [14, 64],
      [11, 74],
      [5, 78],
      [-5, 78],
      [-11, 74],
      [-14, 64],
      [-14, 28],
    ],
    'hull2',
    (y, angle, r) => (Math.abs(y) < 3.5 && ((angle * r) % 6) < 2.4 ? Mod.WindowCold : r > 66 && ((angle * r) % 24) < 0.7 ? Mod.Seam : Mod.None),
  );
  lathe(emit, [[14, 28], [14, 0]], 'hull2');
  lathe(
    emit,
    [
      [-14, 28],
      [-54, 28],
      [-54, 33],
      [-62, 33],
      [-62, 28],
      [-112, 28],
      [-128, 22],
      [-148, 18],
      [-150, 0],
    ],
    'hull',
    spireDecor,
  );
  // Glaskuppel oben auf der Nabe
  lathe(emit, [[24, 0], [22, 14], [16, 24], [14, 30]], 'glass');
  // Antennenmast
  cylinder(emit, [0, 150, 0], [0, 252, 0], 2, 'metal');
  cylinder(emit, [-10, 232, 0], [10, 232, 0], 1.2, 'metal');
  // Sonnensegel an einem Träger
  for (const dir of [-1, 1]) {
    cylinder(emit, [dir * 28, 132, 0], [dir * 168, 132, 0], 2.2, 'metal');
    for (let i = 0; i < 3; i++) {
      const x0 = dir > 0 ? 44 + i * 42 : -44 - i * 42 - 36;
      box(emit, [x0, 108, -1.5], [x0 + 36, 156, 1.5], 'solar', (u, v, face) =>
        face >= 4 && (u % 9 < 0.6 || v % 8 < 0.6) ? Mod.Seam : Mod.None,
      );
    }
  }
  // Einfache Andockleitung zum Schiff
  cylinder(emit, [-RING_R - 8, 0, 0], [SHIP_POS.x + 78, 0, 0], 2.6, 'metal');
}

/** Ein Modul bis zur angegebenen Stufe. */
function moduleGeometry(emit: Emit, id: ModuleId, level: number): void {
  if (level <= 0) return;
  switch (id) {
    case 'reaktor':
      for (const dir of [-1, 1]) cylinder(emit, [dir * 16, 152, 0], [dir * 10, 166, 0], 2.5, 'metal');
      sphere(emit, [0, 180, 0], 21, 'core', Mod.Glow);
      if (level >= 2) {
        torus(emit, [0, 180, 0], 34, 3.5, 'hull2', (t) => ((t * 34) % 12 < 1 ? Mod.Seam : Mod.None));
        for (const a of [0, 0.5, 1, 1.5].map((k) => k * Math.PI)) {
          cylinder(emit, [Math.cos(a) * 20, 180, Math.sin(a) * 20], [Math.cos(a) * 31, 180, Math.sin(a) * 31], 1.6, 'metal');
        }
      }
      return;
    case 'schild': {
      const arm = (dx: number, dz: number) => {
        cylinder(emit, [dx * 26, 140, dz * 26], [dx * 84, 158, dz * 84], 2.6, 'metal');
        cylinder(emit, [dx * 84, 150, dz * 84], [dx * 84, 160, dz * 84], 6, 'hull2');
        sphere(emit, [dx * 84, 167, dz * 84], 8, 'glass', Mod.GlassGlow);
      };
      arm(-1, 0);
      arm(1, 0);
      if (level >= 2) {
        arm(0, 1);
        arm(0, -1);
      }
      return;
    }
    case 'waffen': {
      const turret = (theta: number) => {
        const x = Math.cos(theta) * RING_R;
        const z = Math.sin(theta) * RING_R;
        const y = RING_TUBE;
        box(emit, [x - 7, y - 2, z - 6], [x + 7, y + 5, z + 6], 'hull2');
        const out: V3 = [Math.cos(theta), 0.35, Math.sin(theta)];
        for (const off of [-2.5, 2.5]) {
          const px = -Math.sin(theta) * off;
          const pz = Math.cos(theta) * off;
          cylinder(emit, [x + px, y + 3, z + pz], [x + px + out[0] * 20, y + 3 + out[1] * 20, z + pz + out[2] * 20], 1.4, 'metal');
        }
      };
      turret(Math.PI * 0.3);
      turret(Math.PI * 0.7);
      if (level >= 2) {
        turret(Math.PI * 1.2);
        turret(Math.PI * 1.8);
      }
      if (level >= 3) {
        for (const dir of [-1, 1]) {
          box(emit, [dir > 0 ? 28 : -44, -96, -8], [dir > 0 ? 44 : -28, -66, 8], 'accent', (_u, v) => (v % 6 < 0.8 ? Mod.Seam : Mod.None));
        }
      }
      return;
    }
    case 'antrieb': {
      const bell = (cx: number, cz: number, top: number, scale: number) =>
        lathe(
          emit,
          [
            [top, 5 * scale],
            [top - 6, 6 * scale],
            [top - 20, 12 * scale],
            [top - 22, 12 * scale],
            [top - 22, 9 * scale],
          ],
          'metal',
          undefined,
          cx,
          cz,
        );
      bell(0, 10, -148, 1);
      bell(-14, -6, -148, 1);
      bell(14, -6, -148, 1);
      if (level >= 2) {
        for (const dir of [-1, 1]) {
          cylinder(emit, [dir * 30, -110, 0], [dir * 44, -110, 0], 3, 'metal');
          cylinder(emit, [dir * 50, -90, 0], [dir * 50, -150, 0], 10, 'hull2');
          bell(dir * 50, 0, -150, 0.9);
        }
      }
      return;
    }
    case 'dock': {
      box(emit, [-RING_R - 26, -10, -10], [-RING_R - 6, 10, 10], 'hull2', (u) => (u % 6 < 0.8 ? Mod.Seam : Mod.None));
      box(emit, [-RING_R - 32, -16, -12], [-RING_R - 26, 16, 12], 'accent');
      if (level >= 2) {
        cylinder(emit, [-RING_R - 6, 10, 0], [-258, 64, 0], 2.6, 'metal');
        cylinder(emit, [-258, 64, 0], [-330, 64, 0], 2.6, 'metal');
        box(emit, [-336, 54, -4], [-326, 66, 4], 'accent');
      }
      return;
    }
    case 'werft': {
      const sx = SHIP_POS.x;
      const beam = (y: number) => {
        box(emit, [sx - 88, y - 4, -5], [sx + 90, y + 4, 5], 'accent', (u) => (u % 10 < 1 ? Mod.Seam : Mod.None));
        for (const x of [sx - 70, sx - 10, sx + 50]) cylinder(emit, [x, y, 0], [x, y - Math.sign(y) * 14, 0], 1.8, 'metal');
      };
      beam(62);
      if (level >= 2) beam(-62);
      if (level >= 3) box(emit, [sx - 100, -66, -6], [sx - 90, 66, 6], 'hull2', (_u, v) => (v % 12 < 1 ? Mod.Seam : Mod.None));
      return;
    }
  }
}

interface Light {
  pos: V3;
  color: string;
}

function lightsFor(m: Levels): Light[] {
  const lights: Light[] = [
    { pos: [0, 252, 0], color: '#ff4040' },
    { pos: [-168, 132, 0], color: '#5ea0ff' },
    { pos: [168, 132, 0], color: '#5ea0ff' },
  ];
  if (m.schild >= 1) lights.push({ pos: [-84, 176, 0], color: '#8ff0ff' }, { pos: [84, 176, 0], color: '#8ff0ff' });
  if (m.dock >= 1) lights.push({ pos: [-RING_R - 32, 16, 0], color: '#ffe45e' }, { pos: [-RING_R - 32, -16, 0], color: '#ffe45e' });
  if (m.werft >= 1) lights.push({ pos: [SHIP_POS.x - 88, 66, 0], color: '#ffb040' });
  if (m.werft >= 2) lights.push({ pos: [SHIP_POS.x - 88, -66, 0], color: '#ffb040' });
  return lights;
}

export class StationRenderer {
  private ctx: CanvasRenderingContext2D;
  private background = buildBackground(3);
  private sprite: HTMLCanvasElement | null = null;
  private hologram: HTMLCanvasElement | null = null;
  private scene: Rendered | null = null;
  private lights: Light[] = [];
  private builtFor = '';
  private time = 0;
  private sparks: { x: number; y: number; vx: number; vy: number; age: number }[] = [];
  private shieldCache: HTMLCanvasElement | null = null;
  /** Wie viele Bildschirmpixel ein Spielpixel breit ist. */
  scale = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  private rebuild(m: Levels): void {
    const geometry = (emit: Emit) => {
      baseGeometry(emit);
      for (const id of ALL) moduleGeometry(emit, id, m[id]);
    };
    const scene = renderScene(W, H, CX, CY, geometry);
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    ctx.putImageData(scene.image, 0, 0);
    drawGlow(ctx, scene.glow, W, H, '#ffd890', 0.45);
    this.sprite = canvas;
    this.scene = scene;

    // Hologramme der noch nicht gebauten Module
    const missing = ALL.filter((id) => m[id] === 0);
    if (missing.length) {
      const holo = document.createElement('canvas');
      holo.width = W;
      holo.height = H;
      holo.getContext('2d')!.putImageData(
        renderHologram(W, H, CX, CY, (emit) => missing.forEach((id) => moduleGeometry(emit, id, 1))),
        0,
        0,
      );
      this.hologram = holo;
    } else {
      this.hologram = null;
    }
    this.lights = lightsFor(m);
  }

  /** Bildschirmposition eines Weltpunkts. */
  private screen(p: V3, bob: number): { x: number; y: number; depth: number } {
    const s = project(p[0], p[1], p[2]);
    return { x: SC.x + s.sx, y: SC.y + s.sy + bob, depth: s.depth };
  }

  /** Ist ein Weltpunkt nicht von der Station verdeckt? */
  private visible(p: V3): boolean {
    const scene = this.scene;
    if (!scene) return true;
    const s = project(p[0], p[1], p[2]);
    const x = Math.round(s.sx + CX);
    const y = Math.round(s.sy + CY);
    if (x < 0 || y < 0 || x >= W || y >= H) return true;
    return s.depth >= scene.depth[y * W + x] - 3;
  }

  draw(profile: Profile, dtReal: number): void {
    const ctx = this.ctx;
    const m = profile.modules;
    this.time += dtReal;
    const time = this.time;
    const key = JSON.stringify(m);
    if (key !== this.builtFor || !this.sprite) {
      this.rebuild(m);
      this.builtFor = key;
    }
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.background, 0, 0);
    // Rechte Seite abdunkeln: dort liegt die Modulliste
    ctx.fillStyle = 'rgba(4, 6, 14, 0.55)';
    ctx.fillRect(636, 0, VIEW_W - 636, VIEW_H);

    const bob = Math.round(Math.sin(time * 0.6) * 2);
    const ox = SC.x;
    const oy = SC.y + bob;
    const dot = (x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
    };

    this.drawShuttles(bob, false);
    ctx.drawImage(this.sprite!, ox - CX, oy - CY);

    // Lauflichter im drehenden Ring: wandern an der Außenseite entlang
    for (let i = 0; i < 90; i++) {
      const t = (i / 90) * Math.PI * 2 + time * 0.08;
      const p: V3 = [Math.cos(t) * (RING_R + RING_TUBE + 0.5), 0, Math.sin(t) * (RING_R + RING_TUBE + 0.5)];
      if (!this.visible(p)) continue;
      if (i % 6 !== 0) continue;
      const s = this.screen(p, bob);
      dot(s.x - 1, s.y - 1, 3, 2, i % 18 === 0 ? '#ff5050' : '#fff4d0');
    }

    // Reaktorglühen
    if (m.reaktor > 0) {
      const c = this.screen([0, 180, 0], bob);
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.35 + 0.15 * Math.sin(time * 2.4);
      const radius = 40 + m.reaktor * 10;
      const gradient = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, radius);
      gradient.addColorStop(0, `rgba(255, 170, 70, ${pulse})`);
      gradient.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(c.x - radius, c.y - radius, radius * 2, radius * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // Triebwerksflammen nach unten
    if (m.antrieb > 0) {
      const nozzles: [number, number, number][] = [
        [0, 10, 12],
        [-14, -6, 12],
        [14, -6, 12],
      ];
      if (m.antrieb >= 2) nozzles.push([-50, 0, 11], [50, 0, 11]);
      for (const [x, z, w] of nozzles) {
        const top = m.antrieb >= 2 && Math.abs(x) > 40 ? -172 : -170;
        const s = this.screen([x, top, z], bob);
        const len = 10 + Math.round(Math.sin(time * 30 + x) * 2 + 3);
        ctx.globalAlpha = 0.35;
        dot(s.x - w - 1, s.y, w * 2 + 2, len + 6, '#2a7de0');
        ctx.globalAlpha = 1;
        dot(s.x - w + 2, s.y, w * 2 - 4, len, '#7fd4ff');
        dot(s.x - w / 2, s.y, w, Math.round(len * 0.55), '#ffffff');
      }
    }

    // Schildlabor Stufe 2: Schutzfeld um die Station
    if (m.schild >= 2) {
      if (!this.shieldCache) this.shieldCache = buildShieldSprite(258, 230, 1);
      const shield = this.shieldCache;
      ctx.globalAlpha = 0.3 + 0.06 * Math.sin(time * 1.6);
      ctx.drawImage(shield, Math.round(ox - shield.width / 2), Math.round(oy - 24 - shield.height / 2));
      ctx.globalAlpha = 1;
    }

    // Angedocktes Schiff: Mitte des Raumrasters (11 × 6 Kacheln) liegt auf SHIP_POS
    const ship = buildShipMiniature(SHIPS.eisvogel, SHIP_TILE);
    const gridX = ox + SHIP_POS.x - (11 * SHIP_TILE) / 2;
    const gridY = oy - SHIP_POS.y - 3 * SHIP_TILE;
    ctx.drawImage(ship.canvas, Math.round(gridX - ship.ox), Math.round(gridY - ship.oy));

    // Leitlichter an der Andockleitung laufen zum Schiff
    for (let i = 0; i < 4; i++) {
      const k = (time * 1.4 + i / 4) % 1;
      const x = -RING_R - 8 + (SHIP_POS.x + 78 + RING_R + 8) * k;
      const s = this.screen([x, 0, 4], bob);
      dot(s.x, s.y - 1, 2, 2, '#5ee06e');
    }

    // Reparaturdrohnen schwirren um das Schiff
    for (let i = 0; i < m.dock * 2; i++) {
      const t = time * (0.5 + i * 0.13) + i * 1.7;
      const x = ox + SHIP_POS.x + Math.cos(t) * (40 + i * 6);
      const y = oy + Math.sin(t * 1.3) * (30 + i * 3);
      dot(x - 1, y - 1, 3, 2, '#c5cde0');
      if (Math.sin(time * 6 + i) > 0.6) dot(x, y + 1, 1, 1, '#5ee06e');
      if (Math.random() < dtReal * 1.5) this.spark(x, y);
    }
    if (m.werft >= 3 && Math.random() < dtReal * 6) {
      this.spark(ox + SHIP_POS.x + (Math.random() - 0.5) * 100, oy + (Math.random() - 0.5) * 50);
    }
    this.drawSparks(dtReal);
    this.drawShuttles(bob, true);

    // Bauplan-Hologramme flackern leicht
    if (this.hologram) {
      ctx.globalAlpha = 0.45 + 0.15 * Math.sin(time * 3) + (Math.random() < 0.03 ? -0.25 : 0);
      ctx.drawImage(this.hologram, ox - CX, oy - CY);
      ctx.globalAlpha = 1;
    }

    // Blinklichter
    this.lights.forEach((light, i) => {
      if ((time * 0.9 + i * 0.37) % 1.8 > 0.4) return;
      if (!this.visible(light.pos)) return;
      const s = this.screen(light.pos, bob);
      ctx.fillStyle = light.color;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(Math.round(s.x) - 3, Math.round(s.y) - 1, 7, 3);
      ctx.fillRect(Math.round(s.x) - 1, Math.round(s.y) - 3, 3, 7);
      ctx.globalAlpha = 1;
      ctx.fillRect(Math.round(s.x) - 1, Math.round(s.y) - 1, 3, 3);
    });
  }

  /** Kleine Fähren auf einer schrägen Bahn um die Station; hinter oder vor der Station. */
  private drawShuttles(bob: number, front: boolean): void {
    const ctx = this.ctx;
    for (let i = 0; i < 2; i++) {
      const t = (this.time * (0.06 + i * 0.025) + i * 0.55) * Math.PI * 2;
      const p: V3 = [Math.cos(t) * (290 + i * 25), -40 + i * 90, Math.sin(t) * (290 + i * 25)];
      const s = this.screen(p, bob);
      if ((s.depth > 0) !== front) continue;
      const x = Math.round(s.x);
      const y = Math.round(s.y);
      const dir = -Math.sin(t) > 0 ? 1 : -1;
      ctx.fillStyle = '#0b0e18';
      ctx.fillRect(x - 4, y - 2, 9, 5);
      ctx.fillStyle = front ? '#c5cde0' : '#7a849e';
      ctx.fillRect(x - 3, y - 1, 7, 3);
      ctx.fillStyle = '#5ee6ff';
      ctx.fillRect(dir > 0 ? x + 2 : x - 3, y - 1, 2, 1);
      ctx.fillStyle = '#ffae3d';
      ctx.fillRect(dir > 0 ? x - 5 : x + 4, y, 2, 1);
    }
  }

  private spark(x: number, y: number): void {
    for (let i = 0; i < 4; i++) {
      this.sparks.push({ x, y, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.7) * 50, age: 0 });
    }
  }

  private drawSparks(dtReal: number): void {
    const ctx = this.ctx;
    this.sparks = this.sparks.filter((p) => (p.age += dtReal) < 0.4);
    for (const p of this.sparks) {
      p.x += p.vx * dtReal;
      p.y += p.vy * dtReal;
      p.vy += 80 * dtReal;
      ctx.fillStyle = p.age < 0.15 ? '#ffffff' : '#ffd75e';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
  }
}
