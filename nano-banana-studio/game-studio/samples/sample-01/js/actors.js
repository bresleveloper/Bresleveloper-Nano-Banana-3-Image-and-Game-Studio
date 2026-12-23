// actors.js — who and what stands on the board: Michael and how he moves, his tree, the acorns, the falling nuts, the
// leaves and blades of every puff, and their soft shadows (DESIGN 3.3 and 3.9). Positions are board coordinates of
// view.js; sprites stand with their foot on the spot.
import * as THREE from 'three';
import { MICHAEL, THINGS, THEMES, texture, blobTexture, leafTexture, bladeTexture, autumnTree } from './art.js';
import { place, placeOf, alongPath, PAD_TOP, STAND } from './view.js';

// all five pictures of Michael share one pixel scale: the sitting one is 512 px high
const MICHAEL_UNIT = { wide: STAND.michael.wide / 512, tall: STAND.michael.tall / 512 };
const TREE_HEIGHT = STAND.tree;
const ACORN_HEIGHT = 0.42;
const NUT_SIZES = [0.3, 0.22, 0.26, 0.2, 0.28, 0.24, 0.21, 0.27, 0.23];
// three of the nuts roll off the pad onto the grass: where they come to rest, right and down of the pad's middle
const ROLLERS = { 0: [0.78, 0.32], 2: [0.97, 0.12], 4: [0.77, 0.02] };
const GRASS = -0.22;
const BITS = 48;
const LEAN = (4 * Math.PI) / 180;
const EDGE = { 1: [0, -0.5], 2: [0.5, 0], 4: [0, 0.5], 8: [-0.5, 0] };

