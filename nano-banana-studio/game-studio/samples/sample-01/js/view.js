// view.js — the picture of the board: the camera and its fit, the tray, tiles and pads, what is painted or laid on
// them, the golden trail with its mark, and the way from the board to the screen (DESIGN 3.1, 3.2, 3.4, 3.12).
//
// Board space: column c at x = c - 2, row r at z = r - 1, tile tops at y = 0; the start pad stands in column -1 and the
// tree pad in column 5. On a tall screen the whole board group is turned a quarter counter-clockwise, so that the start
// is at the bottom and the tree at the top.
import * as THREE from 'three';
import { COLS, ROWS } from './levels.js';
import {
  THEMES, THINGS, texture, freeOtherThemes, shadowTexture, ringTexture, glowTexture, pawTexture, sparkTexture,
} from './art.js';
import { easeBack, easeOut, linear } from './clock.js';

THREE.ColorManagement.enabled = false;   // colours and pictures are shown as they were painted

const COS = Math.cos(Math.PI / 6);   // up on the screen for one unit toward the back of the board
const SIN = 0.5;                     // up on the screen for one unit of height
const UNLIT = 0xda / 255;

export const TILE_TOP = 0;
export const PAD_TOP = -0.03;
const GROUND_TOP = -0.12;
const ROOTED_TOP = -0.06;
const TRAY_TOP = -0.22;

const PAIR_COLOURS = { A: 0x7cc4f5, B: 0xff9e7a };
const TOP = 1;
const RIGHT = 2;
const BOTTOM = 4;
const LEFT = 8;
const EDGE = { [TOP]: [0, -0.5], [RIGHT]: [0.5, 0], [BOTTOM]: [0, 0.5], [LEFT]: [-0.5, 0] };

/** Where a board place is: column c, row r. */
export const place = (c, r) => ({ x: c - (COLS - 1) / 2, z: r - (ROWS - 1) / 2 });
export const placeOf = (i) => place(i % COLS, Math.floor(i / COLS));

// ---------------------------------------------------------------- the fit

/** What stands on the pads: heights in board units, and where the pads are along the board's x. */
export const STAND = {
  michael: { wide: 1.25, tall: 1.15 },   // the sitting picture's height
  tree: { wide: 2.4, tall: 2.0 },
  treeShift: 0.32,                       // wide: the tree stands this far right of its pad's middle, clear of the tiles
  startX: { wide: -3, tall: -3.3 },      // tall: further out, so that the squirrel sits below the grid
  goalX: { wide: 3.1, tall: 3 },
};

/**
 * What must be on the screen for these rows of the two pads, [left, right, bottom, top] in screen units about the middle
 * of the board. Without rows: the level that needs the most room.
 */
export function content(layout, start = 0, end = 0) {
  if (layout === 'tall') return [-1.75, 1.75, -3.4, 4.585];
  const up = (row) => (1 - row) * COS;                 // screen height of the middle of a row
  const tree = up(end) - 0.035 + STAND.tree.wide;      // to the top of its crown
  const squirrel = up(start) + 1.215;                  // to the tips of his ears
  // left: his tail; right: the crown; below: the tray and its shadow
  return [-3.7, STAND.goalX.wide + STAND.treeShift + 1.0, -1.66, Math.max(1.42, tree, squirrel) + 0.04];
}

// the room kept free for the words and buttons: [top, right, bottom, left] in CSS pixels
function margins(screen, layout, low) {
  if (screen === 'title') return low ? [56, 0, 64, 0] : layout === 'wide' ? [150, 0, 110, 0] : [130, 0, 110, 0];
  if (low) return [4, 72, 4, 72];
  return layout === 'wide' ? [72, 8, 10, 8] : [64, 0, 76, 0];
}

/**
 * Where the board goes on a stage of this size, for the rows { start, end } of the pads. The layout with the larger tile
 * wins; the one in use is left only for a tile at least 5% larger. What the level shows is centred in the free room.
 * @returns {{layout: 'wide'|'tall', tile: number, x: number, y: number}} tile width in pixels, and the screen place of
 *   the middle of the board.
 */
export function fit(width, height, screen = 'play', last = null, rows = null) {
  const low = height < 480;
  const sizeOf = (layout, [x0, x1, u0, u1]) => {
    const [t, r, b, l] = margins(screen, layout, low);
    return Math.min((width - l - r) / (x1 - x0), (height - t - b) / (u1 - u0));
  };
  // the choice of layout comes from the level that needs the most room, so it never flips between levels
  const wide = sizeOf('wide', content('wide'));
  const tall = sizeOf('tall', content('tall'));
  let layout = tall > wide ? 'tall' : 'wide';
  if (last === 'wide') layout = tall > wide * 1.05 ? 'tall' : 'wide';
  if (last === 'tall') layout = wide > tall * 1.05 ? 'wide' : 'tall';
  const box = content(layout, rows?.start, rows?.end);
  // in play, a level with less to show is drawn larger, but never more than a tenth: the board hardly changes size
  const cap = screen === 'play' ? (layout === 'wide' ? wide : tall) * 1.1 : Infinity;
  const tile = Math.max(4, Math.min(sizeOf(layout, box), cap));
  const [t, r, b, l] = margins(screen, layout, low);
  const [x0, x1, u0, u1] = box;
  return {
    layout,
    tile,
    x: (l + width - r) / 2 - ((x0 + x1) / 2) * tile,
    y: (t + height - b) / 2 + ((u0 + u1) / 2) * tile,
  };
}

