// audio.js — every sound of Sample 01 and its music, made with Web Audio (docs/v0.2/DESIGN.md 3.10). No sound files,
// no imports, nothing of the page. A voice draws itself into any audio context, so it can also be rendered offline;
// createAudio() is the game's player, and it makes nothing until unlock(), which the game calls on a click.
//
// Chain: voice -> sfx bus (0.8) or music bus (0.16) -> master (0.7) -> compressor -> speakers.
// Every envelope: 4 ms attack, then an exponential fall to 0.0001.

const SFX_LEVEL = 0.8;
const MUSIC_LEVEL = 0.16;
const MASTER_LEVEL = 0.7;
const ATTACK = 0.004;
const SILENT = 0.0001;
const LOG_KEPT = 200;

const C6 = 1046.5;
const E6 = 1318.5;
const G6 = 1568;

/** The trail scale, steps 0 to 14 (G3 to E6) in Hz: a trail of n tiles sounds step n - 1. */
export const SCALE = Object.freeze([196, 220, 261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784, 880, C6, 1174.7, E6]);

// ---------------------------------------------------------------- what the sounds are made of

/** A gain that rises to `level` in `attack` seconds from t, has fallen to silence at t + length, and feeds `out`. */
function envelope(ctx, out, t, level, length, attack = ATTACK) {
  const node = ctx.createGain();
  node.gain.setValueAtTime(0, t);
  node.gain.linearRampToValueAtTime(level, t + attack);
  node.gain.exponentialRampToValueAtTime(SILENT, t + length);
  node.gain.setValueAtTime(0, t + length);
  node.connect(out);
  return node;
}

/** One note of an oscillator; with `to` its pitch slides there over the note. */
function tone(ctx, out, t, { type = 'sine', hz, to, level, length }) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  osc.connect(envelope(ctx, out, t, level, length));
  osc.start(t);
  osc.stop(t + length);
}

const noises = new WeakMap();   // audio context -> two seconds of white noise, the same every time

function noise(ctx) {
  let buffer = noises.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let x = 0x2545f491;
    for (let i = 0; i < data.length; i++) {   // xorshift32
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      data[i] = (x >>> 0) / 2147483648 - 1;
    }
    noises.set(ctx, buffer);
  }
  return buffer;
}

