// Kleine 3D-Szene für die Raumstation. Körper (Torus, Drehkörper, Kugel, Zylinder, Kasten)
// werden als dichte Punktwolke auf ein Pixelraster gelegt, mit Tiefenpuffer, Schattenwurf
// und Licht von einer Seite. Am Ende wird jede Helligkeit auf die Farbstufen des Materials
// gerundet (mit Rastermuster), damit das Ergebnis wie Pixel-Art aussieht.
import type { ModuleId } from '../data/modules';
import { bayer, rgb } from './background';

export type V3 = [number, number, number];
type Color = [number, number, number];

/** Blickwinkel: wie steil von oben auf die Station geschaut wird. */
export const VIEW_SIN = 0.27;
export const VIEW_COS = Math.sqrt(1 - VIEW_SIN * VIEW_SIN);
const VIEW: V3 = [0, VIEW_SIN, VIEW_COS];
const LIGHT = norm([-0.55, 0.62, 0.56]);
/** Abstand der Punkte beim Abtasten der Flächen, in Pixeln. */
const STEP = 0.5;

function norm(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function dot(a: V3, b: V3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** Bildschirmposition (relativ zum Stationsmittelpunkt) und Tiefe eines Weltpunkts. */
export function project(x: number, y: number, z: number): { sx: number; sy: number; depth: number } {
  return { sx: x, sy: -y * VIEW_COS + z * VIEW_SIN, depth: y * VIEW_SIN + z * VIEW_COS };
}

// --- Materialien
export const MATS = {
  hull: { ramp: ['#101319', '#2c323e', '#454d5e', '#666f84', '#939cb0', '#d2d8e2'], spec: 0.35 },
  hull2: { ramp: ['#0b111c', '#1d2a40', '#2c4060', '#415e88', '#6a8bb4', '#adc8e6'], spec: 0.3 },
  accent: { ramp: ['#2a1006', '#7a3410', '#b8561a', '#e8822c', '#ffb466', '#ffe4bc'], spec: 0.4 },
  metal: { ramp: ['#0c0f16', '#262c3a', '#3c4458', '#5c6680', '#8a94ae', '#c8d0e2'], spec: 0.6 },
  glass: { ramp: ['#04121e', '#0a3050', '#14608a', '#2aa0c8', '#7ee0f4', '#e4fcff'], spec: 1.2 },
  solar: { ramp: ['#03060e', '#0a1430', '#122660', '#1c3e94', '#3a68c8', '#a0c4ff'], spec: 1.0 },
  core: { ramp: ['#3a0e04', '#8a2a08', '#d0560e', '#ff8a1e', '#ffc760', '#fff4d0'], spec: 0 },
  foil: { ramp: ['#2a1a04', '#6a4a10', '#a8781e', '#d4a832', '#f0d470', '#fff4c0'], spec: 0.9 },
  green: { ramp: ['#04140a', '#0a3418', '#14602a', '#2a9a44', '#6ad87a', '#d0ffd8'], spec: 1.0 },
} as const;
export type MatId = keyof typeof MATS;
const MAT_IDS = Object.keys(MATS) as MatId[];
const RAMPS: Color[][] = MAT_IDS.map((id) => MATS[id].ramp.map(rgb));

/** Besonderheiten eines Punkts. */
export enum Mod {
  None = 0,
  /** Plattenfuge: dunkler. */
  Seam = 1,
  /** Fenster, warmes Licht. */
  WindowWarm = 2,
  /** Fenster oder Lampe, kaltes Licht. */
  WindowCold = 3,
  /** Selbstleuchtend in der Materialfarbe (Reaktorkern). */
  Glow = 4,
  /** Gewächshaus: grünes Licht von innen. */
  Greenhouse = 5,
  /** Glas, das leicht nachleuchtet (Schildemitter). */
  GlassGlow = 6,
}

/** Legt einen Punkt mit Normale, Material und Besonderheit ab. */
export type Emit = (x: number, y: number, z: number, nx: number, ny: number, nz: number, mat: number, mod: Mod) => void;

export const matIndex = (id: MatId) => MAT_IDS.indexOf(id);

// --- Grundkörper

/** Drehkörper um die senkrechte Achse durch (cx, cz). Profil von oben nach unten: [y, Radius]. */
export function lathe(
  emit: Emit,
  profile: [number, number][],
  mat: MatId,
  decorate?: (y: number, angle: number, r: number) => Mod,
  cx = 0,
  cz = 0,
): void {
  const m = matIndex(mat);
  for (let i = 0; i + 1 < profile.length; i++) {
    const [y0, r0] = profile[i];
    const [y1, r1] = profile[i + 1];
    const dy = y1 - y0;
    const dr = r1 - r0;
    const len = Math.hypot(dy, dr);
    if (len === 0) continue;
    // Außennormale in der Profilebene: radial = -dy, senkrecht = dr (Profil läuft nach unten)
    const nr = -dy / len;
    const ny = dr / len;
    const steps = Math.max(1, Math.ceil(len / STEP));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const y = y0 + dy * t;
      const r = r0 + dr * t;
      const around = Math.max(6, Math.ceil((Math.PI * 2 * r) / STEP));
      for (let k = 0; k < around; k++) {
        const a = (k / around) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const flat = Math.abs(dy) < 1e-6;
        const nX = flat ? 0 : ca * nr;
        const nY = flat ? (dr > 0 ? 1 : -1) : ny;
        const nZ = flat ? 0 : sa * nr;
        emit(cx + ca * r, y, cz + sa * r, nX, nY, nZ, m, decorate ? decorate(y, a, r) : Mod.None);
      }
    }
  }
}

/** Torus in der Waagerechten: großer Radius R, Röhrenradius r. */
export function torus(
  emit: Emit,
  c: V3,
  R: number,
  r: number,
  mat: MatId,
  decorate?: (theta: number, phi: number) => Mod,
): void {
  const m = matIndex(mat);
  const n1 = Math.ceil((Math.PI * 2 * (R + r)) / STEP);
  const n2 = Math.ceil((Math.PI * 2 * r) / STEP);
  for (let i = 0; i < n1; i++) {
    const th = (i / n1) * Math.PI * 2;
    const ct = Math.cos(th);
    const st = Math.sin(th);
    for (let j = 0; j < n2; j++) {
      const ph = (j / n2) * Math.PI * 2;
      const cp = Math.cos(ph);
      const sp = Math.sin(ph);
      const rr = R + r * cp;
      emit(c[0] + rr * ct, c[1] + r * sp, c[2] + rr * st, cp * ct, sp, cp * st, m, decorate ? decorate(th, ph) : Mod.None);
    }
  }
}

export function sphere(emit: Emit, c: V3, r: number, mat: MatId, mod: Mod = Mod.None): void {
  const m = matIndex(mat);
  const nLat = Math.ceil((Math.PI * r) / STEP);
  for (let i = 0; i <= nLat; i++) {
    const lat = -Math.PI / 2 + (i / nLat) * Math.PI;
    const cl = Math.cos(lat);
    const nLon = Math.max(6, Math.ceil((Math.PI * 2 * r * cl) / STEP));
    for (let j = 0; j < nLon; j++) {
      const lon = (j / nLon) * Math.PI * 2;
      const nx = cl * Math.cos(lon);
      const ny = Math.sin(lat);
      const nz = cl * Math.sin(lon);
      emit(c[0] + nx * r, c[1] + ny * r, c[2] + nz * r, nx, ny, nz, m, mod);
    }
  }
}

/** Zylinder zwischen zwei Punkten, mit Deckeln. */
export function cylinder(emit: Emit, p0: V3, p1: V3, r: number, mat: MatId, mod: Mod = Mod.None): void {
  const m = matIndex(mat);
  const d: V3 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const len = Math.hypot(d[0], d[1], d[2]);
  if (len === 0) return;
  const a = norm(d);
  const helper: V3 = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const e1 = norm(cross(a, helper));
  const e2 = cross(a, e1);
  const steps = Math.ceil(len / STEP);
  const around = Math.max(6, Math.ceil((Math.PI * 2 * r) / STEP));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const b: V3 = [p0[0] + d[0] * t, p0[1] + d[1] * t, p0[2] + d[2] * t];
    for (let k = 0; k < around; k++) {
      const ang = (k / around) * Math.PI * 2;
      const n: V3 = [
        e1[0] * Math.cos(ang) + e2[0] * Math.sin(ang),
        e1[1] * Math.cos(ang) + e2[1] * Math.sin(ang),
        e1[2] * Math.cos(ang) + e2[2] * Math.sin(ang),
      ];
      emit(b[0] + n[0] * r, b[1] + n[1] * r, b[2] + n[2] * r, n[0], n[1], n[2], m, mod);
    }
  }
  // Deckel
  for (const [p, sign] of [
    [p0, -1],
    [p1, 1],
  ] as const) {
    for (let rr = 0; rr <= r; rr += STEP) {
      const n = Math.max(6, Math.ceil((Math.PI * 2 * rr) / STEP));
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * Math.PI * 2;
        const x = p[0] + (e1[0] * Math.cos(ang) + e2[0] * Math.sin(ang)) * rr;
        const y = p[1] + (e1[1] * Math.cos(ang) + e2[1] * Math.sin(ang)) * rr;
        const z = p[2] + (e1[2] * Math.cos(ang) + e2[2] * Math.sin(ang)) * rr;
        emit(x, y, z, a[0] * sign, a[1] * sign, a[2] * sign, m, mod);
      }
    }
  }
}