// ---------------------------------------------------------------- shapes

function outline(w, d, r, seg = 5) {
  const points = [];
  const hx = w / 2 - r;
  const hz = d / 2 - r;
  for (const [cx, cz, from] of [[hx, hz, 0], [-hx, hz, 90], [-hx, -hz, 180], [hx, -hz, 270]]) {
    for (let k = 0; k <= seg; k++) {
      const a = ((from + (90 * k) / seg) * Math.PI) / 180;
      const nx = Math.cos(a);
      const nz = Math.sin(a);
      points.push({ x: cx + r * nx, z: cz + r * nz, nx, nz });
    }
  }
  return points;
}

/**
 * A rounded slab with its top at y = 0: group 0 is the top (carrying the picture), group 1 the sides, whose upper
 * quarter is the grass lip and the rest soil, a little darker downward.
 */
function slab({ w, d = w, radius, height, bevel = 0, lip, soil, lipShare = 0.25 }) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const index = [];
  const add = (x, y, z, n, colour, u = 0, v = 0) => {
    positions.push(x, y, z);
    normals.push(...n);
    uvs.push(u, v);
    colors.push(colour.r, colour.g, colour.b);
    return positions.length / 3 - 1;
  };
  const inner = outline(w - bevel * 2, d - bevel * 2, Math.max(0.001, radius - bevel));
  const outer = outline(w, d, radius);
  const count = outer.length;

  const white = new THREE.Color(1, 1, 1);
  const iw = w - bevel * 2;
  const id = d - bevel * 2;
  const middle = add(0, 0, 0, [0, 1, 0], white, 0.5, 0.5);
  const top = inner.map((p) => add(p.x, 0, p.z, [0, 1, 0], white, (p.x + iw / 2) / iw, (id / 2 - p.z) / id));
  for (let i = 0; i < count; i++) index.push(middle, top[(i + 1) % count], top[i]);
  const topCount = index.length;

  const ring = (list, y, up, colour) => list.map((p) => {
    const len = Math.hypot(1, up);
    return add(p.x, y, p.z, [p.nx / len, up / len, p.nz / len], colour);
  });
  const band = (upper, lower) => {
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      index.push(upper[i], upper[j], lower[j], upper[i], lower[j], lower[i]);
    }
  };
  const lipColour = new THREE.Color(lip);
  const soilColour = new THREE.Color(soil);
  const lipDepth = Math.max(bevel + 0.004, height * lipShare);
  if (bevel > 0) {
    const bright = lipColour.clone().multiplyScalar(1.22);
    band(ring(inner, 0, 1, bright), ring(outer, -bevel, 1, lipColour));
  }
  band(ring(outer, -bevel, 0, lipColour), ring(outer, -lipDepth, 0, lipColour.clone().multiplyScalar(0.86)));
  band(ring(outer, -lipDepth, 0, soilColour), ring(outer, -height, 0, soilColour.clone().multiplyScalar(0.72)));

  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.addGroup(0, topCount, 0);
  geometry.addGroup(topCount, index.length - topCount, 1);
  return geometry;
}