/** A burst of noise through a filter; with `to` the filter slides there. `offset` (0 to 1 s) picks the piece of noise. */
function hiss(ctx, out, t, { type, hz, to, level, length, attack, offset = 0 }) {
  const source = ctx.createBufferSource();
  source.buffer = noise(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(hz, t);
  if (to) filter.frequency.exponentialRampToValueAtTime(to, t + length);
  source.connect(filter).connect(envelope(ctx, out, t, level, length, attack));
  source.start(t, offset);
  source.stop(t + length);
}

/** A sound's random number: opts.rnd (0 to 1) when given, so that it then sounds the same each time. */
const chance = (opts) => (typeof opts.rnd === 'number' ? opts.rnd : Math.random());
/** The k-th number of a sound made of several parts, spread by golden-ratio steps from r. */
const nth = (r, k) => (r + k * 0.6180339887498949) % 1;

/** A bell: four partials, each falling on its own. */
function bell(ctx, out, t, hz) {
  for (const [times, level, fall] of [[1, 0.5, 1.6], [2, 0.2, 1.1], [2.76, 0.22, 0.7], [5.4, 0.08, 0.25]]) {
    tone(ctx, out, t, { hz: hz * times, level, length: ATTACK + fall });
  }
}

/** The squirrel's "k-k-k-k": square clicks 52 ms apart, each falling, through a band-pass; pitch varies by 8%. */
function ticking(ctx, out, t, opts, clicks) {
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1700;
  band.Q.value = 3;
  band.connect(out);
  const r = chance(opts);
  for (let k = 0; k < clicks; k++) {
    const f = 1 + 0.08 * (2 * nth(r, k) - 1);
    tone(ctx, band, t + k * 0.052, { type: 'square', hz: 1900 * f, to: 1250 * f, level: 0.12, length: 0.028 });
  }
  return (clicks - 1) * 0.052 + 0.028;
}

// ---------------------------------------------------------------- the voices

/**
 * Every sound effect: VOICES[name](ctx, out, t, opts) draws it into `out` from time t and returns its length in
 * seconds. opts.rnd (0 to 1) fixes what is random; grow takes { step, count }, pass { step }, pickup and star { n }.
 */
export const VOICES = Object.freeze({
  /** A wooden click for a turn; its pitch varies by up to 4%. */
  turn(ctx, out, t, opts = {}) {
    const f = 1 + 0.04 * (2 * chance(opts) - 1);
    tone(ctx, out, t, { type: 'triangle', hz: 420 * f, to: 260 * f, level: 0.25, length: 0.06 });
    hiss(ctx, out, t, { type: 'bandpass', hz: 2200 * f, level: 0.15, length: 0.018 });
    return 0.06;
  },

  /**
   * The trail grows: the note of its new length. opts.step is that length less one (0 to 14); when opts.count tiles
   * joined at once, the last notes of the scale up to it, three at most, 60 ms apart.
   */
  grow(ctx, out, t, opts = {}) {
    const step = Math.max(0, Math.min(SCALE.length - 1, Math.trunc(Number(opts.step) || 0)));
    const notes = Math.max(1, Math.min(3, step + 1, Math.trunc(Number(opts.count) || 1)));
    for (let k = 0; k < notes; k++) {
      const hz = SCALE[step - (notes - 1 - k)];
      tone(ctx, out, t + k * 0.06, { type: 'triangle', hz, level: 0.22, length: 0.22 });
      tone(ctx, out, t + k * 0.06, { hz: hz * 2, level: 0.22 * 0.3, length: 0.22 });
    }
    return (notes - 1) * 0.06 + 0.22;
  },

  /** The trail breaks: one low, soft note. */
  break(ctx, out, t) {
    tone(ctx, out, t, { hz: 196, to: 165, level: 0.1, length: 0.18 });
    return 0.18;
  },

  /** A dull knock: a rooted tile or the bridge. */
  knock(ctx, out, t) {
    tone(ctx, out, t, { hz: 140, to: 90, level: 0.35, length: 0.09 });
    return 0.09;
  },

  /** A rustle of leaves: a ground tile. */
  rustle(ctx, out, t, opts = {}) {
    hiss(ctx, out, t, { type: 'bandpass', hz: 900, to: 2500, level: 0.1, length: 0.18, offset: chance(opts) });
    return 0.18;
  },

  /** The gust of the wind: the same noise, long and swelling. */
  gust(ctx, out, t, opts = {}) {
    hiss(ctx, out, t, { type: 'bandpass', hz: 900, to: 2500, level: 0.1, length: 0.9, attack: 0.5, offset: chance(opts) });
    return 0.9;
  },

  /** A chime: an acorn joins the trail. */
  acorn(ctx, out, t) {
    tone(ctx, out, t, { hz: E6, level: 0.14, length: 0.16 });
    tone(ctx, out, t + 0.07, { hz: G6, level: 0.14, length: 0.16 });
    return 0.23;
  },

  /** The win: a bell on C6 and, 90 ms later, the same bell on G6 at 60%. */
  ding(ctx, out, t) {
    const softer = ctx.createGain();   // the whole second bell at 60%, so that it dies away just like the first
    softer.gain.value = 0.6;
    softer.connect(out);
    bell(ctx, out, t, C6);
    bell(ctx, softer, t + 0.09, G6);
    return 0.09 + ATTACK + 1.6;
  },

  /** Nine quick ticks of the squirrel's chatter. */
  chatter(ctx, out, t, opts = {}) {
    return ticking(ctx, out, t, opts, 9);
  },

  /** Three ticks, when he is tapped. */
  chatterShort(ctx, out, t, opts = {}) {
    return ticking(ctx, out, t, opts, 3);
  },

  /** His feet: one tick (in the run, one every 70 ms); opts.count plays that many, 70 ms apart. */
  feet(ctx, out, t, opts = {}) {
    const ticks = Math.max(1, Math.min(60, Math.trunc(Number(opts.count) || 1)));
    const r = chance(opts);
    for (let k = 0; k < ticks; k++) {
      hiss(ctx, out, t + k * 0.07, { type: 'highpass', hz: 3000, level: 0.05, length: 0.012, offset: nth(r, k) });
    }
    return (ticks - 1) * 0.07 + 0.012;
  },

  /** An acorn picked up on the run: C6, E6, G6 for opts.n 1, 2, 3. */
  pickup(ctx, out, t, opts = {}) {
    const n = Math.max(1, Math.trunc(Number(opts.n) || 1));
    tone(ctx, out, t, { type: 'triangle', hz: [C6, E6, G6][(n - 1) % 3], level: 0.2, length: 0.14 });
    return 0.14;
  },

  /** Nuts falling and bouncing: nine short knocks in about 0.6 s; opts.count: 1 plays one, for a single bounce. */
  nuts(ctx, out, t, opts = {}) {
    const knocks = Math.max(1, Math.min(9, Math.trunc(Number(opts.count) || 9)));
    const r = chance(opts);
    let last = 0;
    for (let k = 0; k < knocks; k++) {
      last = k ? k * 0.07 + 0.04 * (nth(r, k) - 0.5) : 0;
      tone(ctx, out, t + last, { hz: 500 + 400 * nth(r, k + knocks), level: 0.12, length: 0.04 });
    }
    return last + 0.04;
  },

  /** The win chord: C4 G4 C5 E5 G5, one after the other. */
  chord(ctx, out, t) {
    [261.6, 392, 523.3, 659.3, 784].forEach((hz, k) => {
      tone(ctx, out, t + k * 0.035, { type: 'triangle', hz, level: 0.12, length: 1.4 });
    });
    return 4 * 0.035 + 1.4;
  },

  /** A star lands on the card: G5, C6, E6 for opts.n 1, 2, 3, with a bell partial. */
  star(ctx, out, t, opts = {}) {
    const hz = [784, C6, E6][Math.max(1, Math.min(3, Math.trunc(Number(opts.n) || 1))) - 1];
    tone(ctx, out, t, { hz, level: 0.2, length: 0.5 });
    tone(ctx, out, t, { hz: hz * 2.76, level: 0.2 * 0.44, length: 0.5 });
    return 0.5;
  },

  /** Two tiles fit, away from the trail: a soft wooden tick. 480 Hz is near no note of the trail. */
  fit(ctx, out, t) {
    tone(ctx, out, t, { type: 'triangle', hz: 480, level: 0.1, length: 0.045 });
    return 0.045;
  },

  /** The k-th tile passed on the run, at half the loudness of grow: opts.step 0 to 14 up the trail scale. */
  pass(ctx, out, t, opts = {}) {
    const hz = SCALE[Math.max(0, Math.min(SCALE.length - 1, Math.trunc(Number(opts.step) || 0)))];
    tone(ctx, out, t, { type: 'triangle', hz, level: 0.11, length: 0.22 });
    tone(ctx, out, t, { hz: hz * 2, level: 0.11 * 0.3, length: 0.22 });
    return 0.22;
  },

  /** A button's click. */
  button(ctx, out, t) {
    tone(ctx, out, t, { hz: 660, level: 0.1, length: 0.04 });
    return 0.04;
  },
});

// ---------------------------------------------------------------- the music

// one entry for each eighth note, '-' is a rest
const MELODY = [
  'E5 - G5 - A5 G5 E5 -', 'C5 - E5 - G5 E5 C5 -', 'A4 - C5 - D5 C5 A4 -', 'D5 - - E5 D5 - - -',
  'E5 - G5 - C6 A5 G5 -', 'A5 - G5 - E5 D5 C5 -', 'A4 - C5 - E5 D5 C5 -', 'D5 - B4 - C5 - - -',
].join(' ').split(' ');
const BASS = 'C3 G3 A2 E3 F2 C3 G2 D3 C3 G3 A2 E3 F2 C3 G2 C3'.split(' ');   // beats 1 and 3 of every bar

/** 'A4' is 440 Hz; equal temperament. */
function pitch(note) {
  const semitone = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[note[0]];
  return 440 * 2 ** ((semitone + (Number(note[1]) - 4) * 12) / 12);
}

/** Seconds of one eighth: 96 beats a minute, 80 at night. */
const eighth = (night) => 60 / (night ? 80 : 96) / 2;

/** The night's tune goes through this: a low-pass at 1.8 kHz into `out`. */
function muffled(ctx, out) {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1800;
  filter.connect(out);
  return filter;
}

/** Everything that sounds on eighth `step` (0 to 63) of the tune. */
function beat(ctx, out, t, step, { night, melodyRest }) {
  const note = MELODY[step];
  if (note !== '-' && !(melodyRest && step < 32)) {   // the resting melody is silent in bars 1 to 4
    tone(ctx, out, t, { hz: pitch(note), level: 1, length: ATTACK + 0.35 });
    tone(ctx, out, t, { hz: pitch(note) * 4, level: 0.25, length: 0.06 });
  }
  if (step % 4 === 0) tone(ctx, out, t, { hz: pitch(BASS[step / 4]), level: 0.8, length: 0.5 });
  if (!night && step % 2 === 1) {   // the shaker, on every second eighth
    hiss(ctx, out, t, { type: 'highpass', hz: 6000, level: 0.06, length: 0.025, offset: nth(0, step) });
  }
}

/**
 * One round of the music, 8 bars in 4/4: a marimba melody over a soft bass, with a shaker by day; the night is slower,
 * duller and has no shaker. With melodyRest the melody rests in bars 1 to 4.
 * @returns {number} the length of the round in seconds.
 */
export function renderMusic(ctx, out, t, { night = false, melodyRest = false } = {}) {
  const into = night ? muffled(ctx, out) : out;
  MELODY.forEach((_, step) => beat(ctx, into, t + step * eighth(night), step, { night, melodyRest }));
  return MELODY.length * eighth(night);
}

// ---------------------------------------------------------------- the game's player

/**
 * The sound of the game. Nothing is made before unlock(); with mute nothing is ever made, and only the log is kept.
 *
 * The player it returns:
 * unlock() is called on a click: it makes the sound system or wakes it, and starts the music when that is on;
 * play(name, opts) plays a voice of VOICES on the effects bus;
 * setSfx(on) and setMusic(on) are the two switches, apart from each other and at once;
 * mood(theme): 'night' plays the tune the night's way from the next eighth on, any other theme the day's way;
 * dip() drops the music to 30% and keeps it there, for a win; undip() lets it come back;
 * pause() holds all sound and resume() lets it go on;
 * state() gives { context: 'none'|'suspended'|'running'|'closed', sfx, music, log }, where log is the last 200 names
 * asked for, also when muted or before there is any sound.
 *
 * @param {{mute?: boolean, sfx?: boolean, music?: boolean}} [options] sfx and music: the two switches at the start.
 */
export function createAudio({ mute = false, sfx = true, music = true } = {}) {
  const log = [];
  let sfxOn = Boolean(sfx);
  let musicOn = Boolean(music);
  let night = false;
  let paused = false;
  let ctx = null;
  let bus = null;    // { sfx, music, duck, muffle }
  let timer = null;
  let next = 0;      // the audio time of the next eighth
  let step = 0;
  let round = 0;

  const gainInto = (value, out) => {
    const node = ctx.createGain();
    node.gain.value = value;
    node.connect(out);
    return node;
  };

  const build = () => {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (ctx || mute || !Context) return;
    try {
      ctx = new Context();
    } catch {
      return;   // no sound system: the game is silent
    }
    const squash = ctx.createDynamicsCompressor();
    squash.connect(ctx.destination);
    const master = gainInto(MASTER_LEVEL, squash);
    const effects = gainInto(sfxOn ? SFX_LEVEL : 0, master);
    const tune = gainInto(musicOn ? MUSIC_LEVEL : 0, master);
    const duck = gainInto(1, tune);
    bus = { sfx: effects, music: tune, duck, muffle: muffled(ctx, duck) };
  };

  // the tune is written 100 ms ahead of the audio clock, from a timer that runs every 25 ms
  const schedule = () => {
    if (next <= ctx.currentTime) next = ctx.currentTime + 0.05;   // at the start, or after a stall: from now, no burst
    while (next < ctx.currentTime + 0.1) {
      beat(ctx, night ? bus.muffle : bus.duck, next, step, { night, melodyRest: round % 2 === 1 });
      next += eighth(night);
      step = (step + 1) % MELODY.length;
      if (step === 0) round++;
    }
  };
  const startMusic = () => {
    if (!ctx || !musicOn || paused || timer !== null) return;
    schedule();
    timer = setInterval(schedule, 25);
  };
  const stopMusic = () => {
    clearInterval(timer);
    timer = null;
  };
  const wake = () => { ctx.resume().catch(() => {}); };
  const hold = () => { ctx.suspend().catch(() => {}); };
  const fade = (param, value) => {   // there within a few hundredths of a second, without a click
    param.cancelScheduledValues(ctx.currentTime);
    param.setTargetAtTime(value, ctx.currentTime, 0.015);
  };

  // the music's own gain for a win; audio time stands still while the sound is held
  const duck = (value, timeConstant) => {
    const level = bus.duck.gain;
    const now = ctx.currentTime;
    level.cancelScheduledValues(now);
    level.setTargetAtTime(value, now, timeConstant);
  };

  return {
    unlock() {
      build();
      if (!ctx) return;
      if (paused) {
        hold();
        return;
      }
      if (ctx.state !== 'running') wake();
      startMusic();
    },

    play(name, opts) {
      log.push(String(name));
      if (log.length > LOG_KEPT) log.shift();
      if (!ctx || !sfxOn || paused || !Object.hasOwn(VOICES, name)) return;
      VOICES[name](ctx, bus.sfx, ctx.currentTime + 0.005, opts || {});
    },

    setSfx(on) {
      sfxOn = Boolean(on);
      if (ctx) fade(bus.sfx.gain, sfxOn ? SFX_LEVEL : 0);
    },

    setMusic(on) {
      musicOn = Boolean(on);
      if (!ctx) return;
      fade(bus.music.gain, musicOn ? MUSIC_LEVEL : 0);
      if (musicOn) startMusic();
      else stopMusic();
    },

    mood(theme) {
      night = theme === 'night';
    },

    dip() {
      if (ctx) duck(0.3, 0.05);
    },

    undip() {
      if (ctx) duck(1, 0.2);
    },

    pause() {
      paused = true;
      stopMusic();
      if (ctx) hold();
    },

    resume() {
      paused = false;
      if (!ctx) return;
      wake();
      startMusic();
    },

    state() {
      let context = 'none';
      if (ctx) context = ctx.state === 'running' || ctx.state === 'closed' ? ctx.state : 'suspended';
      return { context, sfx: sfxOn, music: musicOn, log: log.slice() };
    },
  };
}
