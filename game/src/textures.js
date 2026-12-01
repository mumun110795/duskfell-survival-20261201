// Procedural canvas textures: painted ground, fur, bark, rock, cloth, water
// normals. All deterministic from the world seed. The ground is a PAINTED
// surface (multi-layer detail) — DUSKFELL uses no alpha-card grass anywhere.
import * as THREE from '../vendor/three.module.min.js';
import { mulberry32, Noise2 } from './rng.js';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- the painted valley floor: moss, dirt, leaf litter, dry patches --------
export function groundTexture(seed) {
  const S = 2048, c = canvas(S, S), g = c.getContext('2d');
  const rand = mulberry32(seed ^ 0x9e37), noise = new Noise2(seed ^ 0x51ab);
  g.fillStyle = '#5a6b35'; g.fillRect(0, 0, S, S);
  // large tonal geography: soft blobs of moss / olive / straw / deep shade
  const palettes = ['#66763a', '#4e6030', '#71803f', '#7d8a48', '#55663a', '#6b7a3c', '#49592c'];
  for (let i = 0; i < 900; i++) {
    const x = rand() * S, y = rand() * S, r = 40 + rand() * 190;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const col = palettes[(rand() * palettes.length) | 0];
    grad.addColorStop(0, col + 'cc'); grad.addColorStop(1, col + '00');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // mid-scale tonal patches (1-5 m): the band the eye reads at screenshot
  // distance — worn moss, dry straw and deep shade drifting across the meadow
  const midPalettes = ['#5d7034', '#75823f', '#87925a', '#475c2a', '#6d7a3e', '#7d8a48'];
  for (let i = 0; i < 380; i++) {
    const x = rand() * S, y = rand() * S, r = 9 + rand() * 46;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const col = midPalettes[(rand() * midPalettes.length) | 0];
    grad.addColorStop(0, col + 'd9'); grad.addColorStop(1, col + '00');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // dirt patches (bare earth showing through)
  for (let i = 0; i < 130; i++) {
    const x = rand() * S, y = rand() * S, r = 12 + rand() * 60;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const col = rand() < 0.5 ? '#6d5b3f' : '#7a6748';
    grad.addColorStop(0, col + 'b8'); grad.addColorStop(1, col + '00');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // dry straw patches
  for (let i = 0; i < 160; i++) {
    const x = rand() * S, y = rand() * S, r = 16 + rand() * 70;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, '#97955fb0'); grad.addColorStop(1, '#97955f00');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // leaf litter + soil speckle (tens of thousands of tiny marks)
  const speck = ['#3f5226', '#71813f', '#86744a', '#5d6e33', '#4a3f2a', '#7c8a4a', '#2f4420', '#97865c'];
  for (let i = 0; i < 42000; i++) {
    g.fillStyle = speck[(rand() * speck.length) | 0];
    g.globalAlpha = 0.16 + rand() * 0.4;
    const s = 1 + rand() * 3.2;
    g.fillRect(rand() * S, rand() * S, s, s * (0.5 + rand()));
  }
  g.globalAlpha = 1;
  // fallen-leaf clusters: little ochre ellipses gathered in drifts
  const leafCols = ['#a67c3f', '#8f6a35', '#b98d4a', '#77572c'];
  for (let i = 0; i < 2600; i++) {
    const cx = rand() * S, cy = rand() * S, n = 3 + (rand() * 7) | 0;
    g.fillStyle = leafCols[(rand() * leafCols.length) | 0];
    g.globalAlpha = 0.35 + rand() * 0.4;
    for (let j = 0; j < n; j++) {
      g.beginPath();
      g.ellipse(cx + (rand() - 0.5) * 26, cy + (rand() - 0.5) * 26, 2 + rand() * 3.4, 1.2 + rand() * 2, rand() * 3.2, 0, 7);
      g.fill();
    }
  }
  g.globalAlpha = 1;
  // painted grain strokes: thousands of tiny blade-like marks so the floor
  // keeps texture at mid distance (painted detail, never geometry cards)
  const strokeCols = ['#6d8140', '#54682e', '#87985a', '#435626', '#97955f', '#758448'];
  for (let i = 0; i < 10000; i++) {
    g.strokeStyle = strokeCols[(rand() * strokeCols.length) | 0];
    g.globalAlpha = 0.14 + rand() * 0.3; g.lineWidth = 0.8 + rand() * 0.9;
    const x = rand() * S, y = rand() * S, len = 2 + rand() * 3.6, lean = (rand() - 0.5) * 1.6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + lean, y - len); g.stroke();
  }
  g.globalAlpha = 1;
  // fine grain from the noise field, ties the painting together
  const img = g.getImageData(0, 0, S, S), d = img.data;
  for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 2) {
    const n = noise.at(x * 0.02, y * 0.02) - 0.5, m = (noise.at(x * 0.11, y * 0.11) - 0.5) * 0.6;
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const k = ((y + dy) * S + x + dx) * 4, f = 1 + n * 0.24 + m * 0.14;
      d[k] *= f; d[k + 1] *= f; d[k + 2] *= f;
    }
  }
  g.putImageData(img, 0, 0);
  const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// fine repeating bump detail laid over the painted ground
export function groundBump(seed) {
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  const rand = mulberry32(seed ^ 0x77);
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) {
    const v = 96 + (rand() * 64) | 0;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(rand() * S, rand() * S, 1 + rand() * 2.4, 1 + rand() * 2.4);
  }
  const t = tex(c, 90, 90); t.colorSpace = THREE.NoColorSpace;
  return t;
}

