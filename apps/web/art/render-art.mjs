/*
 * Renders our own art: statues and gear described as distance functions, lit like stone and metal.
 * Nothing here is traced or taken from the game. Run `node art/render-art.mjs [name...]` in apps/web
 * to write public/art again; the same input gives the same pictures.
 */
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { createRequire } from "node:module";
import os from "node:os";
import { fileURLToPath } from "node:url";
const { min, max, abs, sin, cos, sqrt, hypot, floor, atan2, PI } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const smin = (a, b, k) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return mix(b, a, h) - k * h * (1 - h);
};
const smax = (a, b, k) => -smin(-a, -b, k);
const hash = (x, y, z) => {
  let h =
    (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 0x5bd1e995)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (x, y, z) => {
  const X = floor(x),
    Y = floor(y),
    Z = floor(z);
  let u = x - X,
    v = y - Y,
    w = z - Z;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  w = w * w * (3 - 2 * w);
  return mix(
    mix(
      mix(hash(X, Y, Z), hash(X + 1, Y, Z), u),
      mix(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), u),
      v,
    ),
    mix(
      mix(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), u),
      mix(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), u),
      v,
    ),
    w,
  );
};
const fbm = (x, y, z, n = 4) => {
  let s = 0,
    a = 0.5;
  for (let i = 0; i < n; i++) {
    s += a * noise(x, y, z);
    x *= 2.03;
    y *= 2.03;
    z *= 2.03;
    a *= 0.5;
  }
  return s;
};
const ell = (x, y, z, a, b, c) => {
  const k = hypot(x / a, y / b, z / c),
    g = hypot(x / (a * a), y / (b * b), z / (c * c));
  return g < 1e-9 ? -min(a, b, c) : (k * (k - 1)) / g;
};
const cap = (x, y, z, ax, ay, az, bx, by, bz, r, R = r) => {
  const dx = bx - ax,
    dy = by - ay,
    dz = bz - az,
    px = x - ax,
    py = y - ay,
    pz = z - az;
  const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return hypot(px - dx * t, py - dy * t, pz - dz * t) - mix(r, R, t);
};
const box = (x, y, z, a, b, c, r) => {
  const X = abs(x) - a + r,
    Y = abs(y) - b + r,
    Z = abs(z) - c + r;
  return hypot(max(X, 0), max(Y, 0), max(Z, 0)) + min(max(X, Y, Z), 0) - r;
};