/** Achsenparalleler Kasten von min bis max. decorate bekommt die Flächenkoordinaten (u, v). */
export function box(emit: Emit, min: V3, max: V3, mat: MatId, decorate?: (u: number, v: number, face: number) => Mod): void {
  const m = matIndex(mat);
  const faces: { n: V3; fixed: number; axis: number; u: number; v: number }[] = [
    { n: [1, 0, 0], axis: 0, fixed: max[0], u: 2, v: 1 },
    { n: [-1, 0, 0], axis: 0, fixed: min[0], u: 2, v: 1 },
    { n: [0, 1, 0], axis: 1, fixed: max[1], u: 0, v: 2 },
    { n: [0, -1, 0], axis: 1, fixed: min[1], u: 0, v: 2 },
    { n: [0, 0, 1], axis: 2, fixed: max[2], u: 0, v: 1 },
    { n: [0, 0, -1], axis: 2, fixed: min[2], u: 0, v: 1 },
  ];
  faces.forEach((f, fi) => {
    for (let a = min[f.u]; a <= max[f.u]; a += STEP) {
      for (let b = min[f.v]; b <= max[f.v]; b += STEP) {
        const p: V3 = [0, 0, 0];
        p[f.axis] = f.fixed;
        p[f.u] = a;
        p[f.v] = b;
        emit(p[0], p[1], p[2], f.n[0], f.n[1], f.n[2], m, decorate ? decorate(a - min[f.u], b - min[f.v], fi) : Mod.None);
      }
    }
  });
}

