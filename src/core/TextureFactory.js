import * as THREE from 'three';

/**
 * Generates all procedural CanvasTextures in memory (zero external files / zero 404s).
 * All color/albedo maps use THREE.SRGBColorSpace and maximum supported anisotropy.
 */
export class TextureFactory {
  constructor(renderer, { isMobile = false } = {}) {
    const hwAniso = renderer ? renderer.capabilities.getMaxAnisotropy() : 1;
    this.isMobile = Boolean(isMobile);
    this.maxAniso = Math.min(hwAniso, this.isMobile ? 4 : 8);
    this._cache = [];
    this._named = new Map();
  }

  _track(texture, { srgb = true, repeatX = 1, repeatY = 1, clamp = false } = {}) {
    texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.anisotropy = this.maxAniso;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    if (clamp) {
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
    } else {
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(repeatX, repeatY);
    }
    texture.needsUpdate = true;
    this._cache.push(texture);
    return texture;
  }

  createOutfieldGrassTexture() {
    const size = this.isMobile ? 512 : 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Alternating lush mowed lawn stripes with cross-checkered stadium feel
    const stripes = 16;
    const sw = size / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2f8234' : '#3a953f';
      ctx.fillRect(i * sw, 0, sw, size);
    }

    // Subtle cross mowing band overlay
    const cross = 16;
    const ch = size / cross;
    for (let j = 0; j < cross; j++) {
      ctx.fillStyle = j % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.032)';
      ctx.fillRect(0, j * ch, size, ch);
    }

    // Fine organic turf blades / grain noise (scaled to texture resolution)
    const blades = this.isMobile ? 4500 : 12000;
    for (let i = 0; i < blades; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const bright = Math.random() > 0.5;
      ctx.fillStyle = bright ? 'rgba(130, 210, 95, 0.14)' : 'rgba(20, 62, 22, 0.14)';
      ctx.fillRect(x, y, 2, 4);
    }

    // Concentric radial stadium floodlight pool glow for night cricket feel
    const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.06, size / 2, size / 2, size * 0.54);
    grad.addColorStop(0, 'rgba(175, 232, 130, 0.16)');
    grad.addColorStop(0.55, 'rgba(110, 185, 85, 0.06)');
    grad.addColorStop(0.85, 'rgba(8, 22, 14, 0.16)');
    grad.addColorStop(1, 'rgba(4, 14, 10, 0.44)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    return this._track(new THREE.CanvasTexture(canvas), { srgb: true, clamp: true });
  }

  createPitchTexture() {
    const w = this.isMobile ? 256 : 512;
    const h = this.isMobile ? 512 : 1024;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Warm compacted clay base
    const base = ctx.createLinearGradient(0, 0, w, 0);
    base.addColorStop(0, '#c6aa7c');
    base.addColorStop(0.18, '#dac194');
    base.addColorStop(0.5, '#e2ca9e');
    base.addColorStop(0.82, '#dac194');
    base.addColorStop(1, '#c6aa7c');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    // Subtle turf patches along sides
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const alpha = Math.random() * 0.12;
      ctx.fillStyle =
        Math.random() > 0.35
          ? `rgba(142, 112, 70, ${alpha})`
          : `rgba(255, 244, 215, ${alpha * 0.9})`;
      ctx.fillRect(x, y, 2 + Math.random() * 4, 2 + Math.random() * 5);
    }

    // Subtle footmark wear patches near both popping creases and good-length zone
    const drawWear = (cx, cy, rx, ry, opacity) => {
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(rx, ry));
      g.addColorStop(0, `rgba(125, 96, 58, ${opacity})`);
      g.addColorStop(1, 'rgba(125, 96, 58, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    drawWear(w * 0.5, h * 0.24, 48, 85, 0.28);
    drawWear(w * 0.5, h * 0.76, 48, 85, 0.28);
    drawWear(w * 0.45, h * 0.64, 34, 45, 0.18);
    drawWear(w * 0.56, h * 0.36, 32, 42, 0.18);

    // Crisp chalk-white crease markings
    // Pitch length mapped ~24m onto 1024px -> 1m ≈ 42.6px; center is h/2
    const mToY = (zMeters) => h / 2 + zMeters * (h / 24);
    const mToX = (xMeters) => w / 2 + xMeters * (w / 3.4);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.lineWidth = 7;

    [-1, 1].forEach((dir) => {
      const bowlingZ = dir * 10.06;
      const poppingZ = dir * 8.84;
      const yBowl = mToY(bowlingZ);
      const yPop = mToY(poppingZ);
      const yReturnEnd = mToY(dir * 11.28);

      // Bowling crease (stump line)
      ctx.beginPath();
      ctx.moveTo(mToX(-1.32), yBowl);
      ctx.lineTo(mToX(1.32), yBowl);
      ctx.stroke();

      // Popping crease (extended)
      ctx.beginPath();
      ctx.moveTo(mToX(-1.62), yPop);
      ctx.lineTo(mToX(1.62), yPop);
      ctx.stroke();

      // Return creases
      ctx.beginPath();
      ctx.moveTo(mToX(-1.32), yPop);
      ctx.lineTo(mToX(-1.32), yReturnEnd);
      ctx.moveTo(mToX(1.32), yPop);
      ctx.lineTo(mToX(1.32), yReturnEnd);
      ctx.stroke();
    });

    // Subtle wide-line marks
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    [-1, 1].forEach((dir) => {
      const yStart = mToY(dir * 10.06);
      const yEnd = mToY(dir * 8.84);
      [-0.89, 0.89].forEach((wx) => {
        ctx.beginPath();
        ctx.moveTo(mToX(wx), yStart);
        ctx.lineTo(mToX(wx), yEnd);
        ctx.stroke();
      });
    });

    return this._track(new THREE.CanvasTexture(canvas), { srgb: true, clamp: true });
  }

  createCricketBallTexture() {
    if (this._named.has('ballMap')) return this._named.get('ballMap');
    const w = this.isMobile ? 512 : 1024;
    const h = this.isMobile ? 256 : 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Deep glossy crimson match leather with slight aged sheen difference between hemispheres
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#6e0d14');
    g.addColorStop(0.22, '#9e1720');
    g.addColorStop(0.46, '#be1e28');
    g.addColorStop(0.54, '#a81822');
    g.addColorStop(0.78, '#8d131b');
    g.addColorStop(1, '#630b11');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle quarter-panel seam lines running perpendicular on match balls
    ctx.strokeStyle = 'rgba(42, 4, 8, 0.28)';
    ctx.lineWidth = 3;
    [w * 0.25, w * 0.75].forEach((qx) => {
      ctx.beginPath();
      ctx.moveTo(qx, 0);
      ctx.lineTo(qx, h * 0.44);
      ctx.moveTo(qx, h * 0.56);
      ctx.lineTo(qx, h);
      ctx.stroke();
    });

    // Organic fine leather pores & subtle scuff marks on the older side
    for (let i = 0; i < 4200; i++) {
      const px = Math.random() * w;
      const py = Math.random() * h;
      const isHighlight = Math.random() > 0.52;
      ctx.fillStyle = isHighlight
        ? 'rgba(255, 196, 196, 0.055)'
        : 'rgba(28, 0, 4, 0.14)';
      ctx.fillRect(px, py, 2, 2);
    }

    // Subtle golden-brown pitch scuff patches near poles for authentic match wear
    for (let i = 0; i < 24; i++) {
      const sx = Math.random() * w;
      const sy = Math.random() > 0.5 ? Math.random() * h * 0.34 : h * 0.66 + Math.random() * h * 0.34;
      const sr = 8 + Math.random() * 18;
      const scuff = ctx.createRadialGradient(sx, sy, 1, sx, sy, sr);
      scuff.addColorStop(0, 'rgba(135, 92, 62, 0.16)');
      scuff.addColorStop(1, 'rgba(135, 92, 62, 0)');
      ctx.fillStyle = scuff;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Central raised crimson leather lip framing the equator seam
    const midY = h / 2;
    ctx.fillStyle = '#5a0910';
    ctx.fillRect(0, midY - 34, w, 68);
    ctx.fillStyle = '#8b141c';
    ctx.fillRect(0, midY - 28, w, 56);

    // Inner dark recessed equator valley
    ctx.fillStyle = '#3f0509';
    ctx.fillRect(0, midY - 5, w, 10);

    // Crisp 6-row white/cream linen stitching across equator seam (3 rows each side)
    const rowOffsets = [-23, -15, -8, 8, 15, 23];
    ctx.lineCap = 'round';
    for (let r = 0; r < rowOffsets.length; r++) {
      const ry = midY + rowOffsets[r];
      const stagger = (r % 2) * 8;
      const isOuter = r === 0 || r === 5;
      ctx.strokeStyle = isOuter ? '#f2ebda' : '#fffaf0';
      ctx.lineWidth = isOuter ? 3.2 : 3.8;
      for (let x = stagger; x < w; x += 22) {
        ctx.beginPath();
        ctx.moveTo(x, ry);
        ctx.lineTo(x + 11, ry + (rowOffsets[r] < 0 ? 1.5 : -1.5));
        ctx.stroke();
      }
    }

    // Subtle vintage gold maker's foil stamp on one panel
    ctx.save();
    ctx.fillStyle = 'rgba(245, 208, 118, 0.55)';
    ctx.font = '700 22px serif';
    ctx.textAlign = 'center';
    ctx.fillText('BLITZ · 156g', w * 0.5, h * 0.28);
    ctx.fillText('MATCH GRADE', w * 0.5, h * 0.74);
    ctx.restore();

    const tex = this._track(new THREE.CanvasTexture(canvas), { srgb: true, clamp: true });
    this._named.set('ballMap', tex);
    return tex;
  }

  createCricketBallBumpTexture() {
    const w = 1024;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Neutral mid-gray leather base
    ctx.fillStyle = '#7c7c7c';
    ctx.fillRect(0, 0, w, h);

    // Fine leather dimples
    for (let i = 0; i < 6500; i++) {
      const v = Math.random() > 0.5 ? 142 : 108;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }

    // Raised seam ridge & recessed central valley
    const midY = h / 2;
    ctx.fillStyle = '#b4b4b4';
    ctx.fillRect(0, midY - 28, w, 56);
    ctx.fillStyle = '#383838';
    ctx.fillRect(0, midY - 5, w, 10);

    // Raised linen stitches
    const rowOffsets = [-23, -15, -8, 8, 15, 23];
    ctx.strokeStyle = '#ffffff';
    ctx.lineCap = 'round';
    ctx.lineWidth = 4.2;
    for (let r = 0; r < rowOffsets.length; r++) {
      const ry = midY + rowOffsets[r];
      const stagger = (r % 2) * 8;
      for (let x = stagger; x < w; x += 22) {
        ctx.beginPath();
        ctx.moveTo(x, ry);
        ctx.lineTo(x + 11, ry);
        ctx.stroke();
      }
    }

    return this._track(new THREE.CanvasTexture(canvas), { srgb: false, clamp: true });
  }

  createCricketBallRoughnessTexture() {
    if (this._named.has('ballRough')) return this._named.get('ballRough');
    const w = this.isMobile ? 256 : 512;
    const h = this.isMobile ? 128 : 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Glossy polished leather hemisphere (~0.24 roughness -> ~61)
    // vs slightly rougher weathered hemisphere (~0.38 -> ~97)
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#3e3e3e');
    g.addColorStop(0.45, '#464646');
    g.addColorStop(0.55, '#5d5d5d');
    g.addColorStop(1, '#686868');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle leather roughness micro-variation
    for (let i = 0; i < 1800; i++) {
      const v = 52 + Math.floor(Math.random() * 48);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 3, 2);
    }

    // Matte cotton-linen seam band (~0.88 roughness -> ~224)
    const midY = h / 2;
    ctx.fillStyle = '#dcdcdc';
    ctx.fillRect(0, midY - 14, w, 28);

    const tex = this._track(new THREE.CanvasTexture(canvas), { srgb: false, clamp: true });
    this._named.set('ballRough', tex);
    return tex;
  }

  createWillowBatTexture() {
    const w = 256;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#e5cca0';
    ctx.fillRect(0, 0, w, h);

    // Vertical English willow wood grains
    for (let x = 4; x < w; x += 12) {
      const jitter = Math.random() * 4;
      ctx.strokeStyle = `rgba(155, 118, 68, ${0.22 + Math.random() * 0.22})`;
      ctx.lineWidth = 1.5 + Math.random() * 1.4;
      ctx.beginPath();
      ctx.moveTo(x + jitter, 0);
      ctx.bezierCurveTo(
        x + (Math.random() - 0.5) * 6,
        h * 0.35,
        x + (Math.random() - 0.5) * 6,
        h * 0.7,
        x + jitter,
        h
      );
      ctx.stroke();
    }

    // Subtle sticker band accent (cobalt + amber)
    ctx.fillStyle = '#0e284c';
    ctx.fillRect(0, 32, w, 130);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 146, w, 18);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BLITZ', w / 2, 116);

    return this._track(new THREE.CanvasTexture(canvas), { srgb: true, clamp: true });
  }

  createPerimeterBoardTexture() {
    const w = 2048;
    const h = 128;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const segments = [
      { bg: '#091a33', accent: '#f59e0b', sub: 'DRIVE', text: 'APEX MOTORS' },
      { bg: '#0f3c80', accent: '#38bdf8', sub: 'FLY', text: 'VELOX AIR' },
      { bg: '#101828', accent: '#f59e0b', sub: 'ARENA', text: 'CRICKET BLITZ' },
      { bg: '#134e4a', accent: '#34d399', sub: 'POWER', text: 'SOLARIS ENERGY' },
      { bg: '#7c2d12', accent: '#fbbf24', sub: 'SPORT', text: 'KINETIC GEAR' },
      { bg: '#1e1b4b', accent: '#818cf8', sub: 'CLOUD', text: 'NORTHSTAR' },
    ];
    const segW = w / segments.length;

    segments.forEach((seg, idx) => {
      const x = idx * segW;
      ctx.fillStyle = seg.bg;
      ctx.fillRect(x, 0, segW, h);

      // Subtle vertical divider & glowing top/bottom LED strips
      ctx.fillStyle = seg.accent;
      ctx.fillRect(x, 0, segW, 9);
      ctx.fillRect(x, h - 9, segW, 9);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x, 9, 3, h - 18);

      // Accent geometric emblem bar
      ctx.fillStyle = seg.accent;
      ctx.fillRect(x + 18, 42, 8, 44);

      ctx.fillStyle = seg.accent;
      ctx.font = '700 18px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(seg.sub, x + 36, 46);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 34px sans-serif';
      ctx.fillText(seg.text, x + 36, 78);
    });

    return this._track(new THREE.CanvasTexture(canvas), { srgb: true, repeatX: 6, repeatY: 1 });
  }

  createFloodlightGridTexture() {
    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#182233';
    ctx.fillRect(0, 0, w, h);

    const cols = 10;
    const rows = 5;
    const cw = w / cols;
    const rh = h / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = c * cw + cw * 0.5;
        const cy = r * rh + rh * 0.5;
        const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, Math.min(cw, rh) * 0.44);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.55, '#fff6dc');
        g.addColorStop(0.85, '#cbd5e1');
        g.addColorStop(1, '#1e293b');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(cw, rh) * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    return this._track(new THREE.CanvasTexture(canvas), { srgb: true, clamp: true });
  }

  createRibbonTexture() {
    const w = 1024;
    const h = 64;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#0c2d6b');
    grad.addColorStop(0.25, '#1d64d8');
    grad.addColorStop(0.5, '#f59e0b');
    grad.addColorStop(0.75, '#0ea5e9');
    grad.addColorStop(1, '#0c2d6b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '800 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CRICKET BLITZ STADIUM  ·  LIVE UNDER LIGHTS', w / 2, h / 2 + 1);

    return this._track(new THREE.CanvasTexture(canvas), { srgb: true, repeatX: 6, repeatY: 1 });
  }

  createScoreboardTexture(runs = 0, wickets = 0, overs = '0.0', target = 36) {
    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    this._track(texture, { srgb: true, clamp: true });

    const draw = (r, wk, ov, tgt, label = '') => {
      ctx.fillStyle = '#07111e';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#144c9c';
      ctx.fillRect(0, 0, w, 46);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label || 'CRICKET BLITZ STADIUM', w / 2, 31);

      ctx.fillStyle = '#f59e0b';
      ctx.font = '700 84px monospace';
      ctx.fillText(`${r}/${wk}`, w / 2, 144);

      ctx.fillStyle = '#dbeafe';
      ctx.font = '600 28px monospace';
      ctx.fillText(`OV ${ov}   TGT ${tgt}`, w / 2, 212);

      texture.needsUpdate = true;
    };

    draw(runs, wickets, overs, target);
    return { texture, update: draw };
  }

  createContactShadowTexture() {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.52)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return this._track(new THREE.CanvasTexture(canvas), { srgb: true, clamp: true });
  }

  dispose() {
    for (const tex of this._cache) {
      tex.dispose();
    }
    this._cache.length = 0;
    this._named.clear();
  }
}