const { kind, W, H, view } = workerData ?? {};
const wings = kind === "angel";
let mat = 0;
function robe(x, y, z) {
  const t = clamp((0.6 - y) / 3.6, 0, 1),
    th = atan2(x, z * 1.35);
  const deep = 0.03 + 0.1 * step(0.05, 0.9, t);
  const f =
    sin(th * 8 + 1.1 * sin(y * 1.1 + 2) + 0.6 * x) * 0.6 +
    sin(th * 15 + y * 0.8 + 1.7) * 0.28 +
    sin(th * 4 - y * 0.5) * 0.35;
  const R = mix(0.42, 1.02, t ** 0.75) + deep * f;
  return max((hypot(x, z * 1.3) - R) * 0.62, y - 0.75);
}
function mantle(x, y, z) {
  const t = clamp((0.95 - y) / 1.25, 0, 1),
    th = atan2(x, z * 1.25);
  const f = sin(th * 6 + 0.8 + y) * 0.6 + sin(th * 11 + 2.1) * 0.35;
  // Folds that sag from shoulder to shoulder over the chest.
  const sag = sin((y + 0.55 * x * x) * 15) * 0.02 * step(0.05, 0.5, t) * step(-0.2, 0.3, z);
  const R = mix(0.24, 0.86, t ** 0.62) + 0.055 * t * f + sag;
  const hem = -0.28 + 0.1 * cos(th * 2) + 0.03 * f;
  return smax(smax((hypot(x, z * 1.22) - R) * 0.7, hem - y, 0.05), y - 0.86, 0.12);
}
function feathers(ax, y, z) {
  // Three rows of feathers on each side, fanned from the shoulder.
  let d = 9;
  const rows = [
    [13, 2.2, 0.27, -0.46],
    [11, 1.5, 0.25, -0.36],
    [9, 0.9, 0.22, -0.26],
  ];
  for (const [n, long, wide, back] of rows)
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1),
        an = mix(-0.75, 1.22, u),
        L = long * (0.62 + 0.5 * sin(PI * (0.25 + 0.6 * u)));
      const c = cos(an),
        s = sin(an),
        X = ax - 0.3 - 0.35 * u,
        Y = y - 0.55 - 0.55 * u;
      const px = X * c + Y * s,
        py = -X * s + Y * c,
        pz = z - back - 0.018 * i + 0.09 * px;
      if (px < -0.4 || px > L + 0.4 || abs(py) > 0.6) {
        d = min(d, max(-px, px - L, abs(py) - wide, 0.12));
        continue;
      }
      const q = ell(px - L * 0.5, py + 0.05 * px, pz, L * 0.52, wide * 0.62, 0.05);
      // The quill down the middle, and barbs slanting off it.
      const v = abs(py + 0.05 * px);
      d = min(d, q - 0.012 * (1 - step(0, 0.022, v)) + 0.0035 * sin(px * 26 - v * 70));
    }
  const bone = min(
    cap(ax, y, z, 0.25, 0.45, -0.3, 0.95, 1.35, -0.32, 0.13, 0.12),
    cap(ax, y, z, 0.95, 1.35, -0.32, 1.7, 1.62, -0.36, 0.12, 0.05),
  );
  return smin(d, bone, 0.08);
}
function statue(x, y, z, fine) {
  const ax = abs(x);
  let d = smin(robe(x, y, z), 9, 0.01);
  d = min(d, mantle(x, y, z));
  // Hood, hollow in front, with a worn face deep inside.
  let hood = ell(x, y - 1.2, z + 0.02, 0.4 - 0.1 * step(1.2, 1.9, y), 0.62, 0.46);
  hood =
    smin(hood, ell(x, y - 0.82, z, 0.44, 0.24, 0.4), 0.14) + 0.012 * sin(atan2(x, z) * 9 + y * 5);
  hood = smax(hood, -ell(x, y - 1.13, z - 0.42, 0.245, 0.4, 0.42), 0.05);
  let face = ell(x, y - 1.1, z - 0.13, 0.185, 0.27, 0.17);
  face = smin(face, cap(x, y, z, 0, 1.2, 0.27, 0, 1.06, 0.34, 0.018, 0.034), 0.05);
  face = smin(face, cap(ax, y, z, 0.02, 1.215, 0.27, 0.13, 1.2, 0.22, 0.025), 0.05);
  face = smax(face, -ell(ax - 0.075, y - 1.15, z - 0.31, 0.048, 0.034, 0.06), 0.03);
  face = smin(face, cap(ax, y, z, 0, 0.965, 0.275, 0.05, 0.96, 0.255, 0.015), 0.03);
  d = min(d, hood, face);
  // Sleeves falling from the shoulders to hands resting on the hilt.
  let arm = smin(
    cap(ax, y, z, 0.56, 0.4, 0.05, 0.7, -0.3, 0.34, 0.2, 0.24),
    cap(ax, y, z, 0.7, -0.3, 0.34, 0.22, -0.32, 0.74, 0.24, 0.17),
    0.12,
  );
  arm = smin(arm, cap(ax, y, z, 0.62, -0.4, 0.38, 0.4, -0.95, 0.5, 0.2, 0.05), 0.2);
  arm += 0.022 * sin((ax * 0.9 + y) * 13 + z * 5) + 0.01 * sin((ax * 1.4 + y) * 24 + 1);
  arm = smax(arm, -ell(ax - 0.13, y + 0.33, z - 0.84, 0.13, 0.12, 0.14), 0.04);
  d = min(d, arm * 0.8);
  let hand = cap(ax, y, z, 0.2, -0.32, 0.74, 0.07, -0.3, 0.86, 0.075, 0.07);
  for (let i = 0; i < 4; i++)
    hand = smin(
      hand,
      cap(ax, y, z, 0.1, -0.225 - i * 0.05, 0.92, -0.03, -0.235 - i * 0.05, 0.955, 0.027),
      0.018,
    );
  d = min(d, hand);
  if (wings) d = min(d, feathers(ax, y, z));
  mat = 0;
  // The sword, and behind the head a gilded sun.
  const flat = 0.105 * (1 - 0.35 * step(-0.9, -2.9, y));
  let sword = max(
    box(x, y + 1.78, z - 0.88, flat, 1.18, 0.05, 0.01),
    abs(x) * 0.42 + abs(z - 0.88) - 0.055,
  );
  sword = max(sword, -cap(x, y, z, 0, -0.7, 0.95, 0, -2.2, 0.95, 0.03));
  let hilt = min(
    box(ax, y + 0.57 + 0.12 * ax * ax, z - 0.88, 0.42, 0.045, 0.055, 0.02),
    cap(x, y, z, 0, -0.54, 0.88, 0, -0.08, 0.88, 0.045),
    hypot(x, y + 0.03, z - 0.88) - 0.095,
    hypot(ax - 0.42, y + 0.59, z - 0.88) - 0.07,
  );
  if (sword < d) {
    d = sword;
    mat = 1;
  }
  if (hilt < d) {
    d = hilt;
    mat = 2;
  }
  const hy = y - 1.25,
    r = hypot(x, hy),
    an = atan2(x, hy);
  let sun = hypot(r - 0.83, z + 0.36) - 0.035;
  sun = min(
    sun,
    hypot(r - 0.7, z + 0.36) - 0.018,
    max(r - 0.8, abs(z + 0.4) - 0.02 - 0.012 * abs(sin(an * 24))),
  );
  const seg = PI / 12,
    k = floor(an / seg + 0.5),
    a2 = an - k * seg,
    long = ((k % 2) + 2) % 2 === 0 ? 0.36 : 0.16;
  const sx = r * sin(a2),
    sy = r * cos(a2) - 0.85;
  sun = min(
    sun,
    max((abs(sx) + abs(z + 0.36) * 1.2 - 0.055 * (1 - sy / long)) * 0.8, -sy, sy - long),
  );
  if (sun < d) {
    d = sun;
    mat = 2;
  }
  if (fine) {
    const chip = fbm(x * 5, y * 5, z * 5, 5) - 0.5,
      grit = noise(x * 46, y * 46, z * 46) - 0.5;
    const crack = abs(fbm(x * 1.7 + 9, y * 1.7, z * 1.7, 4) - 0.47);
    d +=
      (mat === 0 ? 0.03 : 0.007) * chip +
      (mat === 0 ? 0.004 : 0.0015) * grit +
      (mat === 0
        ? 0.012 * (1 - step(0, 0.006, crack)) * step(0.45, 0.6, noise(x * 1.3 + 3, y * 1.3, z))
        : 0);
  }
  return d;
}
/** Colour, how far wear darkens and lightens it, how much it mirrors, and its highlight. */
const MATERIALS = {
  stone: {
    colour: [0.2, 0.193, 0.182],
    worn: [0.4, 1.25],
    shine: 0.01,
    tint: 0,
    gloss: 0.05,
    tight: 14,
  },
  blade: {
    colour: [0.13, 0.13, 0.135],
    worn: [0.4, 1.15],
    shine: 0.22,
    tint: 0,
    gloss: 0.3,
    tight: 30,
  },
  gilt: {
    colour: [0.235, 0.14, 0.045],
    worn: [0.28, 1.2],
    shine: 0.2,
    tint: 1,
    gloss: 0.32,
    tight: 20,
  },
  brass: {
    colour: [0.62, 0.36, 0.085],
    worn: [0.5, 1.15],
    shine: 0.3,
    tint: 1,
    gloss: 0.5,
    tight: 24,
  },
  enamel: {
    colour: [0.62, 0.018, 0.012],
    worn: [0.6, 1.15],
    shine: 0.12,
    tint: 0.3,
    gloss: 0.6,
    tight: 40,
    glow: 0.25,
  },
  steel: {
    colour: [0.075, 0.076, 0.082],
    worn: [0.3, 1.3],
    shine: 0.24,
    tint: 0.2,
    gloss: 0.32,
    tight: 30,
  },
  iron: {
    colour: [0.032, 0.032, 0.036],
    worn: [0.45, 1.4],
    shine: 0.1,
    tint: 0,
    gloss: 0.18,
    tight: 18,
  },
  hide: {
    colour: [0.062, 0.031, 0.016],
    worn: [0.4, 1.5],
    shine: 0.025,
    tint: 0.5,
    gloss: 0.08,
    tight: 10,
  },
  wood: {
    colour: [0.07, 0.037, 0.018],
    worn: [0.35, 1.45],
    shine: 0.02,
    tint: 0.4,
    gloss: 0.07,
    tight: 12,
  },
  bone: {
    colour: [0.25, 0.19, 0.115],
    worn: [0.3, 1.2],
    shine: 0.02,
    tint: 0.2,
    gloss: 0.1,
    tight: 16,
  },
  gem: {
    colour: [0.015, 0.05, 0.17],
    worn: [0.7, 1.2],
    shine: 0.3,
    tint: 0.4,
    gloss: 0.8,
    tight: 50,
    glow: 0.35,
  },
  red: {
    colour: [0.16, 0.003, 0.003],
    worn: [0.6, 1.2],
    shine: 0.2,
    tint: 0.35,
    gloss: 0.7,
    tight: 70,
    glow: 0.5,
  },
  blue: {
    colour: [0.004, 0.022, 0.19],
    worn: [0.6, 1.2],
    shine: 0.2,
    tint: 0.35,
    gloss: 0.7,
    tight: 70,
    glow: 0.5,
  },
};
let D = 9;
const put = (d, m) => {
  if (d < D) {
    D = d;
    mat = m;
  }
};
const turn = (x, y, a) => [x * cos(a) + y * sin(a), -x * sin(a) + y * cos(a)];
const torus = (x, y, z, R, r) => hypot(hypot(x, y) - R, z) - r;
/** A ring lying flat around the upright axis. */
const band = (x, y, z, R, r, squash = 1) => hypot((hypot(x, z * squash) - R) * 0.9, y) - r;
const jewel = (x, y, z, r) => {
  const a = abs(x),
    b = abs(y),
    c = abs(z);
  return max((a + b + c * 0.9) * 0.6 - r * 0.62, (max(a, b) - r * 0.78) * 0.95, c - r * 0.55);
};
/** A handle with a cord wound around it. */
const grip = (x, y, z, from, to, r) =>
  cap(x, y, z, 0, from, 0, 0, to, 0, r) + 0.012 * sin(y * 55 + atan2(x, z));
