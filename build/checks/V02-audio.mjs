// V02-audio.mjs - SND 1 to 5 of docs/v0.2/ACCEPTANCE.md: every sound of Sample 01, rendered offline in headless
// Chrome (OfflineAudioContext) from S1/js/audio.js and measured: peak, end, ring, strongest pitch, ticks, length.
// Contract: docs/v0.2/PLAN.md 3.7. Expected numbers: DESIGN.md 3.10, typed in here.
//   node build/checks/V02-audio.mjs        (take the browser lock first)
// Levels are judged as they reach the compressor: through the sfx bus (0.8) or music bus (0.16) and master (0.7) of
// DESIGN 3.10. Ring and end are judged on the voice alone (gain 1). Exit code: FAIL 1, NOT RUN 2, else 0.
import { suite, serveSite, has } from './v02-lib.mjs';
import { session, SAMPLE } from './v02-game.mjs';

const IDS = {
  'SND 1': 'every sound of DESIGN 3.10 exists and, rendered offline, is neither silent nor clipped (peak 0.01 to 1.0) and ends',
  'SND 2': 'the ding\'s strongest pitch is C6 (1046.5 Hz, 2% either way) and it rings for more than a second',
  'SND 3': 'the trail notes rise over 15 steps with the listed pitches (SCALE and the grow voice)',
  'SND 4': 'the chatter is a row of nine separate ticks, 52 ms apart (the short form: three)',
  'SND 5': 'one round of the music renders, lasts 8 bars (20 s by day, 24 s at night) and is quieter than the ding',
};

const AUDIO_JS = SAMPLE + 'js/audio.js';
const VOICE_NAMES = ['turn', 'grow', 'break', 'knock', 'rustle', 'gust', 'acorn', 'ding', 'chatter', 'chatterShort', 'feet', 'pickup', 'nuts', 'chord', 'star', 'button', 'fit', 'pass'];
const OPTS = { grow: { step: 7, count: 1 }, star: { n: 1 }, pickup: { n: 1 }, pass: { step: 7 } };
/** DESIGN 3.10, the trail scale, steps 0 to 14. */
const SCALE = [196, 220, 261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784, 880, 1046.5, 1174.7, 1318.5];
const C6 = 1046.5;
const SFX = 0.8 * 0.7;
const MUSIC = 0.16 * 0.7;

/** Runs in the page: render one voice (or the music) and measure it. */
const PAGE = `
window.v02 = {
  fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const p = i + k, q = p + len / 2;
          const tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr;
          re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
          const x = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = x;
        }
      }
    }
  },
  // the strongest pitch of the whole ring, unweighted: a sound that only falls needs no window, and a window that
  // favours the middle would let the later, softer second bell of the ding pass the strike itself
  pitch(data, rate, from, to) {
    const N = 131072, re = new Float64Array(N), im = new Float64Array(N);
    const i0 = Math.floor(from * rate), L = Math.min(N, Math.floor(to * rate) - i0, data.length - i0);
    for (let i = 0; i < L; i++) re[i] = data[i0 + i];
    this.fft(re, im);
    const mag = new Float64Array(N / 2);
    let at = 2;
    for (let k = 2; k < N / 2 - 1; k++) { mag[k] = Math.hypot(re[k], im[k]); if (mag[k] > mag[at]) at = k; }
    const a = Math.log(mag[at - 1] + 1e-30), b = Math.log(mag[at] + 1e-30), c = Math.log(mag[at + 1] + 1e-30);
    return mag[at] > 0 ? (at + 0.5 * (a - c) / (a - 2 * b + c)) * rate / N : 0;
  },
  peak(data, rate, from = 0, to = 1e9) {
    let m = 0;
    for (let i = Math.floor(from * rate); i < Math.min(data.length, to * rate); i++) m = Math.max(m, Math.abs(data[i]));
    return m;
  },
  last(data, rate, over) {
    for (let i = data.length - 1; i >= 0; i--) if (Math.abs(data[i]) > over) return i / rate;
    return 0;
  },
  /** Onsets of separate ticks: the 1 ms envelope goes over a quarter of the peak after at least 8 ms under it. */
  ticks(data, rate) {
    const step = Math.round(rate / 1000), env = [];
    for (let i = 0; i < data.length; i += step) { let m = 0; for (let j = i; j < Math.min(data.length, i + step); j++) m = Math.max(m, Math.abs(data[j])); env.push(m); }
    const limit = 0.25 * Math.max(...env), at = [];
    let quiet = 1000;
    env.forEach((v, ms) => { if (v > limit) { if (quiet >= 8) at.push(ms); quiet = 0; } else quiet++; });
    return at;
  },
  async render(name, opts, seconds) {
    const rate = 44100, t = 0.05;
    const ctx = new OfflineAudioContext(1, Math.ceil(rate * seconds), rate);
    const len = name === 'music' ? window.v02mod.renderMusic(ctx, ctx.destination, t, opts) : window.v02mod.VOICES[name](ctx, ctx.destination, t, opts);
    const data = (await ctx.startRendering()).getChannelData(0);
    return { data, rate, t, len };
  },
};`;