// --- Darstellung

export interface Rendered {
  image: ImageData;
  /** Tiefe je Pixel (für die Sichtbarkeit bewegter Lichter); -Infinity = leer. */
  depth: Float32Array;
  W: number;
  H: number;
  /** Bildposition des Stationsmittelpunkts. */
  CX: number;
  CY: number;
  /** Pixel, die leuchten (für den Lichtschein). */
  glow: Uint8Array;
}

const WARM = rgb('#ffe2a0');
const COLD = rgb('#9ff0ff');
const GREEN = rgb('#8af0a0');
const RIM = rgb('#ff9a5a');

/** Zeichnet die Szene. geometry wird zweimal aufgerufen: einmal für die Schatten, einmal fürs Bild. */
export function renderScene(W: number, H: number, CX: number, CY: number, geometry: (emit: Emit) => void): Rendered {
  // Durchgang 1: Schattenkarte aus Sicht des Lichts
  const up: V3 = [0, 1, 0];
  const lu = norm(cross(LIGHT, up));
  const lv = cross(lu, LIGHT);
  const SM = 1100;
  const shadow = new Float32Array(SM * SM).fill(-Infinity);
  const smIndex = (x: number, y: number, z: number) => {
    const u = Math.round(x * lu[0] + y * lu[1] + z * lu[2] + SM / 2);
    const v = Math.round(x * lv[0] + y * lv[1] + z * lv[2] + SM / 2);
    return u >= 0 && v >= 0 && u < SM && v < SM ? v * SM + u : -1;
  };
  geometry((x, y, z) => {
    const i = smIndex(x, y, z);
    if (i < 0) return;
    const d = x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2];
    if (d > shadow[i]) shadow[i] = d;
  });

  // Durchgang 2: sichtbare Oberfläche je Pixel
  const N = W * H;
  const depth = new Float32Array(N).fill(-Infinity);
  const nxb = new Float32Array(N);
  const nyb = new Float32Array(N);
  const nzb = new Float32Array(N);
  const matb = new Uint8Array(N);
  const modb = new Uint8Array(N);
  const litb = new Uint8Array(N);
  geometry((x, y, z, nx, ny, nz, mat, mod) => {
    // Rückseiten geschlossener Körper sind ohnehin verdeckt
    if (nx * VIEW[0] + ny * VIEW[1] + nz * VIEW[2] < -0.1) return;
    const sx = Math.round(x + CX);
    const sy = Math.round(-y * VIEW_COS + z * VIEW_SIN + CY);
    if (sx < 0 || sy < 0 || sx >= W || sy >= H) return;
    const i = sy * W + sx;
    const d = y * VIEW_SIN + z * VIEW_COS;
    if (d <= depth[i]) return;
    depth[i] = d;
    nxb[i] = nx;
    nyb[i] = ny;
    nzb[i] = nz;
    matb[i] = mat;
    modb[i] = mod;
    const si = smIndex(x, y, z);
    const ld = x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2];
    litb[i] = si < 0 || ld >= shadow[si] - 2.2 ? 1 : 0;
  });

  // Beleuchtung und Abstufung
  const image = new ImageData(W, H);
  const glow = new Uint8Array(N);
  const coreMat = matIndex('core');
  for (let i = 0; i < N; i++) {
    if (depth[i] === -Infinity) continue;
    const x = i % W;
    const y = (i / W) | 0;
    const n: V3 = [nxb[i], nyb[i], nzb[i]];
    const mod = modb[i];
    const ramp = RAMPS[matb[i]];
    let c: Color;
    if (mod === Mod.WindowWarm || mod === Mod.WindowCold) {
      c = mod === Mod.WindowWarm ? WARM : COLD;
      glow[i] = 1;
    } else if (mod === Mod.Glow || matb[i] === coreMat) {
      // Leuchtender Kern: in der Mitte am hellsten
      const t = 2.5 + Math.max(0, dot(n, VIEW)) * 3;
      const k = Math.min(5, Math.floor(t + (t % 1 > bayer(x, y) ? 1 : 0)));
      c = ramp[Math.max(2, k)];
      glow[i] = 1;
    } else {
      const diffuse = Math.max(0, dot(n, LIGHT)) * litb[i];
      const ndl = dot(n, LIGHT);
      const refl: V3 = [2 * ndl * n[0] - LIGHT[0], 2 * ndl * n[1] - LIGHT[1], 2 * ndl * n[2] - LIGHT[2]];
      const spec = Math.pow(Math.max(0, dot(refl, VIEW)), 18) * MATS[MAT_IDS[matb[i]]].spec * litb[i];
      let t = (0.1 + diffuse * 0.95 + spec * 0.8) * 5;
      if (mod === Mod.Seam) t -= 1.1;
      if (mod === Mod.Greenhouse) t = Math.max(t, 2.6);
      const k = Math.max(1, Math.min(5, Math.floor(t) + (t % 1 > bayer(x, y) ? 1 : 0)));
      c = mod === Mod.Greenhouse ? (k >= 3 ? GREEN : RAMPS[matIndex('green')][k]) : ramp[k];
      if (mod === Mod.Greenhouse || mod === Mod.GlassGlow) glow[i] = 1;
      // Randlicht vom Planeten rechts oben
      const rim = Math.pow(1 - Math.max(0, dot(n, VIEW)), 2) * Math.max(0, n[0] * 0.8 + n[1] * 0.4);
      if (rim > 0.18 && bayer(x, y) < rim * 1.4) {
        c = [(c[0] + RIM[0]) >> 1, (c[1] + RIM[1]) >> 1, (c[2] + RIM[2]) >> 1];
      }
    }
    image.data[i * 4] = c[0];
    image.data[i * 4 + 1] = c[1];
    image.data[i * 4 + 2] = c[2];
    image.data[i * 4 + 3] = 255;
  }
  // Dunkle Kontur um die Silhouette
  const out = new Uint8ClampedArray(image.data);
  for (let i = 0; i < N; i++) {
    if (depth[i] === -Infinity) continue;
    const x = i % W;
    const edge =
      (x > 0 && depth[i - 1] === -Infinity) ||
      (x < W - 1 && depth[i + 1] === -Infinity) ||
      (i >= W && depth[i - W] === -Infinity) ||
      (i < N - W && depth[i + W] === -Infinity);
    // Auch an Tiefensprüngen (vordere Teile vor hinteren) eine Linie ziehen
    const jump = i >= W && depth[i - W] !== -Infinity && depth[i - W] - depth[i] > 14;
    if (edge || jump) {
      out[i * 4] = 10;
      out[i * 4 + 1] = 12;
      out[i * 4 + 2] = 20;
    }
  }
  image.data.set(out);
  return { image, depth, W, H, CX, CY, glow };
}