function streaky(seed, base, streaks, w = 256, h = 256, vertical = true) {
  const c = canvas(w, h), g = c.getContext('2d'), rand = mulberry32(seed);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    g.strokeStyle = streaks[(rand() * streaks.length) | 0];
    g.globalAlpha = 0.1 + rand() * 0.3; g.lineWidth = 0.6 + rand() * 1.6;
    const x = rand() * w, y = rand() * h, len = 5 + rand() * 22;
    g.beginPath(); g.moveTo(x, y);
    g.lineTo(vertical ? x + (rand() - 0.5) * 3 : x + len, vertical ? y + len : y + (rand() - 0.5) * 3);
    g.stroke();
  }
  g.globalAlpha = 1;
  return tex(c);
}

export const furTexture = (seed, base, cols) => streaky(seed, base, cols);
export const barkTexture = (seed) => {
  const c = canvas(256, 256), g = c.getContext('2d'), rand = mulberry32(seed);
  g.fillStyle = '#5d4630'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i++) { // deep vertical ridges
    g.fillStyle = rand() < 0.5 ? '#4a3623' : '#6e563c';
    g.globalAlpha = 0.35 + rand() * 0.4;
    const x = rand() * 256; g.fillRect(x, rand() * 40, 2 + rand() * 5, 60 + rand() * 190);
  }
  for (let i = 0; i < 1500; i++) { g.fillStyle = rand() < 0.5 ? '#3c2b1a' : '#7d6444'; g.globalAlpha = 0.3; g.fillRect(rand() * 256, rand() * 256, 2, 2 + rand() * 5); }
  g.globalAlpha = 1;
  return tex(c, 2, 3);
};
export const rockTexture = (seed) => {
  const c = canvas(256, 256), g = c.getContext('2d'), rand = mulberry32(seed), noise = new Noise2(seed);
  g.fillStyle = '#7b7a74'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 380; i++) {
    const x = rand() * 256, y = rand() * 256, r = 6 + rand() * 34;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const col = ['#8a897f', '#6a6963', '#94938a', '#5d5c56'][(rand() * 4) | 0];
    grad.addColorStop(0, col + 'aa'); grad.addColorStop(1, col + '00');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  for (let i = 0; i < 2600; i++) { g.fillStyle = rand() < 0.5 ? '#5a594f' : '#a3a298'; g.globalAlpha = 0.25 + rand() * 0.3; g.fillRect(rand() * 256, rand() * 256, 1.6, 1.6); }
  g.globalAlpha = 1;
  void noise;
  return tex(c);
};
export const clothTexture = (seed, base) => {
  const c = canvas(256, 256), g = c.getContext('2d'), rand = mulberry32(seed);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) { g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(0, y, 256, 1); }
  for (let x = 0; x < 256; x += 3) { g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(x, 0, 1, 256); }
  for (let i = 0; i < 900; i++) { g.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.08)'; g.fillRect(rand() * 256, rand() * 256, 2, 2); }
  return tex(c, 2, 2);
};
export const leafTexture = (seed) => {
  const c = canvas(256, 256), g = c.getContext('2d'), rand = mulberry32(seed);
  g.fillStyle = '#44582a'; g.fillRect(0, 0, 256, 256);
  const cols = ['#546c31', '#3c5225', '#617a38', '#2f451f', '#6d8742'];
  for (let i = 0; i < 1500; i++) { // clustered leaf dabs, opaque — for solid foliage blobs
    g.fillStyle = cols[(rand() * cols.length) | 0]; g.globalAlpha = 0.5 + rand() * 0.5;
    g.beginPath(); g.ellipse(rand() * 256, rand() * 256, 3 + rand() * 6, 2 + rand() * 4, rand() * 3, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
  return tex(c);
};
export const waterNormal = (seed) => {
  const S = 256, c = canvas(S, S), g = c.getContext('2d'), noise = new Noise2(seed ^ 0x31);
  const img = g.createImageData(S, S), d = img.data;
  // broad swell + fine ripple octaves, so sunlight breaks into moving glints
  // instead of one smooth plastic sheen
  const hgt = (x, y) => noise.fbm(((x + S) % S) * 0.06, ((y + S) % S) * 0.06, 3) * 0.62
    + noise.fbm(((x + S) % S) * 0.23 + 40, ((y + S) % S) * 0.23 + 9, 2) * 0.38;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (hgt(x + 1, y) - hgt(x - 1, y)) * 2.7, dy = (hgt(x, y + 1) - hgt(x, y - 1)) * 2.7;
    const inv = 1 / Math.hypot(dx, dy, 1), k = (y * S + x) * 4;
    d[k] = (-dx * inv * 0.5 + 0.5) * 255; d[k + 1] = (-dy * inv * 0.5 + 0.5) * 255; d[k + 2] = inv * 255; d[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = tex(c, 6, 6); t.colorSpace = THREE.NoColorSpace;
  return t;
};
// soft radial sprite (fire glow, eye glints)
export function glowTexture() {
  const c = canvas(128, 128), g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(255,255,255,0.4)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