export function createActors(view, clock) {
  const blob = blobTexture();
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mirrors = new Map();
  const mirrored = (map) => {
    let m = mirrors.get(map);
    if (!m) {
      m = map.clone();
      m.repeat.set(-1, 1);
      m.offset.set(1, 0);
      m.needsUpdate = true;
      mirrors.set(map, m);
    }
    return m;
  };
  const setMap = (material, map) => {
    if (material.map === map) return;
    const first = !material.map;
    material.map = map;
    if (first) material.needsUpdate = true;
  };

  function sprite(order) {
    const material = new THREE.SpriteMaterial({ alphaTest: 16 / 255, depthTest: false, depthWrite: false, transparent: true });
    const s = new THREE.Sprite(material);
    s.center.set(0.5, 0);
    s.renderOrder = order;
    s.visible = false;
    view.board.add(s);
    return s;
  }
  // the shadow lies on the ground in world space, so it stays level on a turned board
  function shade() {
    const material = new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthTest: false, depthWrite: false, opacity: 0.28 });
    const mesh = new THREE.Mesh(flat, material);
    mesh.renderOrder = 4;
    mesh.visible = false;
    view.scene.add(mesh);
    return mesh;
  }
  const lay = (mesh, x, y, z, width, depth, opacity = 0.28) => {
    const p = view.toWorld(x, y, z);
    mesh.position.set(p.x, p.y + 0.005, p.z);
    mesh.scale.set(width, 1, depth);
    mesh.material.opacity = opacity;
    mesh.visible = true;
  };

  let start = 0;
  let end = 0;
  let theme = 'morning';
  let tint = 0xffffff;
  let calm = false;   // reduced motion: no hops, idle moves or puffs
  let few = false;    // a slow machine: half the puffs

  // ---------------------------------------------------------------- where things stand

  const spot = {
    start() {
      // tall: he sits at the near end of his pad, below the grid, so that he covers no tile
      const off = view.boardOffset(-0.05, view.layout === 'tall' ? 0.43 : 0.08);
      return { x: view.startX + off.x, y: PAD_TOP, z: place(0, start).z + off.z };
    },
    goal() {   // in front of the tree, a little to the left
      const off = view.boardOffset(-0.38, 0.24);
      return { x: view.goalX + off.x, y: PAD_TOP, z: place(0, end).z + off.z };
    },
    tree() {
      const off = view.layout === 'tall' ? { x: 0, z: 0 } : view.boardOffset(STAND.treeShift, -0.05);
      return { x: view.goalX + off.x, y: PAD_TOP, z: place(0, end).z + off.z };
    },
  };

  // ---------------------------------------------------------------- Michael

  const michael = {
    sprite: sprite(8),
    shade: shade(),
    pose: 'sit',
    facing: 1,
    at: 'start',
    x: 0, y: PAD_TOP, z: 0, hop: 0, sx: 1, sy: 1, lean: 0, flip: 0, under: false,
  };

  function drawMichael() {
    const m = michael;
    const map = texture(MICHAEL[m.pose]) || texture(MICHAEL.sit);
    if (!map) return;
    const unit = MICHAEL_UNIT[view.layout];
    const w = map.image.width * unit * m.sx;
    const h = map.image.height * unit * m.sy;
    setMap(m.sprite.material, m.facing < 0 ? mirrored(map) : map);
    m.sprite.material.color.set(tint);
    // a flip turns him about his middle, everything else about his feet (world height h is h / 2 on the screen)
    m.sprite.center.set(0.5, m.flip ? 0.5 : 0);
    m.sprite.material.rotation = m.lean + m.flip;
    m.sprite.scale.set(w, h, 1);
    m.sprite.position.set(m.x, m.y + m.hop + (m.flip ? h : 0), m.z);
    // under the bridge's planks on the way below, over them on the way across
    m.sprite.renderOrder = m.under ? 6.5 : m.at === 'goal' ? 9.5 : 8;
    m.sprite.visible = true;
    const spread = Math.max(0.45, 1 - m.hop * 1.4);
    lay(m.shade, m.x, m.y, m.z, Math.min(w, 1.3) * 0.7 * spread, Math.min(w, 1.3) * 0.3 * spread, 0.3 * spread);
  }

  /** A move of Michael while he waits or answers; a new one of the same kind takes over. */
  function move(kind, ms, draw) {
    const group = `actors.michael.${kind}`;
    clock.cancel(group);
    return clock.tween(ms, (e, part) => {
      draw(part);
      drawMichael();
    }, { group });
  }

  // ---------------------------------------------------------------- the tree

  const tree = { sprite: sprite(9), shade: shade(), sway: 0 };

  function drawTree() {
    const map = theme === 'autumn' ? autumnTree() : texture(THINGS.tree);
    if (!map) return;
    const h = TREE_HEIGHT[view.layout];
    const w = (map.image.width / map.image.height) * h;
    const at = spot.tree();
    setMap(tree.sprite.material, map);
    tree.sprite.material.color.set(tint);
    tree.sprite.material.rotation = tree.sway;
    tree.sprite.scale.set(w, h, 1);
    tree.sprite.position.set(at.x, at.y - 0.03, at.z);
    tree.sprite.visible = true;
    lay(tree.shade, at.x, at.y, at.z, w * 0.62, w * 0.24);
  }

  // ---------------------------------------------------------------- acorns

  let acorns = [];   // { i, sprite, shade, got, joined, hop, rise, scale }
  const spares = [];

  function drawAcorn(a) {
    const map = texture(THINGS.acorn);
    if (!map) return;
    const h = ACORN_HEIGHT * a.scale;
    const w = (map.image.width / map.image.height) * h;
    const { x, z } = placeOf(a.i);
    const off = view.boardOffset(0, 0.14);
    const y = (view.tops[a.i] ?? 0) + a.rise;
    setMap(a.sprite.material, map);
    a.sprite.material.color.set(tint);
    if (!a.joined) a.sprite.material.color.multiplyScalar(0xb8 / 255);
    a.sprite.scale.set(w, h, 1);
    a.sprite.position.set(x + off.x, y + a.hop, z + off.z);
    a.sprite.visible = !a.got;
    lay(a.shade, x + off.x, y, z + off.z, w * 0.85, w * 0.36, 0.32);
    a.shade.visible = !a.got;
  }

  // ---------------------------------------------------------------- nuts: nine that fall at the win, and a toy one

  const nut = (size) => {
    const n = { sprite: sprite(10), shade: shade(), size, x: 0, y: 0, z: 0, ground: PAD_TOP, spin: 0 };
    n.sprite.center.set(0.5, 0.5);   // they turn as they fall
    return n;
  };
  const nuts = NUT_SIZES.map(nut);
  const toy = nut(0.26);
  const hideNut = (n) => { n.sprite.visible = n.shade.visible = false; };

  function drawNut(n) {
    const map = texture(THINGS.hazelnut);
    if (!map) return;
    setMap(n.sprite.material, map);
    n.sprite.material.color.set(tint);
    n.sprite.material.rotation = n.spin;
    n.sprite.scale.set(n.size, n.size * (map.image.height / map.image.width), 1);
    n.sprite.position.set(n.x, n.y + n.size, n.z);
    n.sprite.visible = true;
    lay(n.shade, n.x, n.ground, n.z, n.size * 0.95, n.size * 0.42, 0.3);
  }

  /** The height of a nut falling from `high` above `floor`, t ms after it let go: down in 396, one bounce to 612. */
  const falling = (t, floor, high) => {
    if (t < 396) return floor + high * (1 - (t / 396) ** 2);
    if (t < 612) return floor + 0.2 * Math.sin((Math.PI * (t - 396)) / 216);
    return floor;
  };
  const between = (a, b, k) => a + (b - a) * k;

  // ---------------------------------------------------------------- leaves and blades: one pool for every puff

  const leaf = leafTexture();
  const blade = bladeTexture();
  const bits = Array.from({ length: BITS }, () => {
    const s = sprite(11);
    s.center.set(0.5, 0.5);
    return { sprite: s, burst: 0 };
  });
  let nextBit = 0;
  let bursts = 0;
  const hideBits = () => {
    for (const bit of bits) {
      bit.burst = 0;
      bit.sprite.visible = false;
    }
  };

  /**
   * Throws `count` bits for ms milliseconds. make(k) gives each: a board place `at`, a screen offset sx, sy from it, a
   * screen speed vx, vy per second, gravity g, rot and spin, size, colour and map.
   */
  function burst(count, ms, order, fade, make) {
    if (calm || clock.instant) return;
    const id = ++bursts;
    const mine = [];
    for (let k = 0; k < count; k++) {
      const bit = bits[nextBit];
      nextBit = (nextBit + 1) % bits.length;
      bit.burst = id;
      const p = make(k);
      const s = bit.sprite;
      s.visible = false;
      setMap(s.material, p.map);
      s.material.color.set(p.colour);
      s.renderOrder = order;
      s.scale.set(p.size, p.size, 1);
      mine.push([bit, p]);
    }
    clock.tween(ms, (e, part) => {
      const t = (part * ms) / 1000;
      for (const [bit, p] of mine) {
        if (bit.burst !== id) continue;
        const across = view.boardOffset(p.sx + p.vx * t, 0);
        const up = p.sy + p.vy * t - (p.g * t * t) / 2;
        const s = bit.sprite;
        s.position.set(p.at.x + across.x, p.at.y + 2 * up, p.at.z + across.z);   // a world unit up is half a unit on screen
        s.material.rotation = p.rot + p.spin * t;
        s.material.opacity = Math.min(1, ((1 - part) * ms) / fade);
        s.visible = true;
      }
    }, { group: `actors.bits.${id}` }).then(() => {
      for (const [bit] of mine) if (bit.burst === id) bit.sprite.visible = false;
      clock.invalidate();
    });
  }

  const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
  const leafColour = (k) => THEMES[theme].leaves[k % 2];
  const bit = (at, sx, sy, vx, vy, g, size, k, map = leaf) => (
    { at, sx, sy, vx, vy, g, size, map, colour: leafColour(k), rot: rnd(0, 6.3), spin: rnd(-7, 7) });
  const amount = (n) => (few ? Math.ceil(n / 2) : n);

  // ---------------------------------------------------------------- moves

  const drawAll = () => {
    drawMichael();
    drawTree();
    acorns.forEach(drawAcorn);
    clock.invalidate();
  };

  const actors = {
    michael,

    setMotion(motion) { calm = motion !== 'full'; },
    setLow() { few = true; },

    /** Stands everyone where a new board wants them: Michael sitting on the start pad. */
    setBoard(next) {
      clock.cancel('actors');
      start = next.start;
      end = next.end;
      theme = next.theme;
      tint = new THREE.Color(THEMES[next.theme].tint).getHex();
      for (const a of acorns) {
        a.sprite.visible = a.shade.visible = false;
        spares.push(a);
      }
      acorns = next.acorns.map((i) => {
        const a = spares.pop() || { sprite: sprite(6), shade: shade() };
        return Object.assign(a, { i, got: false, joined: false, hop: 0, rise: 0, scale: 1 });
      });
      for (const n of [...nuts, toy]) hideNut(n);
      hideBits();
      tree.sway = 0;
      actors.sit('start');
      drawAll();
    },

    /** Michael sits at 'start' or 'goal'. */
    sit(at, pose = 'sit') {
      clock.cancel('actors.michael');
      const where = at === 'goal' ? spot.goal() : spot.start();
      Object.assign(michael, { at, pose, facing: 1, ...where, hop: 0, sx: 1, sy: 1, lean: 0, flip: 0, under: false });
      drawMichael();
      clock.invalidate();
    },

    pose(name) {
      michael.pose = name;
      drawMichael();
      clock.invalidate();
    },

    /** After a resize: the layout decides the places and sizes. */
    relayout() {
      if (michael.at === 'start' || michael.at === 'goal') Object.assign(michael, michael.at === 'goal' ? spot.goal() : spot.start());
      drawAll();
    },

    // -------------------------------- Michael answers

    /** He leans 4 degrees toward tile i, as when it turns or a hint names it. */
    leanTo(i, ms = 250) {
      if (calm || michael.at !== 'start') return;
      const { x, z } = placeOf(i);
      const right = view.screen(x, 0, z).x >= view.screen(michael.x, michael.y, michael.z).x;
      const to = right ? -LEAN : LEAN;   // a positive turn tips him to the left
      move('lean', ms, (part) => { michael.lean = to * Math.sin(Math.PI * part); });
    },

    /** The trail grew: one hop, a higher one and the 'eager' picture once half of it is there. */
    grew(eager) {
      if (michael.at !== 'start') return;
      actors.pose(eager ? 'eager' : 'sit');
      if (!calm) actors.hop(eager ? 0.22 : 0.12, eager ? 320 : 240);
    },

    /** The trail broke: he sits down, a little squashed. Never sadder than that. */
    broke() {
      if (michael.at !== 'start') return;
      actors.pose('sit');
      if (calm) return;
      move('squash', 300, (part) => {
        michael.sy = 1 - 0.06 * Math.sin(Math.PI * part);
        michael.sx = 1 + 0.03 * Math.sin(Math.PI * part);
      });
    },

    /** A waiting move: 0 a breath, 1 a sway to his tail's side, 2 a look at the tree. */
    idle(kind) {
      if (calm || michael.at !== 'start' || clock.moving('actors.michael')) return;
      if (kind === 0) move('breath', 500, (part) => { michael.sy = 1 + 0.03 * Math.sin(Math.PI * part); });
      else if (kind === 1) move('lean', 420, (part) => { michael.lean = 0.75 * LEAN * Math.sin(Math.PI * part); });
      else actors.hop(0.06, 220);
    },

    /** A tap on him: a hop, or a full flip. */
    tapped(flip) {
      if (calm) return;
      clock.cancel('actors.michael');
      Object.assign(michael, { flip: 0, lean: 0, sx: 1, sy: 1, hop: 0 });
      if (!flip) {
        actors.hop(0.25, 320);
        return;
      }
      move('flip', 450, (part) => {
        michael.flip = part < 1 ? michael.facing * 2 * Math.PI * part : 0;
        michael.hop = 0.35 * Math.sin(Math.PI * part);
      });
    },

    /** The wind startles him: a hop back, then he looks at the tiles that turned. */
    startle() {
      if (calm) return;
      const back = view.boardOffset(-0.18, 0);
      const { x, z } = michael;
      move('startle', 360, (part) => {   // its own kind: a plain hop must not stop it half way, off his spot
        const k = Math.sin(Math.PI * part);
        michael.x = x + back.x * k;
        michael.z = z + back.z * k;
        michael.hop = 0.14 * k;
      }).then((done) => { if (done) actors.leanTo(7, 420); });
    },

    // -------------------------------- the win

    /** A crouch before the run. */
    crouch(ms) {
      clock.cancel('actors.michael');
      Object.assign(michael, { lean: 0, flip: 0, hop: 0 });
      return clock.tween(ms, (e) => {
        michael.sy = 1 - 0.15 * Math.sin(Math.PI * 0.5 * e);
        michael.sx = 1 + (1 - michael.sy) * 0.6;
        drawMichael();
      }, { group: 'actors.michael.crouch' });
    },

    /**
     * Michael runs along the trail path, from the start pad to the edge of the tree pad, one hop a tile. `steps` are the
     * trail's steps; onTile(k) is called as he lands in the middle of the k-th tile; under(k) says that he passes below a
     * bridge there.
     */
    run(path, steps, { msPerStep = 200, hops = true, onTile, under }) {
      clock.cancel('actors.michael');
      const from = -0.5;
      const to = steps.length + 0.03;
      const total = (to - from) * msPerStep;
      const at = spot.start();
      const off = { x: at.x - view.startX, z: at.z - place(0, start).z };
      let passed = 0;
      Object.assign(michael, { sx: 1, sy: 1, flip: 0, hop: 0 });
      return clock.tween(total, (e) => {
        const d = from + (to - from) * e;
        const p = alongPath(path, d);
        const near = Math.max(0, 1 - (d + 0.5) * 2);
        michael.x = p.x + off.x * near;
        michael.y = p.y - 0.012;
        michael.z = p.z + off.z * near;
        michael.pose = (((d + 0.5) % 1) + 1) % 1 < 0.5 ? 'run-a' : 'run-b';
        michael.hop = hops ? 0.16 * Math.abs(Math.cos(Math.PI * d)) : 0;
        const screenX = view.layout === 'tall' ? p.dz : p.dx;
        if (screenX > 0.25) michael.facing = 1;
        else if (screenX < -0.25) michael.facing = -1;
        // lean into a corner: the top goes toward the middle of the curve
        const k = Math.floor(d);
        const step = steps[k];
        michael.lean = 0;
        michael.under = Boolean(step && under?.(k)) && d - k > 0.2 && d - k < 0.8;
        if (hops && step) {
          const a = EDGE[step.from];
          const b = EDGE[step.to];
          if (a[0] !== -b[0] || a[1] !== -b[1]) {
            const { x, z } = placeOf(step.i);
            const centre = view.toWorld(x + a[0] + b[0], 0, z + a[1] + b[1]);
            const here = view.toWorld(michael.x, 0, michael.z);
            michael.lean = (centre.x < here.x ? 1 : -1) * ((8 * Math.PI) / 180) * Math.sin(Math.PI * (d - k));
          }
        }
        michael.at = d < 0 ? 'start' : d >= steps.length ? 'goal' : steps[Math.floor(d)].i;
        while (passed < steps.length && d >= passed + 0.5) onTile(passed++);
        drawMichael();
      }, { group: 'actors.michael.run' });
    },

    /** The jump onto the tree pad, or a slide there without a hop. */
    jump(ms, height = 0.5) {
      const from = { x: michael.x, y: michael.y, z: michael.z, hop: michael.hop };
      const to = spot.goal();
      michael.at = 'goal';
      michael.lean = 0;
      michael.under = false;
      return clock.tween(ms, (e, k) => {
        michael.x = from.x + (to.x - from.x) * e;
        michael.y = from.y + (to.y - from.y) * e;
        michael.z = from.z + (to.z - from.z) * e;
        michael.hop = from.hop * (1 - k) + height * Math.sin(Math.PI * k);
        michael.pose = k < 1 ? 'run-b' : 'cheer';
        if (view.toWorld(to.x, 0, to.z).x > view.toWorld(from.x, 0, from.z).x + 0.2) michael.facing = 1;
        drawMichael();
      }, { group: 'actors.michael.jump' });
    },

    /** Joy: he holds a nut and hops. */
    async cheer(times = 3) {
      michael.pose = 'cheer';
      michael.facing = 1;
      michael.lean = 0;
      drawMichael();
      for (let k = 0; k < times; k++) {
        const ran = await clock.tween(250, (e, part) => {
          michael.hop = 0.2 * Math.sin(Math.PI * part);
          michael.sy = 1 - 0.06 * Math.max(0, Math.cos(Math.PI * 2 * part));
          drawMichael();
        }, { group: 'actors.michael.cheer' });
        if (!ran) return;
      }
      michael.hop = 0;
      michael.sy = 1;
      drawMichael();
      clock.invalidate();
    },

    /** The tree shakes by `degrees`. */
    shake(degrees, ms) {
      clock.cancel('actors.tree');
      return clock.tween(ms, (e, k) => {
        tree.sway = ((degrees * Math.PI) / 180) * Math.sin(k * Math.PI * 6) * (1 - k);
        drawTree();
      }, { group: 'actors.tree' });
    },

    /** A tap on the tree: it shakes, and one nut drops, bounces once and is gone. A toy. */
    tapTree() {
      actors.shake(3, 300);
      clock.cancel('actors.toy');
      const at = spot.tree();
      const h = TREE_HEIGHT[view.layout];
      const side = Math.random() < 0.5 ? -1 : 1;
      const above = view.boardOffset(side * rnd(0.2, 0.5), 0.05);
      const below = view.boardOffset(side * rnd(0.3, 0.6), rnd(0.2, 0.35));
      const floor = PAD_TOP + 0.02;
      clock.tween(1100, (e, part) => {
        const t = part * 1100;
        const k = Math.min(1, t / 612);
        toy.x = between(at.x + above.x, view.goalX + below.x, k);
        toy.z = between(at.z + above.z, place(0, end).z + below.z, k);
        toy.y = falling(t, floor, h * 1.1);
        toy.spin = side * k * 4;
        drawNut(toy);
        toy.sprite.material.opacity = Math.min(1, (1100 - t) / 250);
        toy.shade.material.opacity = 0.3 * toy.sprite.material.opacity;
      }, { group: 'actors.toy' }).then(() => {
        hideNut(toy);
        clock.invalidate();
      });
    },

    /** Nine hazelnuts fall from the tree and bounce once; three of them roll on into the grass. At once when `still`. */
    dropNuts(still = false) {
      clock.cancel('actors.nuts');
      const at = spot.tree();
      const h = TREE_HEIGHT[view.layout];
      const row = place(0, end).z;
      const mirror = view.layout === 'tall' && end === 2 ? -1 : 1;   // else they would leave the screen
      const jobs = nuts.map((n, k) => {
        const side = k % 2 ? 1 : -1;
        const crown = view.boardOffset(side * (0.2 + ((k * 0.17) % 0.4)), 0.05);
        const from = { x: at.x + crown.x, z: at.z + crown.z };
        const high = h * (0.9 + ((k * 0.29) % 0.45));
        const floor = PAD_TOP + 0.02;
        const roll = ROLLERS[k];
        const beside = (right, down) => {   // right and down of the pad's middle, as the screen shows it
          const off = view.boardOffset(right, down);
          return { x: view.goalX + off.x, z: row + off.z };
        };
        const landing = roll ? beside(roll[0] * mirror * 0.4, roll[1] * 0.6 + 0.12)
          : beside(side * (0.07 + ((k * 0.137) % 0.34)), 0.14 + ((k * 0.211) % 0.29));
        const rest = roll ? beside(roll[0] * mirror, roll[1]) : landing;
        const total = roll ? 952 : 612;
        const draw = (part) => {
          const t = part * total;
          const fly = Math.min(1, t / 612);
          const rolled = roll ? Math.max(0, (t - 612) / 340) : 0;
          const eased = 1 - (1 - rolled) ** 2;
          n.x = between(between(from.x, landing.x, fly), rest.x, eased);
          n.z = between(between(from.z, landing.z, fly), rest.z, eased);
          n.y = falling(t, floor, high);
          if (rolled) n.y = between(floor, GRASS + 0.02, Math.min(1, rolled * 2.5));
          n.ground = rolled > 0.3 ? GRASS : PAD_TOP;
          n.spin = side * (fly * 4 + eased * 7);
          drawNut(n);
        };
        if (still) {
          draw(1);
          return Promise.resolve(true);
        }
        return clock.tween(total, (e, part) => draw(part), { delay: k * 55, group: 'actors.nuts' });
      });
      clock.invalidate();
      return Promise.all(jobs);
    },

    // -------------------------------- puffs

    /** A tile landed: five blades and leaves fly off its edges. */
    puff(i) {
      const { x, z } = placeOf(i);
      const at = { x, y: (view.tops[i] ?? 0) + 0.02, z };
      burst(amount(5), 320, 6.4, 150, (k) => {
        const a = (k / 5) * Math.PI * 2 + rnd(0, 0.8);
        const c = Math.cos(a);
        const s = Math.sin(a);
        return bit(at, c * 0.4, s * 0.34, c * 0.6, s * 0.4 + 0.5, 2.4, rnd(0.11, 0.16), k, k % 2 ? blade : leaf);
      });
    },

    /** A tap on the grass: a puff of leaves. */
    rustle(i) {
      const { x, z } = placeOf(i);
      const at = { x, y: (view.tops[i] ?? 0) + 0.02, z };
      burst(amount(6), 520, 6.4, 200, (k) => bit(at, rnd(-0.2, 0.2), rnd(-0.15, 0.1), rnd(-0.7, 0.7), rnd(0.5, 1.1), 2.6,
        rnd(0.14, 0.19), k));
    },

    /** Michael's landing: three blades at his feet. */
    stepPuff() {
      const at = { x: michael.x, y: michael.y, z: michael.z };
      const back = -michael.facing;
      burst(amount(3), 320, 7.9, 150, (k) => bit(at, back * 0.15 + rnd(-0.06, 0.06), 0.02, back * rnd(0.3, 0.7),
        rnd(0.4, 0.8), 2.8, rnd(0.09, 0.13), k, blade));
    },

    /** The gust: leaves fly across the board from left to right. */
    gust() {
      const tall = view.layout === 'tall';
      const at = { x: 0, y: 0.3, z: 0 };
      burst(amount(18), 1200, 11, 200, (k) => bit(at, (tall ? -2.6 : -4.4) - rnd(0, 1.6), tall ? rnd(-3, 3) : rnd(-1.4, 1.6),
        (tall ? 5 : 7) + rnd(0, 2), rnd(-0.3, 0.5), 0.6, rnd(0.17, 0.27), k));
    },

    /** Home: leaves burst from the tree's crown and fall. */
    leaves() {
      const at = spot.tree();
      const h = TREE_HEIGHT[view.layout];
      burst(amount(18), 900, 11, 250, (k) => {
        const a = rnd(0, Math.PI * 2);
        const r = 0.35 * h * Math.sqrt(Math.random());
        return bit(at, r * Math.cos(a), 0.62 * h + r * Math.sin(a), Math.cos(a) * rnd(0.5, 1.2),
          Math.sin(a) * 0.5 + rnd(0.6, 1.2), 2.4, rnd(0.15, 0.24), k);
      });
    },

    // -------------------------------- acorns

    /** The trail now passes the acorns on these tiles: they light up, with a little pop when `pop`. */
    joined(tiles, pop = false) {
      const on = new Set(tiles);
      for (const a of acorns) {
        const now = on.has(a.i);
        if (a.joined === now) continue;
        a.joined = now;
        clock.cancel(`actors.acorn.${a.i}`);
        a.scale = 1;
        if (now && pop) {
          clock.tween(220, (e, part) => {
            a.scale = 1 + 0.25 * Math.sin(Math.PI * part);
            drawAcorn(a);
          }, { group: `actors.acorn.${a.i}` });
        }
        drawAcorn(a);
      }
      clock.invalidate();
    },

    /** The tile under an acorn is this far below its place (the tiles rise at the start). */
    lift(i, offset) {
      const a = acorns.find((x) => x.i === i);
      if (!a) return;
      a.rise = offset;
      drawAcorn(a);
    },

    /** Takes the acorn on tile i off the board. @returns {{x: number, y: number}|null} its place on the screen. */
    collect(i) {
      const a = acorns.find((x) => x.i === i && !x.got);
      if (!a) return null;
      const p = view.screen(a.sprite.position.x, a.sprite.position.y + ACORN_HEIGHT / 2, a.sprite.position.z);
      a.got = true;
      drawAcorn(a);
      clock.invalidate();
      return p;
    },

    /** The acorns on these tiles hop, one after the other. */
    hopAcorns(tiles, delay = 0) {
      tiles.forEach((i, k) => {
        const a = acorns.find((x) => x.i === i);
        if (!a) return;
        clock.tween(300, (e, part) => {
          a.hop = 0.16 * Math.sin(Math.PI * part);
          drawAcorn(a);
        }, { delay: delay + k * 140, group: 'actors.acorns' });
      });
    },

    /** A small hop of Michael. */
    hop(height = 0.12, ms = 240) {
      return move('hop', ms, (part) => { michael.hop = height * Math.sin(Math.PI * part); });
    },

    /** Everything as after a finished win, at once (a skip). */
    arrived() {
      clock.cancel('actors');
      hideBits();
      hideNut(toy);
      for (const a of acorns) drawAcorn(a);
      Object.assign(michael, { at: 'goal', pose: 'cheer', facing: 1, ...spot.goal(), hop: 0, sx: 1, sy: 1, lean: 0, flip: 0 });
      tree.sway = 0;
      drawMichael();
      drawTree();
      actors.dropNuts(true);
      clock.invalidate();
    },

    /** Screen boxes [x, y, w, h] of Michael and the tree. */
    boxes() {
      const box = (s, x, y, z) => {
        if (!s.visible) return [0, 0, 0, 0];
        const foot = view.screen(x, y, z);
        const w = s.scale.x * view.tile;
        const h = s.scale.y * view.tile;
        return [foot.x - w / 2, foot.y - h, w, h];
      };
      const t = tree.sprite.position;
      return {
        michael: box(michael.sprite, michael.x, michael.y + michael.hop, michael.z),
        tree: box(tree.sprite, t.x, t.y, t.z),
      };
    },
  };
  return actors;
}
