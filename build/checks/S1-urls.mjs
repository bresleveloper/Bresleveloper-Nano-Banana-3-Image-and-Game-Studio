// S1-urls.mjs — the harness address and every screenshot state (ENGINE.md §14), shared by S1-shots.mjs and S1-assert.mjs.
export const BASE = process.env.S1_BASE || 'http://127.0.0.1:4578/dev/stage-test.html';

/** name, query string. All render in instant mode (a debug param is present). */
export const SHOTS = [
  { name: 'flat-front', query: 'stretch=0&rot=0,0,0' },
  { name: 'threeQuarter-0.3', query: 'stretch=0.3&rot=-14,-38,0' },
  { name: 'threeQuarter-0.6', query: 'stretch=0.6&rot=-14,-38,0' },
  { name: 'threeQuarter-0.8', query: 'stretch=0.8&rot=-14,-38,0' },
  { name: 'threeQuarter-1.0', query: 'stretch=1&rot=-14,-38,0' },
  { name: 'front-1.0', query: 'stretch=1&rot=0,0,0' },
  { name: 'side-0.6', query: 'stretch=0.6&rot=0,-90,0' },
  { name: 'top-0.6', query: 'stretch=0.6&rot=-90,0,0' },
  { name: 'tumbled-0.5', query: 'stretch=0.5&rot=20,200,35' },
  { name: 'back-0.3', query: 'stretch=0.3&rot=0,180,0' },
  { name: 'grid-1.0', query: 'stretch=1&arr=grid&rot=0,0,0' },
  { name: 'select-rotate', query: 'stretch=0.3&rot=-14,-38,0&select=3&tool=rotate' },
  { name: 'select-move', query: 'stretch=0.3&rot=-14,-38,0&select=4&tool=move&t=120,-60,0,30,40,15,1.3,1.3' },
  { name: 'select-scale', query: 'stretch=0.3&rot=-14,-38,0&select=5&tool=scale' },
  { name: 'dark', query: 'stretch=0.5&rot=-14,-38,0&theme=dark&select=2' },
  { name: 'labels', query: 'stretch=0.5&rot=-14,-38,0&labels=1&select=1' },
  { name: 'threeQuarter-0.3-13layers', query: 'stretch=0.3&rot=-14,-38,0&layers=13' },
  // round 3: straight on with 13 layers at the stretches where the fan is deepest, the states the fit margin was fixed for
  { name: 'front-0.3-13layers', query: 'stretch=0.3&rot=0,0,0&layers=13' },
  { name: 'front-0.6-13layers', query: 'stretch=0.6&rot=0,0,0&layers=13' },
  { name: 'front-0.8-13layers', query: 'stretch=0.8&rot=0,0,0&layers=13' },
  { name: 'front-1.0-13layers', query: 'stretch=1&rot=0,0,0&layers=13' },
];

export const url = (query) => BASE + '?' + query;