/** The walls facing the camera are full, the sides 0.80, the back 0.66 (DESIGN 3.1), also while a tile turns. */
function sideMaterial() {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      vec3 facing = normalize(mat3(modelMatrix) * normal);
      vColor.rgb *= facing.y > 0.5 ? 1.0
        : facing.z >= 0.0 ? mix(0.80, 1.0, min(facing.z, 1.0)) : mix(0.80, 0.66, min(-facing.z, 1.0));`);
  };
  return material;
}

const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);   // one unit, lying on the board

/** A flat picture lying on the board, drawn over the blocks in its render order. */
function decal(map, w, h, order, { color = 0xffffff, opacity = 1, depth = false } = {}) {
  const material = new THREE.MeshBasicMaterial({
    map, color, opacity, transparent: true, depthWrite: false, depthTest: depth,
  });
  const mesh = new THREE.Mesh(flat, material);
  mesh.scale.set(w, 1, h);
  mesh.renderOrder = order;
  return mesh;
}

// ---------------------------------------------------------------- the golden trail

const TRAIL_VERTEX = `
  attribute float aAlpha;
  attribute float aDist;
  attribute float aSide;
  varying float vAlpha;
  varying float vDist;
  varying float vSide;
  void main() {
    vAlpha = aAlpha;
    vDist = aDist;
    vSide = aSide;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const TRAIL_FRAGMENT = `
  uniform vec3 uColor;
  uniform vec3 uSeam;
  uniform float uOpacity;
  uniform float uFade;
  uniform float uFrom;
  uniform float uShown;
  uniform float uBand;
  uniform float uSteps;       // tiles of the trail
  uniform float uStartEdge;   // where the start pad ends, on the path
  uniform float uEndEdge;     // where the tree's pad begins, on the path
  uniform float uWon;
  varying float vAlpha;
  varying float vDist;
  varying float vSide;
  void main() {
    if (vDist > uShown || vDist < uFrom) discard;
    // between the tiles the dark tray shows through: there the line is nearly solid, in the colour gold has over sand
    float whole = floor(vDist + 0.5);
    bool seam = (whole >= 0.0 && whole <= uSteps && abs(vDist - whole) < 0.035)
      || (vDist > uStartEdge && vDist < 0.035)
      || (uWon > 0.5 && vDist > uSteps - 0.035 && vDist < uEndEdge);
    vec3 colour = seam ? uSeam : uColor;
    float alpha = seam ? 0.95 : uOpacity;
    colour = mix(colour, vec3(1.0, 0.945, 0.722), 0.35 * (1.0 - smoothstep(0.02, 0.03, abs(vSide))));   // light
    alpha *= clamp((vDist + 0.5) / min(0.3, uStartEdge + 0.5), 0.0, 1.0);   // the ends fade
    if (uWon > 0.5) alpha *= clamp((uSteps + 0.5 - vDist) / 0.3, 0.0, 1.0);
    float band = 1.0 - smoothstep(0.05, 0.75, abs(vDist - uBand));
    colour = mix(colour, vec3(1.0, 0.99, 0.94), band);
    gl_FragColor = vec4(colour, vAlpha * mix(alpha, 1.0, band) * uFade);
  }`;

const trailMaterial = () => new THREE.ShaderMaterial({
  uniforms: {
    uColor: { value: new THREE.Color(0xffc928) },
    uSeam: { value: new THREE.Color(0xf5c94b) },
    uOpacity: { value: 0.68 },
    uFade: { value: 1 },
    uFrom: { value: -1 },
    uShown: { value: -0.5 },
    uBand: { value: -10 },
    uSteps: { value: 0 },
    uStartEdge: { value: 0 },
    uEndEdge: { value: 0 },
    uWon: { value: 0 },
  },
  vertexShader: TRAIL_VERTEX,
  fragmentShader: TRAIL_FRAGMENT,
  transparent: true,
  depthTest: false,
  depthWrite: false,
  side: THREE.DoubleSide,
});

/**
 * The line of the trail in board space, parametrised by steps: -0.5 at the middle of the start pad, k at the entry of
 * the k-th tile, k + 1 at its exit, and n + 0.5 at the middle of the tree pad.
 */
export function trailPath({ start, end, kinds, tops, startX = -3, goalX = 3 }, steps, won) {
  const points = [];
  const over = [];   // over[k]: the piece from point k to k + 1 runs over a bridge
  const push = (x, y, z, d, onTop = false) => {
    const last = points[points.length - 1];
    if (last && Math.abs(last.x - x) < 1e-6 && Math.abs(last.z - z) < 1e-6 && Math.abs(last.y - y) < 1e-6) return;
    if (last) over.push(onTop);
    points.push({ x, y, z, d });
  };
  const lift = 0.012;
  const startZ = place(0, start).z;
  push(startX, PAD_TOP + lift, startZ, -0.5);
  push(-2.75, PAD_TOP + lift, startZ, -0.25);
  const firstTop = tops[start * COLS] + lift;
  push(-2.5, firstTop, startZ, 0);
  steps.forEach(({ i, from, to }, k) => {
    const { x, z } = placeOf(i);
    const y = tops[i] + lift;
    const a = EDGE[from];
    const b = EDGE[to];
    const onTop = kinds[i] === 'X' && Boolean(from & (LEFT | RIGHT));
    push(x + a[0], y, z + a[1], k, onTop);
    if (a[0] === -b[0] && a[1] === -b[1]) {   // straight across
      for (let s = 1; s <= 4; s++) push(x + a[0] * (1 - s / 2), y, z + a[1] * (1 - s / 2), k + s / 4, onTop);
    } else {                                   // a quarter circle about the corner between the two sides
      const cx = x + a[0] + b[0];
      const cz = z + a[1] + b[1];
      const from0 = Math.atan2(z + a[1] - cz, x + a[0] - cx);
      let turn = Math.atan2(z + b[1] - cz, x + b[0] - cx) - from0;
      if (turn > Math.PI) turn -= Math.PI * 2;
      if (turn < -Math.PI) turn += Math.PI * 2;
      for (let s = 1; s <= 8; s++) {
        const a1 = from0 + (turn * s) / 8;
        push(cx + 0.5 * Math.cos(a1), y, cz + 0.5 * Math.sin(a1), k + s / 8, onTop);
      }
    }
  });
  if (won) {
    const n = steps.length;
    const endZ = place(0, end).z;
    push(2.75, PAD_TOP + lift, endZ, n + 0.25);
    push(goalX, PAD_TOP + lift, endZ, n + 0.5);
  }
  return { points, over };
}

/** The point and heading of a path at d steps. */
export function alongPath({ points }, d) {
  if (!points.length) return { x: 0, y: 0, z: 0, dx: 1, dz: 0 };
  let k = 0;
  while (k < points.length - 2 && points[k + 1].d < d) k++;
  const a = points[k];
  const b = points[Math.min(k + 1, points.length - 1)];
  const t = b.d > a.d ? Math.min(1, Math.max(0, (d - a.d) / (b.d - a.d))) : 0;
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    dx: (b.x - a.x) / len,
    dz: (b.z - a.z) / len,
  };
}

function ribbon({ points, over }) {
  const OFFSETS = [-0.165, -0.095, 0.095, 0.165];
  const ALPHAS = [0, 1, 1, 0];
  const direction = (k) => {   // of the piece from point k to the next, or null when it has no length on the board
    const a = points[k];
    const b = points[k + 1];
    if (!a || !b) return null;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    return len > 1e-4 ? [(b.x - a.x) / len, (b.z - a.z) / len] : null;
  };
  const positions = [];
  const alphas = [];
  const dists = [];
  const sides = [];
  points.forEach((p, k) => {
    const before = direction(k - 1) || direction(k - 2) || direction(k);
    const after = direction(k) || direction(k + 1) || before;
    let tx = before[0] + after[0];
    let tz = before[1] + after[1];
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    OFFSETS.forEach((o, j) => {
      positions.push(p.x - tz * o, p.y, p.z + tx * o);
      alphas.push(ALPHAS[j]);
      dists.push(p.d);
      sides.push(o);
    });
  });
  const main = [];
  const above = [];
  for (let k = 0; k < points.length - 1; k++) {
    const list = over[k] ? above : main;
    for (let j = 0; j < 3; j++) {
      const a = k * 4 + j;
      const b = a + 4;
      list.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  const attributes = {
    position: new THREE.Float32BufferAttribute(positions, 3),
    aAlpha: new THREE.Float32BufferAttribute(alphas, 1),
    aDist: new THREE.Float32BufferAttribute(dists, 1),
    aSide: new THREE.Float32BufferAttribute(sides, 1),
  };
  const make = (index) => {
    const geometry = new THREE.BufferGeometry();
    for (const [name, value] of Object.entries(attributes)) geometry.setAttribute(name, value);
    geometry.setIndex(index);
    return geometry;
  };
  return { main: make(main), over: make(above), all: make([...main, ...above]) };
}

// ---------------------------------------------------------------- the view

/** Whether this browser can start WebGL at all; asked on a spare canvas so that a failure stays quiet. */
function webglWorks() {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/**
 * The board view on a canvas, or null when WebGL cannot start.
 * @param {HTMLCanvasElement} canvas
 * @param {ReturnType<import('./clock.js').createClock>} clock
 * @param {{lost: () => void}} on called when the graphics context is lost
 */
export function createView(canvas, clock, on) {
  if (!webglWorks()) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch {
    return null;
  }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    on.lost();
  });

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const board = new THREE.Group();
  board.visible = false;   // until a board is set
  scene.add(board);
  const target = new THREE.Vector3();
  const stage = { width: 1, height: 1, tile: 100, layout: 'wide', ratio: Math.min(window.devicePixelRatio || 1, 2) };
  let motion = 'full';
  let theme = null;
  const geometries = new Map();   // theme -> { full, ground, pad, tray }
  const side = sideMaterial();

  // the tray under the 5x3 tiles, and its soft shadow
  const trayTop = new THREE.MeshBasicMaterial();
  const tray = new THREE.Mesh(new THREE.BufferGeometry(), [trayTop, side]);
  tray.position.y = TRAY_TOP;
  const trayShadow = decal(shadowTexture(384, 256, 30, 26), 6, 4, -2, { opacity: 0.42, depth: true });
  trayShadow.position.set(0, TRAY_TOP - 0.115, 0.1);
  board.add(trayShadow, tray);

  // the two pads: the start, and the tree's
  const padShade = shadowTexture(160, 160, 26, 30);
  const padMaterial = new THREE.MeshBasicMaterial();
  const pads = [0, 1].map(() => {
    const block = new THREE.Mesh(new THREE.BufferGeometry(), [padMaterial, side]);
    const shade = decal(padShade, 1.34, 1.34, -1, { opacity: 0.38, depth: true });
    board.add(shade, block);
    return { block, shade };
  });

  const rings = { A: null, B: null };
  const glowMap = glowTexture();

  const tiles = Array.from({ length: COLS * ROWS }, (_, i) => {
    const group = new THREE.Group();
    const rotator = new THREE.Group();
    const cap = new THREE.MeshBasicMaterial();
    const block = new THREE.Mesh(new THREE.BufferGeometry(), [cap, side]);
    rotator.add(block);
    group.add(rotator);
    board.add(group);
    const { x, z } = placeOf(i);
    group.position.set(x, 0, z);
    return {
      i, x, z, group, rotator, block, cap, ring: null, roots: null, deck: null, glow: null,
      top: TILE_TOP, va: 0, ta: 0, lift: 0, press: 0, bob: 0, wobble: 0, rise: 0, spinning: false, lit: false,
    };
  });

  const apply = (t) => {
    t.group.position.y = t.top + t.lift + t.bob + t.rise - t.press * 0.05;
    t.group.scale.setScalar(1 - t.press * 0.03);
    t.rotator.rotation.y = -(t.va + t.wobble) * (Math.PI / 2);
  };

  // the trail: the drawn part, the fading lost part, and the mark at its head
  const gold = trailMaterial();
  const goldMain = new THREE.Mesh(new THREE.BufferGeometry(), gold);
  const goldOver = new THREE.Mesh(new THREE.BufferGeometry(), gold);
  goldMain.renderOrder = 3;
  goldOver.renderOrder = 7.5;
  goldMain.visible = goldOver.visible = false;
  const fading = trailMaterial();
  const ghost = new THREE.Mesh(new THREE.BufferGeometry(), fading);
  ghost.renderOrder = 3.1;
  ghost.visible = false;
  for (const mesh of [goldMain, goldOver, ghost]) {
    mesh.frustumCulled = false;
    board.add(mesh);
  }
  const paw = decal(pawTexture(), 0.25, 0.25, 5.4);
  const spark = decal(sparkTexture(), 0.46, 0.46, 5.5);
  paw.visible = spark.visible = false;
  board.add(paw, spark);
  const teacher = decal(pawTexture(), 0.42, 0.42, 5.6);   // the paw that shows where to tap (level 1)
  teacher.visible = false;
  board.add(teacher);
  const joinMap = sparkTexture();
  const joins = Array.from({ length: 4 }, () => {   // the small sparks where two tiles fit
    const mesh = decal(joinMap, 0.22, 0.22, 5.5, { color: 0xfff6e0, opacity: 0 });
    mesh.visible = false;
    board.add(mesh);
    return mesh;
  });

  let spec = null;
  let drawn = null;   // the steps the line was last made for
  let path = { points: [], over: [] };
  let shapes = null;
  let shownListener = () => {};

  const placeHead = () => {
    const d = gold.uniforms.uShown.value;
    const growing = clock.moving('trail');
    const mark = growing ? spark : paw;
    paw.visible = spark.visible = false;
    if (!spec || spec.headless || !path.points.length) return;
    const p = alongPath(path, d);
    mark.visible = true;
    mark.position.set(p.x, p.y + 0.004, p.z);
    mark.rotation.y = Math.atan2(-p.dx, -p.dz);
  };
  const setShown = (d) => {
    gold.uniforms.uShown.value = d;
    placeHead();
    shownListener(d);
  };

  // where the pads end, on the path's d: over the gap there the line is drawn like over the gaps between the tiles
  const padEdges = (n) => {
    const a = view.startX + 0.47;   // the start pad's right edge
    const b = view.goalX - 0.47;    // the tree pad's left edge
    return {
      start: a <= -2.75 ? -0.5 + (0.25 * (a - view.startX)) / (-2.75 - view.startX) : -0.25 + (a + 2.75),
      end: n + (b <= 2.75 ? b - 2.5 : 0.25 + (0.25 * (b - 2.75)) / (view.goalX - 2.75)),
    };
  };

  const dropGhost = () => {
    clock.cancel('ghost');
    if (!ghost.visible) return;
    ghost.visible = false;
    ghost.geometry.dispose();
  };

  const applyTheme = (name) => {
    if (theme === name) return;
    theme = name;
    const colours = THEMES[name];
    if (!geometries.has(name)) {
      const { lip, soil, tray: trayColour } = colours;
      const dark = new THREE.Color(trayColour).multiplyScalar(0.75);
      geometries.set(name, {
        full: slab({ w: 0.94, radius: 0.09, height: 0.24, bevel: 0.022, lip, soil }),
        ground: slab({ w: 0.94, radius: 0.09, height: 0.1, bevel: 0.022, lip, soil, lipShare: 0.4 }),
        rooted: slab({ w: 0.94, radius: 0.09, height: 0.24, bevel: 0.022, lip: '#7A5A3C', soil }),
        pad: slab({ w: 0.94, radius: 0.16, height: 0.19, lip, soil, lipShare: 0.2 }),
        tray: slab({ w: 5.24, d: 3.24, radius: 0.16, height: 0.1, lip: trayColour, soil: dark, lipShare: 0.3 }),
      });
    }
    const geo = geometries.get(name);
    tray.geometry = geo.tray;
    trayTop.color.set(colours.tray);
    for (const { block } of pads) block.geometry = geo.pad;
    for (const material of [gold, fading]) {
      material.uniforms.uColor.value.set(colours.gold);
      material.uniforms.uSeam.value.set(colours.seam);
      material.uniforms.uOpacity.value = colours.glow;
    }
    freeOtherThemes(name);
  };

  const view = {
    get layout() { return stage.layout; },
    get startX() { return STAND.startX[stage.layout]; },
    get goalX() { return STAND.goalX[stage.layout]; },
    get tile() { return stage.tile * camera.zoom; },
    get stage() { return stage; },
    board,
    scene,

    setMotion(value) { motion = value; },

    /** Fits the board into a stage of width x height pixels; a size under 2 px is ignored. */
    resize(width, height, screen) {
      if (width < 2 || height < 2) return false;
      const f = fit(width, height, screen, stage.layout, spec && { start: spec.start, end: spec.end });
      const turned = f.layout !== stage.layout;
      Object.assign(stage, { width, height, tile: f.tile, layout: f.layout });
      renderer.setPixelRatio(stage.ratio);
      renderer.setSize(width, height, false);
      camera.left = -width / (2 * f.tile);
      camera.right = width / (2 * f.tile);
      camera.top = height / (2 * f.tile);
      camera.bottom = -height / (2 * f.tile);
      const a = (width / 2 - f.x) / f.tile;
      const b = (f.y - height / 2) / f.tile;
      target.set(a, b * SIN, -b * COS);
      camera.position.set(target.x, target.y + COS * 20, target.z + SIN * 20);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      board.rotation.y = f.layout === 'tall' ? Math.PI / 2 : 0;
      board.updateMatrixWorld(true);
      view.placePads();
      if (turned && drawn) view.setTrail(drawn.steps, drawn.won);
      clock.invalidate();
      return true;
    },

    setRatio(ratio) {
      stage.ratio = ratio;
      renderer.setPixelRatio(ratio);
      renderer.setSize(stage.width, stage.height, false);
      clock.invalidate();
    },

    render() {
      renderer.render(scene, camera);
    },

    /** Board coordinates of a world offset: world x runs right on the screen, world z down. */
    boardOffset(wx, wz) {
      return stage.layout === 'tall' ? { x: -wz, z: wx } : { x: wx, z: wz };
    },
    toWorld(x, y, z) {
      return stage.layout === 'tall' ? { x: z, y, z: -x } : { x, y, z };
    },

    /** The screen place, in CSS pixels of the stage, of a point in board space. */
    screen(x, y, z) {
      const w = view.toWorld(x, y, z);
      const k = stage.tile * camera.zoom;
      return {
        x: stage.width / 2 + (w.x - target.x) * k,
        y: stage.height / 2 - ((w.y - target.y) * SIN - (w.z - target.z) * COS) * k,
      };
    },

    /** The cell of tile i on the screen, [x, y, width, height]; the cells touch. */
    tileRect(i) {
      const { x, z } = placeOf(i);
      const p = view.screen(x, 0, z);
      const w = stage.tile * camera.zoom;
      const h = w * COS;
      return [p.x - w / 2, p.y - h / 2, w, h];
    },

    zoom(value) {
      camera.zoom = value;
      camera.updateProjectionMatrix();
      clock.invalidate();
    },

    placePads() {
      if (!spec) return;
      [[view.startX, spec.start], [view.goalX, spec.end]].forEach(([x, row], k) => {
        const { z } = place(0, row);
        pads[k].block.position.set(x, PAD_TOP, z);
        const off = view.boardOffset(0, 0.08);
        pads[k].shade.position.set(x + off.x, TRAY_TOP - 0.01, z + off.z);
      });
    },

    /**
     * A new board: kinds, angles, rooted, pair, start, end as rules.js gives them, the theme and the tile pictures.
     * `headless` leaves the trail without a mark at its head (the title).
     */
    setBoard(next) {
      applyTheme(next.theme);
      board.visible = true;
      dropGhost();
      clock.cancel('trail');
      clock.cancel('band');
      clock.cancel('sparks');
      teacher.visible = false;
      for (const mesh of joins) mesh.visible = false;
      const tops = next.kinds.map((kind, i) => (kind === '.' ? GROUND_TOP : next.rooted[i] ? ROOTED_TOP : TILE_TOP));
      spec = { ...next, tops, headless: false };
      const geo = geometries.get(theme);
      for (const t of tiles) {
        const { i } = t;
        const kind = next.kinds[i];
        for (const group of ['spin', 'lit', 'press', 'glow', 'bob', 'wobble', 'ring', 'rise']) clock.cancel(`${group}.${i}`);
        Object.assign(t, {
          top: tops[i], lift: 0, press: 0, bob: 0, wobble: 0, rise: 0, spinning: false, lit: false,
          va: kind === 'X' ? 1 : next.angles[i], ta: kind === 'X' ? 1 : next.angles[i],
        });
        t.block.geometry = kind === '.' ? geo.ground : next.rooted[i] ? geo.rooted : geo.full;
        t.cap.map = next.pictures[i];
        t.cap.color.setScalar(kind === '.' ? 0.98 : UNLIT);
        t.cap.needsUpdate = true;
        const badge = next.pair[i];
        if (badge && !t.ring) {
          rings[badge] ||= ringTexture(badge);
          t.ring = decal(rings[badge], 0.92, 0.92, 5);
          t.ring.position.y = 0.004;
          t.group.add(t.ring);
        }
        if (t.ring) {
          t.ring.visible = Boolean(badge);
          if (badge) {
            rings[badge] ||= ringTexture(badge);
            t.ring.material.map = rings[badge];
            t.ring.material.color.set(PAIR_COLOURS[badge]);
            t.ring.material.needsUpdate = true;
          }
        }
        if (next.rooted[i] && !t.roots) {
          t.roots = new THREE.Group();
          for (let k = 0; k < 2; k++) t.roots.add(decal(texture(THINGS.roots), 0.3, 0.3, 5, { color: 0xa88058 }));
          t.roots.children[1].rotation.y = Math.PI;
          t.group.add(t.roots);
        }
        if (t.roots) {
          t.roots.visible = next.rooted[i];
          // on two opposite corners the path does not reach: a corner piece at an odd angle runs near the other two
          const x = kind === 'L' && next.angles[i] % 2 === 1 ? 0.31 : -0.31;
          t.roots.children[0].position.set(x, 0.006, -0.31);
          t.roots.children[1].position.set(-x, 0.006, 0.31);
        }
        if (kind === 'X' && !t.deck) {
          t.deck = new THREE.Group();
          const shade = decal(padShade, 1.08, 0.52, 4, { opacity: 0.42 });
          shade.position.set(0, 0.008, 0.06);
          const planks = decal(texture(THINGS.bridge), 1.0, 0.4, 7);
          planks.position.set(0, 0.03, 0);
          t.deck.add(shade, planks);
          t.group.add(t.deck);
        }
        if (t.deck) t.deck.visible = kind === 'X';
        if (t.glow) t.glow.visible = false;
        apply(t);
      }
      padMaterial.map = next.padPicture;
      padMaterial.needsUpdate = true;
      view.placePads();
      path = { points: [], over: [] };
      drawn = null;
      for (const mesh of [goldMain, goldOver]) mesh.geometry.dispose();
      shapes?.all.dispose();
      shapes = null;
      goldMain.visible = goldOver.visible = false;
      gold.uniforms.uBand.value = -10;
      setShown(-0.5);
      clock.invalidate();
    },

    // -------------------------------- tiles

    /** Turns tile i by `quarters` clockwise (negative: back). @returns {Promise<boolean>} true when it came to rest. */
    spin(i, quarters, { delay = 0, ms } = {}) {
      const t = tiles[i];
      const queued = t.spinning;
      t.ta += quarters;
      const from = t.va;
      const left = t.ta - from;
      const lifted = t.lift;
      t.spinning = true;
      clock.cancel(`spin.${i}`);
      const size = Math.max(1, Math.abs(left));
      const reduced = motion === 'reduced';
      const time = reduced ? 80 : ms ?? (queued || Math.abs(quarters) > 1 ? 150 * size : 190);
      return clock.tween(time, (e, k) => {
        t.va = from + left * e;
        t.lift = reduced ? 0 : Math.max(lifted * (1 - k), 0.34 * Math.sin(Math.PI * k));
        apply(t);
      }, { delay, ease: reduced ? linear : easeBack(1.35 / size), group: `spin.${i}` }).then((done) => {
        if (!done) return false;   // a later tap took it over
        t.spinning = false;
        t.va = t.ta;
        t.lift = 0;
        apply(t);
        clock.invalidate();
        return true;
      });
    },

    /** Turns tile i back or forward to the angle given, by the short way. */
    spinTo(i, angle, ms) {
      const t = tiles[i];
      let quarters = (((angle - t.ta) % 4) + 4) % 4;
      if (quarters === 3) quarters = -1;
      return quarters ? view.spin(i, quarters, { ms }) : Promise.resolve(true);
    },

    spinning(i) {
      return i === undefined ? tiles.some((t) => t.spinning) : tiles[i].spinning;
    },

    /** The finger down on tile i, or up again. */
    press(i, down) {
      const t = tiles[i];
      const from = t.press;
      const to = down ? 1 : 0;
      if (from === to) return;
      clock.cancel(`press.${i}`);
      clock.tween(60, (e) => {
        t.press = from + (to - from) * e;
        apply(t);
      }, { group: `press.${i}` });
    },

    /** 3 degrees twice: a rooted tile or the bridge does not turn. */
    wobble(i) {
      const t = tiles[i];
      if (motion === 'reduced') return;
      clock.cancel(`wobble.${i}`);
      clock.tween(220, (e, k) => {
        t.wobble = (3 / 90) * Math.sin(k * Math.PI * 4);
        apply(t);
      }, { group: `wobble.${i}` });
    },

    /** Tile i gives a little under Michael's feet. */
    dip(i) {
      const t = tiles[i];
      clock.cancel(`bob.${i}`);
      clock.tween(120, (e, part) => {
        t.bob = -0.04 * Math.sin(Math.PI * part);
        apply(t);
      }, { group: `bob.${i}` });
    },

    /** The tiles come up from below, one column after the other; onTile(i, offset) follows each. */
    rise(gap, ms, onTile = () => {}) {
      const jobs = tiles.map((t) => {
        const set = (offset) => {
          t.rise = offset;
          apply(t);
          onTile(t.i, offset);
        };
        set(-0.5);
        return clock.tween(ms, (e) => set(-0.5 * (1 - e)), { delay: (t.i % COLS) * gap, ease: easeOut, group: `rise.${t.i}` });
      });
      clock.invalidate();
      return Promise.all(jobs);
    },

    rising() {
      return clock.moving('rise');
    },

    /** Tile i at this angle at once. */
    setAngle(i, angle) {
      const t = tiles[i];
      clock.cancel(`spin.${i}`);
      Object.assign(t, { va: angle, ta: angle, lift: 0, spinning: false });
      apply(t);
      clock.invalidate();
    },

    /** The teaching paw over tile i, `lift` above it; -1 takes it away. */
    teach(i, lift = 0) {
      teacher.visible = i >= 0 && Boolean(spec);
      if (teacher.visible) {
        const { x, z } = placeOf(i);
        const t = tiles[i];
        teacher.position.set(x, t.top + 0.02 - t.press * 0.05 + lift, z);
        const size = 0.42 * (1 + lift * 0.8);
        teacher.scale.set(size, 1, size);
        teacher.rotation.y = stage.layout === 'tall' ? -Math.PI / 2 : 0;   // toes toward the top of the screen
      }
      clock.invalidate();
    },

    /** A short spark on the seam between the tiles of each pair [i, j]. */
    sparks(pairs) {
      clock.cancel('sparks');
      for (const mesh of joins) mesh.visible = false;
      pairs.slice(0, joins.length).forEach(([i, j], k) => {
        const mesh = joins[k];
        const a = placeOf(i);
        const b = placeOf(j);
        mesh.position.set((a.x + b.x) / 2, Math.max(tiles[i].top, tiles[j].top) + 0.02, (a.z + b.z) / 2);
        mesh.visible = true;
        clock.tween(250, (e, part) => {
          mesh.material.opacity = Math.sin(Math.PI * part);
          const size = motion === 'reduced' ? 0.22 : 0.22 * (0.7 + 0.3 * part);
          mesh.scale.set(size, 1, size);
        }, { group: `sparks.${k}` }).then((done) => {
          if (!done) return;
          mesh.visible = false;
          clock.invalidate();
        });
      });
    },

    setLit(i, on, atOnce = false) {
      const t = tiles[i];
      if (t.lit === on) return;
      t.lit = on;
      const from = t.cap.color.r;
      const to = on ? 1 : UNLIT;
      clock.cancel(`lit.${i}`);
      if (atOnce) {
        t.cap.color.setScalar(to);
        clock.invalidate();
        return;
      }
      clock.tween(200, (e) => t.cap.color.setScalar(from + (to - from) * e), { group: `lit.${i}` });
    },

    /** The white glow of a hinted tile, twice. */
    glow(i) {
      const t = tiles[i];
      if (!t.glow) {
        t.glow = decal(glowMap, 1.06, 1.06, 5.2, { opacity: 0 });
        t.glow.position.y = 0.01;
        t.group.add(t.glow);
      }
      t.glow.visible = true;
      clock.cancel(`glow.${i}`);
      clock.tween(700, (e, k) => { t.glow.material.opacity = 0.9 * Math.sin(k * Math.PI * 2) ** 2; }, { group: `glow.${i}` })
        .then((done) => {
          if (!done) return;
          t.glow.visible = false;
          clock.invalidate();
        });
    },

    /** The ring of a linked tile flashes white. */
    flashRing(i) {
      const t = tiles[i];
      if (!t.ring?.visible) return;
      const colour = new THREE.Color(PAIR_COLOURS[spec.pair[i]]);
      const white = new THREE.Color(1, 1, 1);
      clock.cancel(`ring.${i}`);
      clock.tween(150, (e, k) => t.ring.material.color.copy(colour).lerp(white, Math.sin(Math.PI * k)), { group: `ring.${i}` });
    },

    /** The tiles of the trail hop in a wave, in the order given. */
    wave(list) {
      list.forEach((i, k) => {
        const t = tiles[i];
        clock.cancel(`bob.${i}`);
        clock.tween(260, (e, part) => {
          t.bob = 0.06 * Math.sin(Math.PI * part);
          apply(t);
        }, { delay: k * 24, group: `bob.${i}` });
      });
    },

    // -------------------------------- the trail

    onShown(listener) { shownListener = listener; },
    get shown() { return gold.uniforms.uShown.value; },
    get path() { return path; },
    get tops() { return spec ? spec.tops : []; },

    /**
     * Draws the line for these steps, keeping what is shown of it. Steps after `keep` that were shown fade away.
     */
    setTrail(steps, won, keep = Infinity) {
      const oldShown = gold.uniforms.uShown.value;
      const oldShapes = shapes;
      const marks = ['uSteps', 'uStartEdge', 'uEndEdge', 'uWon'];
      const old = marks.map((name) => gold.uniforms[name].value);
      clock.cancel('trail');
      dropGhost();
      drawn = { steps, won };
      path = trailPath({ ...spec, startX: view.startX, goalX: view.goalX }, steps, won);
      const edges = padEdges(steps.length);
      [steps.length, edges.start, edges.end, won ? 1 : 0].forEach((v, k) => { gold.uniforms[marks[k]].value = v; });
      shapes = ribbon(path);
      goldMain.geometry.dispose();
      goldOver.geometry.dispose();
      goldMain.geometry = shapes.main;
      goldOver.geometry = shapes.over;
      goldMain.visible = goldOver.visible = true;
      if (oldShapes && oldShown > keep + 0.01 && !clock.instant) {
        ghost.geometry = oldShapes.all;
        ghost.visible = true;
        marks.forEach((name, k) => { fading.uniforms[name].value = old[k]; });
        fading.uniforms.uFrom.value = keep;
        fading.uniforms.uShown.value = oldShown;
        fading.uniforms.uFade.value = 1;
        clock.tween(180, (e) => { fading.uniforms.uFade.value = 1 - e; }, { group: 'ghost' }).then((done) => {
          if (done) dropGhost();
          clock.invalidate();
        });
      } else oldShapes?.all.dispose();
      setShown(Math.min(oldShown, keep));
      clock.invalidate();
    },

    /** Lets the line run on to d steps. @returns {Promise<boolean>} */
    grow(d, msPerStep = 60) {
      const from = gold.uniforms.uShown.value;
      clock.cancel('trail');
      if (d <= from + 1e-6) {
        setShown(d);
        clock.invalidate();
        return Promise.resolve(true);
      }
      return clock.tween((d - from) * msPerStep, (e) => setShown(from + (d - from) * e), { group: 'trail' })
        .then((done) => {
          if (done) setShown(d);
          clock.invalidate();
          return done;
        });
    },

    /** Stops the line where it is, or shows it to d at once. */
    showTo(d) {
      clock.cancel('trail');
      setShown(d);
      clock.invalidate();
    },

    /** No mark at the head (the title and the win). */
    headless(value) {
      if (spec) spec.headless = value;
      placeHead();
      clock.invalidate();
    },

    /** A white light runs along the whole line. */
    band(ms) {
      const end = path.points.length ? path.points[path.points.length - 1].d : 0;
      clock.cancel('band');
      return clock.tween(ms, (e) => { gold.uniforms.uBand.value = -0.8 + (end + 1.6) * e; }, { group: 'band', ease: easeOut })
        .then(() => {
          gold.uniforms.uBand.value = -10;
          clock.invalidate();
        });
    },

    moving(group) {
      return clock.moving(group);
    },
  };
  return view;
}
