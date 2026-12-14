// scratch probe: what does a 2D canvas keep under alpha 0, and how does premultiplied storage round?
import { launch } from '../tools/cdp.mjs';
const b = await launch({ width: 600, height: 400 });
try {
  await b.goto('about:blank');
  const out = await b.eval(`(async () => {
    const res = {};
    for (const wrf of [false, true]) {
      const c = document.createElement('canvas'); c.width = 4; c.height = 1;
      const x = c.getContext('2d', { willReadFrequently: wrf });
      const id = x.createImageData(4, 1);
      // px0: red at alpha 0; px1: red at alpha 1; px2: colour 100 at alpha 3; px3: colour 100 at alpha 60
      id.data.set([255,0,0,0,  255,0,0,1,  100,100,100,3,  100,100,100,60]);
      x.putImageData(id, 0, 0);
      res['rw_' + wrf] = Array.from(x.getImageData(0,0,4,1).data);
      const png = c.toDataURL('image/png');
      const img = new Image(); img.src = png; await img.decode();
      const c2 = document.createElement('canvas'); c2.width = 4; c2.height = 1;
      const x2 = c2.getContext('2d', { willReadFrequently: wrf }); x2.drawImage(img, 0, 0);
      res['png_' + wrf] = Array.from(x2.getImageData(0,0,4,1).data);
    }
    // timing: getImageData on 2048x2048 for both modes
    for (const wrf of [false, true]) {
      const c = document.createElement('canvas'); c.width = 2048; c.height = 2048;
      const x = c.getContext('2d', { willReadFrequently: wrf });
      x.fillStyle = '#c33'; x.fillRect(100, 100, 1500, 1500);
      const t0 = performance.now();
      const d = x.getImageData(0, 0, 2048, 2048);
      const t1 = performance.now();
      x.putImageData(d, 0, 0);
      const t2 = performance.now();
      res['t_' + wrf] = [Math.round(t1 - t0), Math.round(t2 - t1)];
    }
    res.ua = navigator.userAgent;
    return JSON.stringify(res);
  })()`);
  console.log(out);
} finally { await b.close(); }