/** Bauplan-Hologramm: nur die Form, in Cyan, Ränder heller, mit Rasterzeilen. */
export function renderHologram(W: number, H: number, CX: number, CY: number, geometry: (emit: Emit) => void): ImageData {
  const N = W * H;
  const depth = new Float32Array(N).fill(-Infinity);
  const facing = new Float32Array(N);
  geometry((x, y, z, nx, ny, nz) => {
    const f = nx * VIEW[0] + ny * VIEW[1] + nz * VIEW[2];
    if (f < -0.1) return;
    const sx = Math.round(x + CX);
    const sy = Math.round(-y * VIEW_COS + z * VIEW_SIN + CY);
    if (sx < 0 || sy < 0 || sx >= W || sy >= H) return;
    const i = sy * W + sx;
    const d = y * VIEW_SIN + z * VIEW_COS;
    if (d <= depth[i]) return;
    depth[i] = d;
    facing[i] = f;
  });
  const image = new ImageData(W, H);
  for (let i = 0; i < N; i++) {
    if (depth[i] === -Infinity) continue;
    const x = i % W;
    const y = (i / W) | 0;
    const edge =
      depth[i - 1] === -Infinity || depth[i + 1] === -Infinity || depth[i - W] === -Infinity || depth[i + W] === -Infinity;
    const fres = 1 - facing[i];
    const scan = y % 3 === 0;
    let a = edge ? 230 : scan ? 120 : bayer(x, y) < fres * 0.8 ? 90 : 0;
    if (!a) continue;
    if (edge) a = 230;
    image.data[i * 4] = 110;
    image.data[i * 4 + 1] = 220;
    image.data[i * 4 + 2] = 255;
    image.data[i * 4 + 3] = a;
  }
  return image;
}

export type Levels = Record<ModuleId, number>;