const S = suite('V02-audio', { ids: IDS });
const site = await serveSite();
const ses = session(site);
try {
  site.override(SAMPLE + '__v02-audio.html', () => ({ type: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><title>v02 audio</title>' }));
  const b = await ses.open({ url: site.at(SAMPLE + '__v02-audio.html'), wait: false, width: 640, height: 400, label: 'audio' });
  await b.eval(PAGE);
  const loaded = await b.eval(`import('./js/audio.js').then((m) => { window.v02mod = m; return { voices: Object.keys(m.VOICES || {}), music: typeof m.renderMusic, scale: m.SCALE ? Array.from(m.SCALE) : null }; }, (e) => ({ error: String(e.message || e) }))`);
  if (loaded.error) {
    const why = has(AUDIO_JS) ? `audio.js does not load: ${loaded.error}` : `the game is missing: ${AUDIO_JS}`;
    for (const id of Object.keys(IDS)) S.ok(id, 'audio.js loads', false, why);
  } else {
    await run(b, loaded);
  }
} catch (e) {
  S.crash(e);
} finally {
  await ses.closeAll();
  await site.close();
  S.finish();
}

async function run(b, loaded) {
  const measure = (name, opts, seconds, more = '') => b.eval(`(async () => { const r = await window.v02.render(${JSON.stringify(name)}, ${JSON.stringify({ rnd: 0.5, ...opts })}, ${seconds});
    const p = window.v02.peak(r.data, r.rate);
    return { len: r.len, peak: p, after: window.v02.peak(r.data, r.rate, r.t + Number(r.len) + 0.1), end: window.v02.last(r.data, r.rate, 0.001) - r.t ${more} }; })()`);

  // SND 1
  const lacking = VOICE_NAMES.filter((n) => !loaded.voices.includes(n));
  S.ok('SND 1', 'VOICES has every sound, and renderMusic is there', !lacking.length && loaded.music === 'function', { lacking, renderMusic: loaded.music });
  let ding = null;
  for (const name of VOICE_NAMES.filter((n) => loaded.voices.includes(n))) {
    try {
      const m = await measure(name, OPTS[name] || {}, 6);
      if (name === 'ding') ding = m;
      const out = m.peak * SFX;
      const good = Number.isFinite(m.len) && m.len > 0 && m.len < 5 && out >= 0.01 && out <= 1 && m.after < 0.005;
      S.ok('SND 1', `${name}: length returned, peak 0.01 to 1.0 after the buses, silent after its length`, good,
        { len: m.len, peakOut: Number(out.toFixed(4)), after: Number(m.after.toFixed(5)) });
    } catch (e) {
      S.ok('SND 1', `${name}: renders`, false, e.message);
    }
  }

  // SND 2
  await S.step('SND 2', 'strongest pitch C6 within 2%', async () => {
    const f = await b.eval(`(async () => { const r = await window.v02.render('ding', { rnd: 0.5 }, 6); return window.v02.pitch(r.data, r.rate, r.t, r.t + 2.5); })()`);
    return [Math.abs(f - C6) <= C6 * 0.02, `${f.toFixed(1)} Hz`];
  });
  await S.step('SND 2', 'it rings for more than a second (above -60 dB of full scale)', async () => {
    const m = ding || await measure('ding', {}, 6);
    return [m.end > 1.0, `rings ${m.end.toFixed(2)} s`];
  });

  // SND 3
  S.ok('SND 3', 'SCALE is the 15 listed pitches, rising', Array.isArray(loaded.scale) && loaded.scale.length === 15
    && loaded.scale.every((f, k) => Math.abs(f - SCALE[k]) <= SCALE[k] * 0.005 && (k === 0 || f > loaded.scale[k - 1])), loaded.scale);
  await S.step('SND 3', 'grow plays the note of its step, 0 to 14, each higher than the one before', async () => {
    const got = [];
    for (let step = 0; step < 15; step++) {
      got.push(await b.eval(`(async () => { const r = await window.v02.render('grow', { step: ${step}, count: 1, rnd: 0.5 }, 1); return window.v02.pitch(r.data, r.rate, r.t, r.t + 0.22); })()`));
    }
    const off = got.map((f, k) => (Math.abs(f - SCALE[k]) <= SCALE[k] * 0.02 && (k === 0 || f > got[k - 1]) ? null : `step ${k}: ${f.toFixed(1)} Hz, want ${SCALE[k]}`)).filter(Boolean);
    return [!off.length, off.slice(0, 5)];
  });

  // SND 4
  for (const [name, count] of [['chatter', 9], ['chatterShort', 3]]) {
    await S.step('SND 4', `${name}: ${count} separate ticks, about 52 ms apart`, async () => {
      const at = await b.eval(`(async () => { const r = await window.v02.render(${JSON.stringify(name)}, { rnd: 0.5 }, 2); return window.v02.ticks(r.data, r.rate); })()`);
      const gaps = at.slice(1).map((t, k) => t - at[k]).sort((p, q) => p - q);
      const gap = gaps[Math.floor(gaps.length / 2)];
      return [at.length === count && gap >= 44 && gap <= 60, { ticks: at.length, medianGapMs: gap }];
    });
  }

  // SND 5
  for (const [night, bars] of [[false, 20], [true, 24]]) {
    await S.step('SND 5', `the ${night ? 'night' : 'day'} round lasts ${bars} s (8 bars) and ends`, async () => {
      const m = await b.eval(`(async () => { const r = await window.v02.render('music', { night: ${night}, melodyRest: false }, 32);
        return { len: r.len, lastBar: window.v02.peak(r.data, r.rate, r.t + r.len - 2.5, r.t + r.len), after: window.v02.peak(r.data, r.rate, r.t + r.len + 1.0), peak: window.v02.peak(r.data, r.rate) }; })()`);
      const out = m.peak * MUSIC;
      return [Math.abs(m.len - bars) <= 0.1 && m.lastBar > 0.02 && m.after < 0.005 && out >= 0.005 && out <= 1,
        { len: m.len, lastBarPeak: Number(m.lastBar.toFixed(3)), after: Number(m.after.toFixed(5)), peakOut: Number(out.toFixed(4)) }];
    });
    await S.step('SND 5', `the ${night ? 'night' : 'day'} round is quieter than the ding, each through its bus`, async () => {
      const music = await b.eval(`(async () => { const r = await window.v02.render('music', { night: ${night}, melodyRest: false }, 32); return window.v02.peak(r.data, r.rate); })()`);
      const bell = (ding || await measure('ding', {}, 6)).peak;
      return [music * MUSIC < bell * SFX, { music: Number((music * MUSIC).toFixed(4)), ding: Number((bell * SFX).toFixed(4)) }];
    });
  }
}