function flask(x, y, z, liquid) {
  const w = 0.56 * step(-1.72, -1.35, y) * (1 - 0.6 * step(0.35, 0.95, y)) + 0.001;
  put(max((hypot(x, z * 1.15) - w) * 0.75, -1.62 - y, y - 0.95), liquid);
  put(band(x, y + 1.5, z, 0.5, 0.09, 1.15), "gilt");
  put(band(x, y - 0.42, z, 0.5, 0.055, 1.15), "gilt");
  put(band(x, y - 0.98, z, 0.24, 0.07), "gilt");
  put(cap(x, y, z, 0, 0.95, 0, 0, 1.25, 0, 0.2), "iron");
  put(band(x, y - 1.28, z, 0.2, 0.06), "gilt");
  put(cap(x, y, z, 0, 1.36, 0, 0, 1.6, 0, 0.16, 0.2), "hide");
  const a = atan2(x, z),
    k = floor(a / (PI / 3) + 0.5) * (PI / 3),
    rx = hypot(x, z) * sin(a - k),
    rz = hypot(x, z) * cos(a - k);
  put(cap(rx, y, rz, 0, -1.45, 0.51, 0, 0.42, 0.5, 0.028), "gilt");
}
/** Each kind of gear: half its width and height, and its shape. The names are those of GearKind. */
const GEAR = {
  blade: {
    size: [1, 2],
    shape(X, Y, z) {
      const [x, y] = turn(X, Y, -0.2),
        w = 0.27 * (1 - clamp((0.42 - y) / 2.3, 0, 1) ** 3.2);
      let b = max((abs(x) - w) * 0.85, (abs(z) + abs(x) * 0.27 - 0.085) * 0.9, y - 0.5, -1.86 - y);
      b = max(b, -cap(x, y, z, 0, 0.4, 0.1, 0, -1.1, 0.1, 0.045));
      put(b, "steel");
      put(cap(abs(x), y, z, 0, 0.5, 0, 0.5, 0.4, 0, 0.085, 0.06), "gilt");
      put(hypot(abs(x) - 0.52, y - 0.38, z) - 0.095, "gilt");
      put(grip(x, y, z, 0.55, 1.35, 0.1), "hide");
      put(ell(x, y - 1.52, z, 0.17, 0.15, 0.13), "gilt");
      put(jewel(x, y - 0.5, z - 0.1, 0.12), "gem");
    },
  },
  spear: {
    size: [1, 2],
    shape(X, Y, z) {
      const [x, y] = turn(X, Y, 0.17);
      const u = clamp((y - 0.75) / 1.1, 0, 1),
        w = 0.27 * sin(PI * mix(0.16, 1, u)) ** 0.8;
      put(
        max((abs(x) - w) * 0.75, (abs(z) + abs(x) * 0.3 - 0.085) * 0.9, 0.7 - y, y - 1.86),
        "steel",
      );
      put(
        cap(x, y, z, 0, -1.85, 0, 0, 0.6, 0, 0.055) +
          0.006 * sin(y * 40 + 3 * noise(x * 9, y * 3, z * 9)),
        "wood",
      );
      put(cap(x, y, z, 0, 0.45, 0, 0, 0.78, 0, 0.1, 0.075), "gilt");
      put(band(x, y - 0.45, z, 0.1, 0.04), "gilt");
      put(band(x, y + 0.5, z, 0.06, 0.035), "gilt");
      put(grip(x, y, z, -0.45, 0.05, 0.075), "hide");
      put(cap(x, y, z, 0, -1.7, 0, 0, -1.9, 0, 0.08, 0.02), "iron");
      put(
        cap(x, y, z, 0.1, 0.42, 0.08, 0.28, -0.05, 0.12, 0.05, 0.03) + 0.012 * sin(x * 90),
        "red",
      );
    },
  },
  staff: {
    size: [1, 2],
    shape(X, Y, z) {
      const [x, y] = turn(X, Y, 0.12);
      const b = 0.03 * sin(y * 3);
      put(
        cap(x - b, y, z, 0, -1.88, 0, 0, 0.75, 0, 0.065, 0.085) +
          0.012 * (noise(x * 14, y * 4, z * 14) - 0.5),
        "wood",
      );
      for (const h of [-1.7, -0.5, 0.05, 0.72]) put(band(x - b, y - h, z, 0.085, 0.045), "gilt");
      put(grip(x - b, y, z, -0.42, 0, 0.095), "hide");
      const a = atan2(x, z),
        k = floor(a / (PI / 2.5) + 0.5) * (PI / 2.5),
        r = hypot(x, z),
        q = r * cos(a - k),
        s = r * sin(a - k),
        u = clamp((y - 0.75) / 1.05, 0, 1);
      put(
        (hypot(q - (0.09 + 0.36 * sin(PI * u * 0.86)), s, max(0, 0.75 - y, y - 1.8)) -
          mix(0.075, 0.03, u)) *
          0.6,
        "iron",
      );
      put(jewel(x, y - 1.28, z, 0.31), "gem");
    },
  },
  wand: {
    size: [1, 2],
    shape(X, Y, z) {
      const [x, y] = turn(X, Y, 0.28);
      put(
        cap(x, y, z, 0, -1.6, 0, 0, 0.75, 0, 0.13, 0.065) + 0.014 * sin(y * 16 + atan2(x, z) * 2),
        "bone",
      );
      put(grip(x, y, z, -1.5, -0.8, 0.14), "hide");
      for (const [h, r] of [
        [-1.66, 0.13],
        [-0.72, 0.13],
        [0.72, 0.08],
      ])
        put(band(x, y - h, z, r, 0.055), "gilt");
      put(hypot(x, y + 1.76, z) - 0.12, "gilt");
      const ax = abs(x);
      put(
        smin(
          cap(ax, y, z, 0.05, 0.75, 0, 0.3, 1.1, 0, 0.055),
          cap(ax, y, z, 0.3, 1.1, 0, 0.13, 1.6, 0, 0.055, 0.015),
          0.05,
        ),
        "gilt",
      );
      put(jewel(x, y - 1.16, z, 0.21), "gem");
    },
  },
  mace: {
    size: [1, 2],
    shape(X, Y, z) {
      const [x, y] = turn(X, Y, 0.17);
      put(cap(x, y, z, 0, -1.6, 0, 0, 1, 0, 0.075), "iron");
      put(grip(x, y, z, -1.55, -0.7, 0.105), "hide");
      for (const [h, r] of [
        [-1.66, 0.12],
        [-0.64, 0.1],
        [0.42, 0.12],
      ])
        put(band(x, y - h, z, r, 0.055), "gilt");
      put(hypot(x, y + 1.78, z) - 0.13, "gilt");
      put(ell(x, y - 1.05, z, 0.28, 0.5, 0.28), "iron");
      const a = atan2(x, z) + 0.2,
        k = floor(a / (PI / 4) + 0.5) * (PI / 4),
        r = hypot(x, z),
        q = r * cos(a - k),
        s = r * sin(a - k);
      const v = abs(y - 1.05);
      put(
        max(
          abs(s) - 0.05 + 0.03 * step(0.3, 0.62, q),
          q - 0.62 + 0.55 * v * v + 0.1 * step(0.25, 0.5, v),
          v - 0.62,
          0.05 - q,
        ) * 0.75,
        "steel",
      );
      put(cap(x, y, z, 0, 1.5, 0, 0, 1.86, 0, 0.12, 0.01), "gilt");
    },
  },
  axe: {
    size: [1, 2],
    shape(X, Y, z) {
      const [x, y] = turn(X, Y, 0.1),
        o = x + 0.22;
      put(
        cap(o, y, z, 0, -1.85, 0, 0, 1.7, 0, 0.075) + 0.008 * (noise(o * 14, y * 4, z * 14) - 0.5),
        "wood",
      );
      put(grip(o, y, z, -1.6, -0.8, 0.095), "hide");
      const t = clamp(o / 0.95, 0, 1),
        h = 0.2 + 0.58 * t * t,
        edge = 0.98 - 0.32 * ((y - 1.05) * (y - 1.05));
      put(
        max(
          (abs(y - 1.05) - h) * 0.75,
          (o - edge) * 0.85,
          0.02 - o,
          (abs(z) - mix(0.105, 0.008, t)) * 0.95,
        ),
        "steel",
      );
      put(
        max((abs(y - 1.05) - 0.16 + 0.3 * (o + 0.1)) * 0.9, -0.5 - o, o, abs(z) - 0.09 - 0.14 * o),
        "steel",
      );
      put(box(o, y - 1.05, z, 0.13, 0.33, 0.13, 0.03), "gilt");
      put(jewel(o, y - 1.05, z - 0.13, 0.11), "gem");
      put(band(o, y + 1.85, z, 0.07, 0.06), "gilt");
    },
  },
  bow: {
    size: [1, 2],
    shape(X, y, z) {
      const x = X + 0.12,
        v = abs(y) / 1.8,
        f = 0.52 - 0.95 * v * v + 0.28 * v ** 5,
        tilt = 1 / sqrt(1 + (1.05 * v) ** 2);
      put(
        max((hypot((x - f) * tilt, z * 0.75) - mix(0.12, 0.05, v)) * 0.85, (abs(y) - 1.82) * 0.9),
        "wood",
      );
      put(cap(x, abs(y), z, -0.16, 1.8, 0, -0.16, 0, 0, 0.012), "bone");
      put(
        max((hypot((x - f) * tilt, z) - 0.145) * 0.85 + 0.01 * sin(y * 60), abs(y) - 0.32),
        "hide",
      );
      for (const h of [0.38, 1.05, 1.62]) {
        const u = h / 1.8,
          g = 0.52 - 0.95 * u * u + 0.28 * u ** 5;
        put(
          hypot(
            max(0, hypot(x - g, z) - mix(0.14, 0.075, u)),
            (abs(y) - h) * 0.9 + (x - g) * u * 0.9,
          ) - 0.035,
          "gilt",
        );
      }
      put(ell(x + 0.14, abs(y) - 1.8, z, 0.12, 0.07, 0.07), "gilt");
      put(jewel(x - 0.52, y, z - 0.14, 0.1), "gem");
    },
  },
  crossbow: {
    size: [1, 2],
    shape(x, y, z) {
      put(
        box(x, y + 0.45, z, 0.13 + 0.05 * step(-0.6, -1.6, y), 1.3, 0.12, 0.05) +
          0.008 * (noise(x * 16, y * 4, z * 16) - 0.5),
        "wood",
      );
      put(
        max(
          box(x, y + 0.1, z - 0.11, 0.06, 1.05, 0.05, 0.01),
          -cap(x, y, z, 0, 1, 0.17, 0, -0.9, 0.17, 0.035),
        ),
        "iron",
      );
      const u = abs(x) / 0.92,
        f = 0.95 - 0.62 * u * u;
      put(max((hypot(y - f, z) - mix(0.11, 0.05, u)) * 0.72, abs(x) - 0.93), "steel");
      put(cap(abs(x), y, z, 0.88, 0.34, 0, 0, -0.35, 0.14, 0.014), "bone");
      put(box(x, y - 0.92, z, 0.2, 0.14, 0.17, 0.04), "gilt");
      put(torus(x, y - 1.28, z, 0.18, 0.045), "iron");
      put(cap(x, y, z, 0, -0.35, 0.16, 0, 1.15, 0.16, 0.028), "wood");
      put(
        max(abs(x) + (y - 1.5) * 0.35 - 0.02, 1.1 - y, abs(z - 0.16) - 0.04 + abs(x) * 0.3),
        "steel",
      );
      put(box(x, y + 0.42, z - 0.14, 0.13, 0.1, 0.07, 0.03), "gilt");
      put(jewel(x, y + 1.35, z - 0.12, 0.12), "gem");
      put(band(x, y + 1.75, z, 0.18, 0.05), "gilt");
    },
  },
  quiver: {
    size: [1, 2],
    shape(X, Y, z) {
      const [x, y] = turn(X, Y, 0.16),
        r = 0.36 + 0.09 * clamp((y + 1.7) / 2.4, 0, 1);
      put(
        max((hypot(x, z) - r) * 0.95 + 0.006 * noise(x * 8, y * 8, z * 8), y - 0.7, -1.7 - y),
        "hide",
      );
      for (const h of [0.7, 0.2, -1.1, -1.68])
        put(band(x, y - h, z, 0.36 + 0.09 * clamp((h + 1.7) / 2.4, 0, 1), 0.055), "gilt");
      put(cap(x, y, z, 0.47, 0.55, 0.05, 0.6, -1.2, 0.05, 0.045), "hide");
      put(jewel(x, y + 0.42, z - 0.4, 0.17), "gem");
      put(torus(x, y + 0.42, z - 0.39, 0.21, 0.035), "gilt");
      for (const [ax, az, h] of [
        [-0.24, 0.1, 1.5],
        [-0.05, 0.2, 1.72],
        [0.15, 0.12, 1.45],
        [0.28, -0.05, 1.66],
        [0.04, -0.15, 1.8],
      ]) {
        put(cap(x, y, z, ax, 0.4, az, ax * 1.25, h, az, 0.022), "wood");
        const px = x - ax * 1.25;
        put(
          max(
            abs(px) - 0.1 * (1 - clamp((y - h + 0.1) / 0.2, 0, 1)) - 0.02,
            h - 0.48 + abs(px) * 1.2 - y,
            y - h,
            abs(z - az) - 0.012,
          ) * 0.7,
          "bone",
        );
      }
    },
  },
  shield: {
    size: [1, 2],
    shape(x, y, z) {
      const ax = abs(x),
        low = hypot(ax + 0.95, max(0, 0.45 - y) * 0.92) - 1.8,
        d2 = smax(max(low, ax - 0.86), y - 1.3 - 0.16 * cos(x * 3.4), 0.06),
        dome = z - 0.22 + 0.32 * x * x + 0.05 * y * y;
      put(max(d2, abs(dome) - 0.05) * 0.8, "steel");
      put(max(abs(d2 + 0.05) - 0.065, abs(dome) - 0.095) * 0.8, "gilt");
      put(max(d2, min(ax, abs(y - 0.4)) - 0.075, abs(dome) - 0.085) * 0.8, "iron");
      for (const h of [1.05, -0.35, -0.95]) put(hypot(x, y - h, dome - 0.08) - 0.055, "gilt");
      put(hypot(ax - 0.62, y - 0.4, dome - 0.08) - 0.055, "gilt");
      put(ell(x, y - 0.4, dome - 0.05, 0.31, 0.31, 0.17), "gilt");
      put(jewel(x, y - 0.4, dome - 0.2, 0.19), "gem");
    },
  },
  focus: {
    size: [1, 2],
    shape(x, y, z) {
      put(hypot(x, y - 0.45, z) - 0.52, "gem");
      put(torus(...turn(x, y - 0.45, 0.4), z, 0.68, 0.055), "gilt");
      {
        const [a, b] = turn(y - 0.45, z, 0.9);
        put(torus(x, a, b, 0.68, 0.04), "gilt");
      }
      const a = atan2(x, z),
        k = floor(a / (PI / 2) + 0.5) * (PI / 2),
        r = hypot(x, z),
        q = r * cos(a - k),
        s = r * sin(a - k);
      put(
        smin(
          cap(q, y, s, 0.1, -0.6, 0, 0.55, -0.1, 0, 0.09, 0.07),
          cap(q, y, s, 0.55, -0.1, 0, 0.5, 0.75, 0, 0.07, 0.015),
          0.06,
        ),
        "iron",
      );
      put(cap(x, y, z, 0, -0.55, 0, 0, -1.55, 0, 0.14, 0.09), "iron");
      for (const [h, w] of [
        [-0.62, 0.17],
        [-1.05, 0.13],
        [-1.6, 0.13],
      ])
        put(band(x, y - h, z, w, 0.05), "gilt");
      put(cap(x, y, z, 0, -1.65, 0, 0, -1.88, 0, 0.09, 0.01), "gilt");
      put(cap(x, y, z, 0, 1.12, 0, 0, 1.6, 0, 0.09, 0.01), "gilt");
    },
  },
  helmet: {
    size: [1, 1],
    shape(x, y, z) {
      const ax = abs(x);
      let h = ell(x, y - 0.12, z, 0.66, 0.74, 0.7);
      h = smin(h, max(ell(ax - 0.2, y + 0.3, z - 0.05, 0.46, 0.66, 0.6), y - 0.1), 0.08);
      h = max(h, -0.88 - y);
      let open = max(box(ax - 0.25, y - 0.02 + 0.22 * ax, z - 0.6, 0.23, 0.085, 0.5, 0.05));
      h = smax(h, -open, 0.03);
      h = smax(h, -box(x, y + 0.75, z - 0.6, 0.12 - 0.16 * (y + 0.4), 0.55, 0.6, 0.03), 0.03);
      put(h * 0.9, "steel");
      put(ell(x, y, z - 0.05, 0.55, 0.66, 0.55), "iron");
      const rim = abs(ell(x, y - 0.12, z, 0.68, 0.76, 0.72)) - 0.02;
      put(max(rim, abs(y - 0.24 + 0.22 * ax) - 0.05) * 0.8, "gilt");
      put(max(ell(x, y - 0.17, z, 0.2, 0.8, 0.8), ax - 0.045), "gilt");
      put(cap(ax, y, z, 0.62, 0.25, 0, 0.82, 0.62, -0.02, 0.1, 0.075), "bone");
      put(cap(ax, y, z, 0.82, 0.62, -0.02, 0.78, 0.92, 0.04, 0.075, 0.012), "bone");
      put(jewel(x, y - 0.3, z - 0.74, 0.1), "gem");
      for (const h2 of [-0.25, -0.5, -0.72])
        put(hypot(ax - 0.42, y - h2, z - 0.42) - 0.035, "gilt");
    },
  },
  body: {
    size: [1, 1.5],
    shape(x, y, z) {
      const ax = abs(x);
      let c = smin(
        ell(x, y - 0.42, z, 0.56, 0.58, 0.4),
        ell(x, y + 0.2, z, 0.46, 0.55, 0.35),
        0.15,
      );
      c = smin(c, ell(ax - 0.2, y - 0.5, z - 0.14, 0.27, 0.25, 0.25), 0.12);
      c = smax(c, -ell(x, y - 1.05, z - 0.05, 0.25, 0.28, 0.4), 0.05);
      put(c + 0.012 * step(0, 0.03, abs(abs(y + 0.02) - 0.13) - 0.005) - 0.012, "steel");
      put(max(c - 0.015, ax - 0.045 - 0.03 * sin(y * 9)), "gilt");
      for (let i = 0; i < 3; i++)
        put(
          max(
            ell(
              ax - 0.62 - 0.05 * i,
              y - 0.72 + 0.17 * i,
              z,
              0.31 - 0.02 * i,
              0.25,
              0.36 - 0.02 * i,
            ),
            0.55 - 0.17 * i - y,
          ),
          i % 2 ? "iron" : "steel",
        );
      put(cap(ax, y, z, 0.74, 0.25, 0, 0.8, -0.25, 0.08, 0.17, 0.14) + 0.012 * sin(y * 32), "hide");
      put(band(ax - 0.8, y + 0.25, z - 0.08, 0.13, 0.04), "gilt");
      put(max((hypot(x, z * 1.25) - 0.47) * 0.9, abs(y + 0.55) - 0.085), "hide");
      put(box(x, y + 0.55, z - 0.4, 0.13, 0.12, 0.05, 0.03), "gilt");
      const a = atan2(x, z),
        k = floor(a / 0.5 + 0.5) * 0.5,
        r = hypot(x, z * 1.2),
        t = clamp((-0.6 - y) / 0.8, 0, 1),
        s = r * sin(a - k);
      put(
        max(
          (r - 0.48 - 0.2 * t) * 0.8 + 0.6 * s * s,
          abs(s) - 0.17 - 0.03 * t,
          y + 0.6,
          -1.36 + 0.4 * abs(s) - y,
        ),
        "hide",
      );
      put(max((r - 0.5 - 0.2 * t) * 0.8, abs(s) - 0.05, y + 0.72, -1.2 - y), "iron");
      put(jewel(x, y - 0.42, z - 0.42, 0.13), "gem");
    },
  },
  gloves: {
    size: [1, 1],
    shape(X, Y, z) {
      const [x, y] = turn(abs(X) - 0.47, Y, X < 0 ? 0.13 : 0.13),
        t = clamp((-0.1 - y) / 0.75, 0, 1);
      put(max((hypot(x, z * 1.1) - mix(0.2, 0.36, t)) * 0.85, y + 0.08, -0.88 - y), "steel");
      for (const h of [-0.86, -0.5, -0.12])
        put(band(x, y - h, z, mix(0.2, 0.36, clamp((-0.1 - h) / 0.75, 0, 1)), 0.04, 1.1), "gilt");
      put(box(x, y - 0.13, z, 0.23, 0.22, 0.13, 0.09), "hide");
      put(box(x, y - 0.13, z - 0.1, 0.19, 0.17, 0.05, 0.04), "iron");
      for (let i = 0; i < 4; i++) {
        const fx = -0.17 + 0.115 * i,
          L = [0.72, 0.84, 0.88, 0.76][i],
          f = cap(x, y, z, fx, 0.3, 0, fx * 1.25, L, 0.05, 0.062, 0.05);
        put(f, "hide");
        put(
          max(f - 0.018, abs(((y - 0.3) % 0.17) - 0.085) - 0.06, -z, 0.32 - y, y - L + 0.03),
          "steel",
        );
      }
      put(cap(x, y, z, -0.18, 0.02, 0.04, -0.29, 0.36, 0.13, 0.075, 0.055), "hide");
      put(jewel(x, y - 0.13, z - 0.17, 0.09), "gem");
    },
  },
  boots: {
    size: [1, 1],
    shape(X, Y, Z) {
      for (const [ox, oy, oz] of [
        [-0.42, 0.06, -0.25],
        [0.32, -0.04, 0.15],
      ]) {
        const x = X - ox,
          y = Y - oy,
          z = Z - oz;
        let leg = smin(
          cap(x, y, z, -0.12, 0.7, 0, -0.06, -0.42, 0, 0.27, 0.19),
          ell(x - 0.18, y + 0.62, z, 0.43, 0.2, 0.21),
          0.2,
        );
        leg = smax(leg, y - 0.82, 0.03);
        put(smax(leg, -0.72 - y, 0.02) + 0.008 * sin(y * 22 + x * 8), "hide");
        put(max(ell(x - 0.17, 0, z, 0.46, 1, 0.23), abs(y + 0.76) - 0.055), "wood");
        put(box(x + 0.12, y + 0.82, z, 0.15, 0.07, 0.17, 0.03), "wood");
        put(
          max(
            leg - 0.03,
            0.55 * (y + 0.12) - z,
            0.02 - y - 0.3,
            y - 0.7,
            abs(x + 0.09) - 0.14 - 0.08 * y,
          ),
          "steel",
        );
        put(max(leg - 0.035, abs(y - 0.76) - 0.045), "gilt");
        put(max(leg - 0.03, abs(y + 0.4 + 0.3 * x) - 0.05), "iron");
        put(max(leg - 0.035, 0.42 - x), "steel");
        put(jewel(x + 0.08, y - 0.4, z - 0.27, 0.09), "gem");
      }
    },
  },
  belt: {
    size: [1, 0.58],
    shape(x, y, z) {
      const Y = y + 0.12 * (z - 0.3),
        r = hypot(x, z * 1.25);
      put(max(abs(r - 0.86) - 0.05, abs(Y) - 0.21), "hide");
      put(max(abs(r - 0.87) - 0.065, abs(abs(Y) - 0.2) - 0.03), "iron");
      const a = atan2(x, z * 1.25),
        k = floor(a / 0.32 + 0.5) * 0.32,
        s = 0.88 * (a - k);
      if (abs(k) > 0.4) {
        put(hypot(s, Y, (r - 0.92) * 0.9) - 0.055, "gilt");
        put(max(abs(abs(s) - 0.125) - 0.02, abs(Y) - 0.19, abs(r - 0.9) - 0.04), "steel");
      }
      const w = z - 0.75;
      put(max(box(x, Y, w, 0.33, 0.37, 0.07, 0.06), -box(x, Y, w, 0.21, 0.24, 0.3, 0.04)), "gilt");
      put(box(x, Y, w + 0.02, 0.23, 0.26, 0.04, 0.02), "iron");
      put(jewel(x, Y, w - 0.06, 0.2), "gem");
      put(hypot(abs(x) - 0.27, abs(Y) - 0.31, w - 0.05) - 0.05, "gilt");
    },
  },
  ring: {
    size: [1, 1],
    shape(x, y, z) {
      const Y = y + 0.22,
        [a, b] = turn(x, z, 0.5);
      put((torus(a, Y, b * 0.7, 0.53, 0.1) - 0.012 * sin(atan2(a, Y) * 14)) * 0.8, "gilt");
      put(torus(a, Y, abs(b) - 0.09, 0.56, 0.03), "gilt");
      put(ell(x, y - 0.32, z, 0.28, 0.13, 0.28), "gilt");
      put(jewel(...turn(x, y - 0.52, 0.0), z - 0.02, 0.35), "gem");
      for (const [px, pz] of [
        [-0.25, 0.2],
        [0.25, 0.2],
        [0.25, -0.2],
        [-0.25, -0.2],
      ])
        put(cap(x, y, z, px * 0.8, 0.28, pz * 0.8, px, 0.62, pz, 0.05, 0.03), "gilt");
      put(jewel(abs(a) - 0.4, Y - 0.38, b - 0.1, 0.08), "red");
    },
  },
  amulet: {
    size: [1, 1],
    shape(x, y, z) {
      const ax = abs(x);
      for (let i = 0; i < 9; i++) {
        const t = (i + 0.5) / 9,
          cx = 0.13 + 0.6 * sin(t * 1.5),
          cy = 0.12 + 0.84 * t ** 1.3;
        const [u, v] = turn(ax - cx, y - cy, 0.5 + 0.7 * t);
        put(
          i % 2
            ? hypot(hypot(u, v * 0.65) - 0.045, z) - 0.018
            : hypot(hypot(v * 0.65, z) - 0.04, u) - 0.018,
          "gilt",
        );
      }
      const Y = y + 0.32,
        a = atan2(x, Y),
        r = hypot(x, Y),
        k = floor(a / (PI / 6) + 0.5) * (PI / 6),
        s = r * sin(a - k),
        q = r * cos(a - k);
      put(torus(x, y - 0.13, z, 0.08, 0.03), "gilt");
      put(max(r - 0.36, abs(z) - 0.06), "gilt");
      put(torus(x, Y, z - 0.03, 0.36, 0.045), "gilt");
      put(
        max((abs(s) + abs(z) - 0.075 * (1 - (q - 0.36) / 0.22)) * 0.8, 0.34 - q, q - 0.58),
        "gilt",
      );
      put(torus(x, Y, z - 0.07, 0.24, 0.03), "iron");
      put(jewel(x, Y, z - 0.08, 0.22), "gem");
    },
  },
  charm: {
    size: [1, 1],
    shape(x, y, z) {
      const ax = abs(x);
      let f = ell(x, y + 0.02, z, 0.6, 0.78, 0.4);
      f = smin(f, cap(ax, y, z, 0.04, 0.3, 0.4, 0.45, 0.42, 0.24, 0.09, 0.07), 0.08);
      f = smin(f, cap(x, y, z, 0, 0.25, 0.4, 0, -0.1, 0.52, 0.05, 0.12), 0.08);
      f = smin(f, ell(ax - 0.32, y + 0.12, z - 0.28, 0.17, 0.15, 0.14), 0.08);
      f = smax(f, -ell(ax - 0.24, y - 0.17 - 0.2 * (ax - 0.24), z - 0.42, 0.14, 0.085, 0.2), 0.03);
      f = smax(f, -ell(x, y + 0.42, z - 0.36, 0.28, 0.12, 0.22), 0.03);
      f += 0.01 * sin((y + 0.4 * ax) * 40) * step(0.4, 0.55, abs(y) + 0.3 * ax);
      put(f, "wood");
      for (let i = 0; i < 3; i++) {
        const tx = 0.05 + 0.085 * i;
        put(cap(ax, y, z, tx, -0.33, 0.33, tx, -0.4, 0.34, 0.035, 0.012), "bone");
      }
      put(cap(ax, y, z, 0.17, -0.52, 0.34, 0.19, -0.32, 0.42, 0.045, 0.012), "bone");
      put(jewel(x, y - 0.52, z - 0.36, 0.1), "gem");
      put(torus(x, y - 0.86, z, 0.09, 0.03), "gilt");
      put(torus(x, y + 0.02, (z + 0.02) * 1, 0.0, 0.0) + 9, "gilt");
      put(max(abs(ell(x, y + 0.02, z, 0.66, 0.84, 0.44)) - 0.02, abs(z + 0.03) - 0.05), "gilt");
    },
  },
  "life-flask": { size: [1, 2], shape: (x, y, z) => flask(x, y, z, "red") },
  "mana-flask": { size: [1, 2], shape: (x, y, z) => flask(x, y, z, "blue") },
  // Hangs from the nodes locked on the tree. Bold, since it is mostly seen very small.
  padlock: {
    size: [0.8, 1],
    shape(x, y, z) {
      const ax = abs(x),
        low = y + 0.32,
        wide = 0.6 - 0.32 * step(0.05, -0.62, low);
      const flat = smax(ax - wide, abs(low) - 0.56, 0.12);
      put(smax(flat, abs(z) - 0.2 + 0.1 * (x * x + low * low), 0.06) * 0.8, "enamel");
      put(max(abs(flat + 0.04) - 0.055, abs(z) - 0.24) * 0.8, "brass");
      put(
        min(
          max(hypot(hypot(x, max(0, y - 0.42)) - 0.36, z) - 0.115, 0.1 - y),
          cap(ax, y, z, 0.36, 0.1, 0, 0.36, 0.42, 0, 0.115),
        ),
        "blade",
      );
      put(
        max(
          min(
            hypot(x, low - 0.1) - 0.145,
            max(ax - 0.05 - 0.09 * clamp(0.1 - low, 0, 0.4), abs(low + 0.1) - 0.22),
          ),
          abs(z - 0.2) - 0.05,
        ),
        "brass",
      );
      put(hypot(ax - 0.42, low - 0.36, z - 0.19) - 0.06, "blade");
    },
  },
  // The slab the gear lies on: worn stone, scraped from top to bottom.
  wall: {
    size: [1, 1],
    shape: (x, y, z) =>
      put(
        (z - 0.05 * fbm(x * 2.2, y * 1.1, 3, 4) - 0.012 * noise(x * 34, y * 2.5, 7)) * 0.8,
        "stone",
      ),
  },
  // Two pieces of wall, each made to be repeated: a floor tile and an arch.
  tile: {
    size: [1, 1],
    shape(x, y, z) {
      const ax = abs(x),
        ay = abs(y),
        leaf = min(hypot(x, ay - 0.36), hypot(ax - 0.36, y)) - 0.36,
        side = max(ax, ay);
      const spandrel = hypot(ax - 0.84, ay - 0.84) - 0.1;
      const high =
        0.07 * (1 - step(0.02, 0.06, abs(leaf - 0.03))) -
        0.1 * step(0.02, -0.06, leaf) +
        0.06 * step(0.02, -0.04, ax + ay - 0.2) +
        0.05 * step(0.02, -0.05, spandrel) -
        0.12 * step(0.94, 1, side);
      put((z - high) * 0.55, "stone");
    },
  },
  arch: {
    size: [1, 1],
    shape(x, y, z) {
      const ax = abs(x),
        point = (px, py, w, R) => (py < 0 ? abs(px) - w : hypot(abs(px) + R - w, py) - R);
      const big = point(x, y + 0.15, 0.74, 1),
        small = point(ax - 0.36, y + 0.3, 0.27, 0.36),
        eye = hypot(x, y - 0.33) - 0.17;
      put(max(z, -max(big, -0.5 - z)) * 0.8, "stone");
      put((hypot(big - 0.02, z) - 0.055) * 0.8, "stone");
      put(max(big, min(abs(small), abs(eye)) - 0.045, abs(z + 0.2) - 0.09) * 0.8, "stone");
      put(box(x, y - 0.93, z, 1.2, 0.05, 0.09, 0.02), "gilt");
      put(jewel(ax - 1, y - 0.62, z - 0.02, 0.13), "gilt");
    },
  },
  other: {
    size: [1, 1],
    shape(x, y, z) {
      put(jewel(x, y, z, 0.6), "gem");
      put(torus(x, y, z, 0.68, 0.07), "gilt");
      put(cap(...[abs(x), y, z], 0.68, 0, 0, 0.88, 0, 0, 0.08, 0.01), "gilt");
      put(cap(x, abs(y), z, 0, 0.68, 0, 0, 0.88, 0, 0.08, 0.01), "gilt");
    },
  },
};
const shape = GEAR[kind]?.shape;
function gear(x, y, z, fine) {
  D = 9;
  shape(x, y, z);
  // Dents and scratches: enough to catch the light unevenly.
  if (fine && mat === "stone")
    D += 0.05 * (fbm(x * 5, y * 5, z * 5, 5) - 0.5) + 0.006 * (noise(x * 46, y * 46, z * 46) - 0.5);
  else if (fine)
    D +=
      0.006 * (fbm(x * 7, y * 7, z * 7, 4) - 0.5) + 0.0016 * (noise(x * 60, y * 14, z * 60) - 0.5);
  return D * 0.92;
}
const map = shape ? gear : statue;

const L1 = norm(-0.55, 0.75, 0.62),
  L2 = norm(0.9, 0.25, -0.15),
  L3 = norm(0.2, -0.6, 0.6);
function norm(x, y, z) {
  const l = hypot(x, y, z);
  return [x / l, y / l, z / l];
}
function shade(px, py) {
  let z = 1.9,
    hit = false;
  for (let i = 0; i < 170; i++) {
    const d = map(px, py, z, false);
    if (d < 0.0012) {
      hit = true;
      break;
    }
    z -= d * 0.75;
    if (z < -1.3) break;
  }
  if (!hit) return null;
  map(px, py, z, true);
  const m = mat,
    e = 0.0035;
  const c = map(px, py, z, true),
    n = norm(
      map(px + e, py, z, true) - c,
      map(px, py + e, z, true) - c,
      map(px, py, z + e, true) - c,
    );
  let ao = 0,
    w = 1;
  for (let i = 1; i <= 6; i++) {
    const h = 0.045 * i * i * 0.45 + 0.01;
    ao += w * (h - map(px + n[0] * h, py + n[1] * h, z + n[2] * h, false));
    w *= 0.72;
  }
  ao = clamp(1 - 1.55 * ao, 0, 1);
  let sh = 1;
  for (let t = 0.03, i = 0; i < 46 && t < 2.6; i++) {
    const d = map(
      px + n[0] * 0.012 + L1[0] * t,
      py + n[1] * 0.012 + L1[1] * t,
      z + n[2] * 0.012 + L1[2] * t,
      false,
    );
    if (d < 0.0015) {
      sh = 0;
      break;
    }
    sh = min(sh, (11 * d) / t);
    t += clamp(d * 0.8, 0.014, 0.14);
  }
  const dot = (l) => max(0, n[0] * l[0] + n[1] * l[1] + n[2] * l[2]);
  const hv = norm(L1[0], L1[1], L1[2] + 1),
    spec = max(0, n[0] * hv[0] + n[1] * hv[1] + n[2] * hv[2]);
  const stain = fbm(px * 2.3 + 4, py * 1.1, z * 2.3, 5),
    vein = fbm(px * 9, py * 9, z * 9, 3);
  const M = MATERIALS[GEAR[kind] ? m : ["stone", "blade", "gilt"][m]];
  const dirt = mix(M.worn[0], M.worn[1], step(0.32, 0.66, stain)) * mix(0.88, 1.1, vein);
  const cavity = mix(0.3, 1, ao ** 0.8);
  const key = 2.2 * dot(L1) * sh,
    rim = 0.5 * dot(L2) * ao,
    under = 0.12 * dot(L3) * ao,
    sky = 0.26 * (0.55 + 0.45 * n[1]) * ao;
  // What a polished thing mirrors: a tall window up to the left, a fire low on the right.
  const rx = 2 * n[2] * n[0],
    ry = 2 * n[2] * n[1],
    rz = 2 * n[2] * n[2] - 1;
  const window_ = step(0.55, 0.95, rx * L1[0] + ry * L1[1] + rz * L1[2]),
    fire = step(0.35, 1, rx * 0.8 - ry * 0.35 + rz * 0.2),
    above = step(-0.1, 0.9, ry);
  const edge = (1 - max(0, n[2])) ** 4;
  const mirror = (M.shine + (1 - M.shine) * edge * M.shine) * ao * mix(0.7, 1.1, dirt);
  const out = [0, 1, 2].map((i) => {
    const seen =
      window_ * [1.9, 1.85, 1.7][i] * mix(0.25, 1, sh) +
      fire * [0.75, 0.4, 0.16][i] +
      above * [0.13, 0.16, 0.2][i] +
      0.03;
    const lit =
      key * [1, 0.93, 0.8][i] +
      rim * [1, 0.72, 0.42][i] +
      under * [0.9, 0.7, 0.5][i] +
      sky * [0.75, 0.88, 1.1][i];
    const v =
      M.colour[i] * dirt * cavity * lit +
      mirror * seen * mix(1, M.colour[i] / max(...M.colour), M.tint) +
      M.gloss * spec ** M.tight * sh * ao +
      (M.glow ?? 0) * M.colour[i] * (0.4 + 0.6 * (1 - max(0, n[2])));
    return ((v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14)) ** (1 / 2.2);
  });
  return out;
}
if (!isMainThread) {
  const { from, to, AA } = workerData,
    buf = new Uint8ClampedArray(W * (to - from) * 4);
  for (let j = from; j < to; j++)
    for (let i = 0; i < W; i++) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0;
      for (let s = 0; s < AA * AA; s++) {
        const x = view[0] + ((i + ((s % AA) + 0.5) / AA) / W) * view[2],
          y = view[1] - ((j + (floor(s / AA) + 0.5) / AA) / H) * view[3];
        const c = shade(x, y);
        if (c) {
          r += c[0];
          g += c[1];
          b += c[2];
          a++;
        }
      }
      const o = ((j - from) * W + i) * 4;
      if (a) {
        buf[o] = (255 * r) / a;
        buf[o + 1] = (255 * g) / a;
        buf[o + 2] = (255 * b) / a;
        buf[o + 3] = (255 * a) / (AA * AA);
      }
    }
  parentPort.postMessage({ from, buf });
} else {
  // Next.js already brings sharp for its own images.
  const from = createRequire(createRequire(import.meta.url).resolve("next/package.json"));
  const sharp = from("sharp");
  const folder = new URL("../public/art/", import.meta.url);
  const draft = process.argv.includes("--draft");
  const asked = process.argv.slice(2).filter((name) => !name.startsWith("--"));
  // Name: the part of the world shown (left, top, width, height), and the width in pixels.
  const all = { watcher: [[-1.35, 2.55, 2.7, 5.3], 520], angel: [[-2.95, 2.95, 5.9, 5.1], 960] };
  for (const name of Object.keys(GEAR)) {
    const [w, h] = GEAR[name].size;
    all[name] = [[-w, h, 2 * w, 2 * h], name === "wall" ? 800 : h > 1 ? 200 : 260];
  }
  for (const kind of asked.length ? asked : Object.keys(all)) {
    const [view, full] = all[kind],
      W = draft ? Math.round(full / 1.6) : full,
      H = Math.round((W * view[3]) / view[2]);
    const pixels = new Uint8ClampedArray(W * H * 4),
      AA = draft ? 1 : 3;
    let next = 0;
    const work = async () => {
      while (next < H) {
        const from = next,
          to = min(H, (next += 8));
        await new Promise((done, failed) =>
          new Worker(new URL(import.meta.url), { workerData: { kind, W, H, view, from, to, AA } })
            .on("message", (part) => {
              pixels.set(part.buf, part.from * W * 4);
              done();
            })
            .on("error", failed),
        );
      }
    };
    await Promise.all(Array.from({ length: os.cpus().length }, work));
    await sharp(Buffer.from(pixels.buffer), { raw: { width: W, height: H, channels: 4 } })
      .webp({ quality: 80, alphaQuality: 90, effort: 6 })
      .toFile(fileURLToPath(new URL(`${kind}.webp`, folder)));
    console.log(kind, W, H);
  }
}
