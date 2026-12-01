// The valley: painted-ground terrain, pond, pine forest, and 3D scatter.
// Vegetation is real geometry (bushes, ferns, reeds, moss hummocks, flowers) —
// never alpha-card tufts.
import * as THREE from '../vendor/three.module.min.js';
import { mulberry32, Noise2, clamp, lerp, smoothstep } from './rng.js';
import { groundTexture, groundBump, barkTexture, rockTexture, leafTexture, waterNormal, glowTexture } from './textures.js';

export const WORLD_R = 118;
export const POND = { x: -20, z: 6, r: 11 };
export const CAMP = { x: 4, z: 30 };

function mergeGeos(list) { // list of {geo, mtx} -> one BufferGeometry
  let pos = [], nor = [], uv = [], idx = [], off = 0;
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const { geo, mtx } of list) {
    const p = geo.attributes.position, n = geo.attributes.normal, u = geo.attributes.uv, ix = geo.index;
    nm.getNormalMatrix(mtx);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mtx); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
      uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
    }
    if (ix) for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + off);
    else for (let i = 0; i < p.count; i++) idx.push(i + off);
    off += p.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
const M4 = (x, y, z, ry = 0, s = 1, sy = null) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
  new THREE.Vector3(s, sy ?? s, s));

export function createWorld(seed) {
  const rand = mulberry32(seed ^ 0xbeef);
  const noise = new Noise2(seed ^ 0x1234);
  const group = new THREE.Group();

  // ---- heightfield -------------------------------------------------------
  function rawHeight(x, z) {
    const n = noise.fbm(x * 0.013 + 10, z * 0.013 + 3, 3);
    let h = (n - 0.45) * 9.5;
    const d = Math.hypot(x, z);
    h += smoothstep(78, 116, d) * 19;                       // valley rim
    const pd = Math.hypot(x - POND.x, z - POND.z);
    h -= Math.exp(-(pd * pd) / (2 * 8.5 * 8.5)) * 3.6;      // pond bowl
    h += noise.fbm(x * 0.09, z * 0.09, 2) * 0.55;           // micro relief
    return h;
  }
  const campH = rawHeight(CAMP.x, CAMP.z);
  function heightAt(x, z) {
    let h = rawHeight(x, z);
    const cd = Math.hypot(x - CAMP.x, z - CAMP.z);
    h = lerp(campH, h, smoothstep(5, 13, cd));              // flat camp clearing
    return h;
  }
  const waterY = heightAt(POND.x, POND.z) + 0.62;

  // ---- terrain mesh ------------------------------------------------------
  const SEG = 200, SIZE = WORLD_R * 2;
  const tg = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  tg.rotateX(-Math.PI / 2);
  {
    const p = tg.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
    tg.computeVertexNormals();
  }
  const terrain = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({
    map: groundTexture(seed), bumpMap: groundBump(seed), bumpScale: 0.6, roughness: 1, metalness: 0,
  }));
  terrain.receiveShadow = true;
  group.add(terrain);

  // mud ring decal around the pond (opaque radial painting, world-placed)
  {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(128, 128, 52, 128, 128, 128);
    grad.addColorStop(0, 'rgba(74,60,40,0)');
    grad.addColorStop(0.45, 'rgba(74,60,40,0.85)');
    grad.addColorStop(0.75, 'rgba(96,80,52,0.45)');
    grad.addColorStop(1, 'rgba(96,80,52,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    const m = new THREE.Mesh(new THREE.CircleGeometry(POND.r * 1.5, 40),
      new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 1, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(POND.x, waterY + 0.03, POND.z);
    m.receiveShadow = true; m.renderOrder = 1;
    group.add(m);
  }

  // ---- pond water --------------------------------------------------------
  // A ring-segmented disc: radial vertex colours give a deep centre and a
  // warm shallow rim at the waterline, and a radial alpha fade lets the disc
  // melt into the mud instead of slicing the bank as a hard plastic edge.
  const wNorm = waterNormal(seed);
  const WR = POND.r + 1.5;
  const waterGeo = new THREE.RingGeometry(0.02, WR, 48, 5);
  {
    const p = waterGeo.attributes.position, cols = [];
    const stops = [ // [radius fraction, r, g, b] multipliers on the base colour
      [0.0, 0.40, 0.50, 0.47], [0.2, 0.48, 0.58, 0.53], [0.38, 1.28, 1.20, 0.92],
      [0.55, 1.05, 1.02, 0.88], [1.0, 0.85, 0.85, 0.80],
    ];
    for (let i = 0; i < p.count; i++) {
      const f = Math.hypot(p.getX(i), p.getY(i)) / WR;
      let a = stops[0], b = stops[stops.length - 1];
      for (let s = 0; s < stops.length - 1; s++) if (f >= stops[s][0] && f <= stops[s + 1][0]) { a = stops[s]; b = stops[s + 1]; break; }
      const t = clamp((f - a[0]) / Math.max(0.001, b[0] - a[0]), 0, 1);
      cols.push(lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t));
    }
    waterGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  }
  const waterAlpha = (() => { // white core -> black rim (uv radius .16 -> .30)
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
    const grad = g.createRadialGradient(128, 128, 42, 128, 128, 76);
    grad.addColorStop(0, '#fff'); grad.addColorStop(1, '#000');
    g.fillStyle = grad; g.beginPath(); g.arc(128, 128, 76, 0, 7); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace;
    return t;
  })();
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x2a4a3c, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.96,
    normalMap: wNorm, normalScale: new THREE.Vector2(0.85, 0.85), envMapIntensity: 1.45,
    vertexColors: true, alphaMap: waterAlpha, depthWrite: false,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2; water.position.set(POND.x, waterY, POND.z);
  group.add(water);

  // ---- materials ---------------------------------------------------------
  const barkMat = new THREE.MeshStandardMaterial({ map: barkTexture(seed), roughness: 1 });
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTexture(seed), roughness: 0.95 });
  const pineMat = new THREE.MeshStandardMaterial({ map: leafTexture(seed ^ 0x99), color: 0x9db08a, roughness: 0.95 });
  const rockMat = new THREE.MeshStandardMaterial({ map: rockTexture(seed), roughness: 0.97 });
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x5f6d38, roughness: 1, bumpMap: groundBump(seed), bumpScale: 0.4 });

  const scatter = (geo, mat, mats4, shadows = true) => {
    const im = new THREE.InstancedMesh(geo, mat, mats4.length);
    mats4.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = shadows; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true;
    group.add(im); return im;
  };
  const inPond = (x, z, pad = 2.5) => Math.hypot(x - POND.x, z - POND.z) < POND.r + pad;
  const sample = (rMin, rMax) => {
    const a = rand() * Math.PI * 2, r = rMin + Math.sqrt(rand()) * (rMax - rMin);
    return [Math.cos(a) * r, Math.sin(a) * r];
  };

  // ---- wildflowers -------------------------------------------------------
  // Low clustered blooms: three instanced meshes (green stems / petal cups /
  // amber centres) share one matrix set, so a bloom reads as a flower up
  // close instead of a coloured ball on a stick.
  const flowerParts = (() => {
    const stems = [], heads = [], centres = [];
    const tuft = (h, rx, rz) => {
      const st = new THREE.CylinderGeometry(0.011, 0.02, h, 5); st.translate(0, h / 2, 0);
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz));
      stems.push({ geo: st, mtx: m });
      const tip = new THREE.Vector3(0, h, 0).applyMatrix4(m);
      const at = new THREE.Matrix4().setPosition(tip.x, tip.y + 0.008, tip.z);
      heads.push({ geo: new THREE.CylinderGeometry(0.052, 0.015, 0.032, 6), mtx: at });
      const dot = new THREE.SphereGeometry(0.02, 6, 5); dot.scale(1, 0.6, 1);
      centres.push({ geo: dot, mtx: new THREE.Matrix4().setPosition(tip.x, tip.y + 0.016, tip.z) });
    };
    tuft(0.17, 0, 0); tuft(0.12, 0.5, 0.1); tuft(0.10, -0.15, -0.55);
    return {
      stems: mergeGeos(stems), heads: mergeGeos(heads), centres: mergeGeos(centres),
      stemMat: new THREE.MeshStandardMaterial({ color: 0x50663a, roughness: 1 }),
      headMat: new THREE.MeshStandardMaterial({ roughness: 0.75 }),
      centreMat: new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.8 }),
    };
  })();
  const FLOWER_COLS = [0xf3efe2, 0xe9d189, 0xdaa3bd, 0xc9c2e4].map((c) => new THREE.Color(c));
  const placeFlowers = (spots) => { // spots: [{m, col}]
    if (!spots.length) return;
    const sm = new THREE.InstancedMesh(flowerParts.stems, flowerParts.stemMat, spots.length);
    const hm = new THREE.InstancedMesh(flowerParts.heads, flowerParts.headMat, spots.length);
    const cm = new THREE.InstancedMesh(flowerParts.centres, flowerParts.centreMat, spots.length);
    spots.forEach((sp, i) => {
      sm.setMatrixAt(i, sp.m); hm.setMatrixAt(i, sp.m); cm.setMatrixAt(i, sp.m);
      hm.setColorAt(i, sp.col);
    });
    for (const im of [sm, hm, cm]) { im.instanceMatrix.needsUpdate = true; group.add(im); }
    if (hm.instanceColor) hm.instanceColor.needsUpdate = true;
  };

  // lily pads: flat geometry discs riding the surface, a few in flower
  {
    const padGeo = new THREE.CircleGeometry(0.3, 9); padGeo.rotateX(-Math.PI / 2);
    const padMats = [], bloomMats = [];
    for (let i = 0; i < 16; i++) {
      const a = rand() * Math.PI * 2, rr = 0.8 + rand() * 3.6;
      const x = POND.x + Math.cos(a) * rr, z = POND.z + Math.sin(a) * rr;
      padMats.push(M4(x, waterY + 0.02, z, rand() * 6.28, 0.6 + rand() * 0.9));
      if (i % 4 === 0) bloomMats.push(M4(x, waterY + 0.09, z, 0, 1));
    }
    scatter(padGeo, new THREE.MeshStandardMaterial({ color: 0x3d5c2a, roughness: 0.55 }), padMats, false);
    scatter(new THREE.SphereGeometry(0.055, 6, 5),
      new THREE.MeshStandardMaterial({ color: 0xe8c8d8, roughness: 0.5 }), bloomMats, false);
  }

  // ---- pine forest -------------------------------------------------------
  const pineSpots = [];
  {
    const trunkG = new THREE.CylinderGeometry(0.14, 0.3, 3.4, 7); trunkG.translate(0, 1.7, 0);
    const cone1 = new THREE.ConeGeometry(2.05, 3.4, 9); cone1.translate(0, 4.4, 0);
    const cone2 = new THREE.ConeGeometry(1.55, 2.9, 9); cone2.translate(0, 6.3, 0);
    const cone3 = new THREE.ConeGeometry(1.0, 2.4, 9); cone3.translate(0, 8.0, 0);
    const trunks = [], c1 = [], c2 = [], c3 = [];
    const put = (x, z, s) => {
      const y = heightAt(x, z) - 0.15, m = M4(x, y, z, rand() * 6.28, s * (0.85 + rand() * 0.4), s);
      trunks.push(m); c1.push(m); c2.push(m); c3.push(m);
      pineSpots.push({ x, z, r: 0.35 * s });
    };
    for (let i = 0; i < 105; i++) { // valley pines, denser toward the edges
      const [x, z] = sample(18, 100);
      if (inPond(x, z, 4)) continue;
      if (Math.hypot(x - CAMP.x, z - CAMP.z) < 9) continue;
      if (noise.fbm(x * 0.02 + 40, z * 0.02, 2) < 0.42 && rand() < 0.7) continue;
      put(x, z, 0.8 + rand() * 0.55);
    }
    for (let i = 0; i < 85; i++) { // rim wall of pines
      const a = (i / 85) * Math.PI * 2 + rand() * 0.06, r = 97 + rand() * 18;
      put(Math.cos(a) * r, Math.sin(a) * r, 1.15 + rand() * 0.7);
    }
    scatter(trunkG, barkMat, trunks);
    scatter(cone1, pineMat, c1); scatter(cone2, pineMat, c2); scatter(cone3, pineMat, c3);
  }

  // ---- rocks & boulders --------------------------------------------------
  const rockSpots = [];
  {
    // Displacement is a smooth function of vertex direction, never of vertex
    // order: IcosahedronGeometry duplicates vertices per face, so sequential
    // random displacement tears the mesh into pale shards — at boulder size
    // that read as a faceted balloon (the old hunt-shot boulder).
    const g = new THREE.IcosahedronGeometry(1, 2);
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const n = noise.fbm(v.x * 1.7 + 13.7, (v.y + v.z) * 1.7 + 4.2, 3);
      const s = 0.84 + n * 0.32;
      p.setXYZ(i, v.x * s, v.y * s * 0.62, v.z * s);
    }
    g.computeVertexNormals();
    const mats = [];
    // the staged hunt camera sits near (-4.3, 19.9) looking pond-side; keep
    // its near foreground clear of boulders (a modest stone may stay)
    const HC = { x: -4.3, z: 19.9 };
    for (let i = 0; i < 130; i++) {
      let [x, z] = sample(4, 108);
      if (inPond(x, z, 0.5)) continue;
      let s = 0.22 + Math.pow(rand(), 2.4) * 1.15;
      const hd = Math.hypot(x - HC.x, z - HC.z);
      if (hd < 7.5) { // push out of the hunt foreground and cap the size
        const push = 7.5 / Math.max(hd, 0.001);
        x = HC.x + (x - HC.x) * push; z = HC.z + (z - HC.z) * push;
        s = Math.min(s, 0.55);
      }
      mats.push(M4(x, heightAt(x, z) + s * 0.05, z, rand() * 6.28, s, s * (0.6 + rand() * 0.25)));
      if (s > 0.8) rockSpots.push({ x, z, r: s });
    }
    scatter(g, rockMat, mats);
  }

  // ---- bushes + berry bushes ---------------------------------------------
  const berryBushes = [];
  let berryMesh;
  {
    const g = new THREE.IcosahedronGeometry(1, 2);
    const p = g.attributes.position, r2 = mulberry32(seed ^ 0x33);
    for (let i = 0; i < p.count; i++) {
      const s = 0.85 + r2() * 0.3;
      p.setXYZ(i, p.getX(i) * s, Math.max(p.getY(i) * s * 0.78, -0.3), p.getZ(i) * s);
    }
    g.computeVertexNormals();
    const mats = [], berryMats = [];
    const berryGeo = new THREE.SphereGeometry(0.045, 6, 5);
    const berryMat = new THREE.MeshStandardMaterial({ color: 0xb03040, roughness: 0.35 });
    for (let i = 0; i < 150; i++) {
      const [x, z] = sample(3, 104);
      if (inPond(x, z, 1)) continue;
      const s = 0.5 + rand() * 1.05, y = heightAt(x, z);
      mats.push(M4(x, y + s * 0.55, z, rand() * 6.28, s));
      if (i % 6 === 0) { // every 6th bush carries berries
        const ids = [];
        for (let b = 0; b < 7; b++) {
          const a = rand() * 6.28, rr = s * (0.55 + rand() * 0.4);
          berryMats.push(M4(x + Math.cos(a) * rr, y + s * (0.5 + rand() * 0.55), z + Math.sin(a) * rr, 0, 1));
          ids.push(berryMats.length - 1);
        }
        berryBushes.push({ x, z, r: s + 0.4, berryIds: ids, has: true });
      }
    }
    scatter(g, leafMat, mats);
    berryMesh = scatter(berryGeo, berryMat, berryMats, false);
  }

  // ---- ferns: rosettes of bent blade GEOMETRY (no alpha) ------------------
  {
    const parts = [];
    for (let f = 0; f < 8; f++) {
      const a = (f / 8) * Math.PI * 2;
      const blade = new THREE.ConeGeometry(0.055, 0.62, 4);
      blade.translate(0, 0.31, 0);
      const m = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), 0.85);
      m.setPosition(Math.cos(a) * 0.1, 0.02, Math.sin(a) * 0.1);
      parts.push({ geo: blade, mtx: m });
    }
    const center = new THREE.SphereGeometry(0.09, 6, 5); center.scale(1, 0.6, 1);
    parts.push({ geo: center, mtx: new THREE.Matrix4() });
    const fernGeo = mergeGeos(parts);
    const fernMat = new THREE.MeshStandardMaterial({ color: 0x47632e, roughness: 1 });
    const mats = [];
    for (let i = 0; i < 210; i++) {
      const [x, z] = sample(2, 106);
      if (inPond(x, z, 0.5)) continue;
      mats.push(M4(x, heightAt(x, z), z, rand() * 6.28, 0.7 + rand() * 0.9));
    }
    scatter(fernGeo, fernMat, mats, false);
  }

  // ---- moss hummocks: soft ground relief that blends with the painting ---
  {
    const g = new THREE.SphereGeometry(1, 10, 7); g.scale(1, 0.10, 1);
    const mats = [];
    for (let i = 0; i < 460; i++) {
      const [x, z] = sample(1, 110);
      if (inPond(x, z, 0)) continue;
      mats.push(M4(x, heightAt(x, z) - 0.02, z, rand() * 6.28, 0.35 + rand() * 0.65));
    }
    const im = scatter(g, mossMat, mats, false); im.receiveShadow = true;
  }

  // ---- reeds + cattails at the shore --------------------------------------
  {
    const stalk = new THREE.CylinderGeometry(0.016, 0.026, 1.25, 5); stalk.translate(0, 0.62, 0);
    const head = new THREE.CylinderGeometry(0.05, 0.05, 0.34, 6); head.translate(0, 1.18, 0);
    const matsA = [], matsB = [];
    const clump = (cx, cz, n, spread) => { // a tight stand of stalks
      for (let i = 0; i < n; i++) {
        const x = cx + (rand() - 0.5) * spread, z = cz + (rand() - 0.5) * spread;
        const y = Math.max(heightAt(x, z), waterY - 0.3);
        const m = M4(x, y - 0.06, z, rand() * 6.28, 0.7 + rand() * 0.75);
        matsA.push(m); if (rand() < 0.55) matsB.push(m);
      }
    };
    for (let i = 0; i < 30; i++) { // dense clumps straddling the waterline
      const a = rand() * Math.PI * 2, rr = 4.4 + rand() * 3.0;
      clump(POND.x + Math.cos(a) * rr, POND.z + Math.sin(a) * rr, 6 + ((rand() * 7) | 0), 1.5);
    }
    for (let i = 0; i < 42; i++) { // sparse outer ring up the bank
      const a = rand() * Math.PI * 2, rr = POND.r + 0.4 + rand() * 2.4;
      const x = POND.x + Math.cos(a) * rr, z = POND.z + Math.sin(a) * rr;
      const y = Math.max(heightAt(x, z), waterY - 0.25);
      const m = M4(x, y - 0.06, z, rand() * 6.28, 0.8 + rand() * 0.5);
      matsA.push(m); if (rand() < 0.6) matsB.push(m);
    }
    scatter(stalk, new THREE.MeshStandardMaterial({ color: 0x5c7038, roughness: 1 }), matsA, false);
    scatter(head, new THREE.MeshStandardMaterial({ color: 0x5a4026, roughness: 1 }), matsB, false);
  }

  // ---- mushrooms + wildflowers + logs + stumps ----------------------------
  {
    const stem = new THREE.CylinderGeometry(0.03, 0.05, 0.16, 6); stem.translate(0, 0.08, 0);
    const cap = new THREE.SphereGeometry(0.11, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2); cap.translate(0, 0.13, 0);
    const mushGeo = mergeGeos([{ geo: stem, mtx: new THREE.Matrix4() }, { geo: cap, mtx: new THREE.Matrix4() }]);
    const mats = [];
    for (let i = 0; i < 70; i++) {
      const [x, z] = sample(8, 104);
      if (inPond(x, z, 1)) continue;
      mats.push(M4(x, heightAt(x, z), z, rand() * 6.28, 0.7 + rand() * 1.1));
    }
    scatter(mushGeo, new THREE.MeshStandardMaterial({ color: 0xc9b18c, roughness: 0.9 }), mats, false);

    const fSpots = [];
    for (let i = 0; i < 240; i++) {
      const [x, z] = sample(2, 100);
      if (inPond(x, z, 1)) continue;
      fSpots.push({
        m: M4(x, heightAt(x, z), z, rand() * 6.28, 0.75 + rand() * 0.55),
        col: FLOWER_COLS[(rand() * FLOWER_COLS.length) | 0],
      });
    }
    placeFlowers(fSpots);

    const logGeo = new THREE.CylinderGeometry(0.22, 0.26, 3.6, 8); logGeo.rotateZ(Math.PI / 2);
    const logMats = [];
    for (let i = 0; i < 9; i++) {
      const [x, z] = sample(10, 100);
      if (inPond(x, z, 2)) continue;
      logMats.push(M4(x, heightAt(x, z) + 0.2, z, rand() * 6.28, 0.8 + rand() * 0.6));
    }
    scatter(logGeo, barkMat, logMats);
  }

  // ---- mid-ground dressing: a second, denser scatter population between
  // the clearings and the tree line, so the meadow reads furnished at
  // screenshot distance instead of empty flat green -------------------------
  {
    const nearCamp = (x, z, r) => Math.hypot(x - CAMP.x, z - CAMP.z) < r;
    // shrubs: clustered by the noise field, varied sizes
    const sg = new THREE.IcosahedronGeometry(1, 1);
    {
      const p = sg.attributes.position, r2 = mulberry32(seed ^ 0x51);
      for (let i = 0; i < p.count; i++) {
        const s = 0.85 + r2() * 0.3;
        p.setXYZ(i, p.getX(i) * s, Math.max(p.getY(i) * s * 0.75, -0.3), p.getZ(i) * s);
      }
      sg.computeVertexNormals();
    }
    const shrubMats = [];
    for (let tries = 0; shrubMats.length < 200 && tries < 2600; tries++) {
      const [x, z] = sample(5, 58);
      if (inPond(x, z, 1.5) || nearCamp(x, z, 4.5)) continue;
      if (noise.fbm(x * 0.03 + 7, z * 0.03, 2) < 0.40 && rand() < 0.72) continue; // clumping
      const s = 0.35 + rand() * 0.65;
      shrubMats.push(M4(x, heightAt(x, z) + s * 0.5, z, rand() * 6.28, s));
    }
    scatter(sg, leafMat, shrubMats);
    // fern rosettes, second population (same bent-cone construction)
    const fparts = [];
    for (let f = 0; f < 8; f++) {
      const a = (f / 8) * Math.PI * 2;
      const blade = new THREE.ConeGeometry(0.055, 0.62, 4);
      blade.translate(0, 0.31, 0);
      const m = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), 0.85);
      m.setPosition(Math.cos(a) * 0.1, 0.02, Math.sin(a) * 0.1);
      fparts.push({ geo: blade, mtx: m });
    }
    const fcen = new THREE.SphereGeometry(0.09, 6, 5); fcen.scale(1, 0.6, 1);
    fparts.push({ geo: fcen, mtx: new THREE.Matrix4() });
    const fernMats2 = [];
    for (let i = 0; i < 250; i++) {
      const [x, z] = sample(4, 56);
      if (inPond(x, z, 0.5)) continue;
      fernMats2.push(M4(x, heightAt(x, z), z, rand() * 6.28, 0.65 + rand() * 1.0));
    }
    scatter(mergeGeos(fparts), new THREE.MeshStandardMaterial({ color: 0x47632e, roughness: 1 }), fernMats2, false);
    // moss hummocks, second population with broader scale variety
    const hg = new THREE.SphereGeometry(1, 10, 7); hg.scale(1, 0.10, 1);
    const humMats = [];
    for (let i = 0; i < 430; i++) {
      const [x, z] = sample(3, 60);
      if (inPond(x, z, 0)) continue;
      humMats.push(M4(x, heightAt(x, z) - 0.02, z, rand() * 6.28, 0.3 + rand() * 0.95));
    }
    scatter(hg, mossMat, humMats, false);
    // pebbles + small rocks
    const pg = new THREE.IcosahedronGeometry(0.5, 0);
    const pebMats = [];
    for (let i = 0; i < 130; i++) {
      const [x, z] = sample(3, 58);
      if (inPond(x, z, 0.3)) continue;
      const s = 0.35 + rand() * 0.8;
      pebMats.push(M4(x, heightAt(x, z) + 0.05, z, rand() * 6.28, s, s * 0.7));
    }
    scatter(pg, rockMat, pebMats, false);
    // stumps + extra fallen logs
    const stumpG = new THREE.CylinderGeometry(0.24, 0.31, 0.55, 8); stumpG.translate(0, 0.27, 0);
    const stumpMats = [];
    for (let i = 0; i < 9; i++) {
      const [x, z] = sample(10, 58);
      if (inPond(x, z, 1) || nearCamp(x, z, 4.5)) continue;
      stumpMats.push(M4(x, heightAt(x, z) - 0.03, z, rand() * 6.28, 0.8 + rand() * 0.5));
    }
    scatter(stumpG, barkMat, stumpMats);
    const logGeo2 = new THREE.CylinderGeometry(0.2, 0.24, 3.4, 8); logGeo2.rotateZ(Math.PI / 2);
    const logMats2 = [];
    for (let i = 0; i < 8; i++) {
      const [x, z] = sample(8, 56);
      if (inPond(x, z, 2) || nearCamp(x, z, 4.5)) continue;
      logMats2.push(M4(x, heightAt(x, z) + 0.18, z, rand() * 6.28, 0.8 + rand() * 0.6));
    }
    scatter(logGeo2, barkMat, logMats2);
    // wildflower drifts: patch centres with tight clusters of blooms
    const dSpots = [];
    for (let p = 0; p < 28 && dSpots.length < 290; p++) {
      const [cx, cz] = sample(6, 52);
      if (inPond(cx, cz, 2)) continue;
      const n = 7 + ((rand() * 6) | 0);
      for (let j = 0; j < n && dSpots.length < 300; j++) {
        const x = cx + (rand() - 0.5) * 2.6, z = cz + (rand() - 0.5) * 2.6;
        if (inPond(x, z, 0.8)) continue;
        dSpots.push({
          m: M4(x, heightAt(x, z), z, rand() * 6.28, 0.75 + rand() * 0.55),
          col: FLOWER_COLS[(rand() * FLOWER_COLS.length) | 0],
        });
      }
    }
    placeFlowers(dSpots);
  }

  // ---- sky dome + sun + lights --------------------------------------------
  const skyUni = {
    topColor: { value: new THREE.Color(0x3a6ea8) },
    horizonColor: { value: new THREE.Color(0xcfe4ee) },
    sunDir: { value: new THREE.Vector3(0, 1, 0) },
    sunColor: { value: new THREE.Color(0xfff2d8) },
    nightMix: { value: 0 },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: skyUni,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 topColor, horizonColor, sunColor, sunDir; uniform float nightMix;
      varying vec3 vDir;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
      void main(){
        float h = clamp(vDir.y, -0.08, 1.0);
        vec3 col = mix(horizonColor, topColor, pow(max(h, 0.0), 0.55));
        float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
        col += sunColor * (pow(s, 350.0) * 1.4 + pow(s, 18.0) * 0.28);
        if (nightMix > 0.01 && vDir.y > 0.02) {
          vec3 cell = floor(vDir * 220.0);
          float star = step(0.9985, hash(cell)) * nightMix;
          col += vec3(star) * (0.55 + 0.45 * sin(hash(cell.zyx) * 40.0));
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  group.add(sky);

  const sun = new THREE.DirectionalLight(0xffe7c4, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -55; sun.shadow.camera.right = 55;
  sun.shadow.camera.top = 55; sun.shadow.camera.bottom = -55;
  sun.shadow.camera.near = 10; sun.shadow.camera.far = 320;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  group.add(sun); group.add(sun.target);
  const hemi = new THREE.HemisphereLight(0xbcd7f0, 0x54603a, 0.7);
  group.add(hemi);
  const moon = new THREE.DirectionalLight(0x8fb0e8, 0);
  group.add(moon);

  // drifting cloud sprites
  const glow = glowTexture();
  const clouds = [];
  {
    const cm = new THREE.SpriteMaterial({ map: glow, color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false, fog: false });
    for (let i = 0; i < 11; i++) {
      const s = new THREE.Sprite(cm.clone());
      const a = rand() * Math.PI * 2, r = 180 + rand() * 260;
      s.position.set(Math.cos(a) * r, 90 + rand() * 60, Math.sin(a) * r);
      s.scale.set(150 + rand() * 160, 26 + rand() * 22, 1);
      clouds.push(s); group.add(s);
    }
  }

  // fireflies at dusk/night
  let fireflies;
  {
    const N = 70, posArr = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const [x, z] = sample(6, 95);
      posArr[i * 3] = x; posArr[i * 3 + 1] = heightAt(x, z) + 0.6 + rand() * 1.4; posArr[i * 3 + 2] = z;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    fireflies = new THREE.Points(g, new THREE.PointsMaterial({
      map: glow, color: 0xd8f79a, size: 0.55, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    }));
    group.add(fireflies);
  }

  const api = {
    group, heightAt, waterY, berryBushes, pineSpots, rockSpots, clouds,
    setBerriesVisible(bush, vis) {
      const m = new THREE.Matrix4();
      bush.berryIds.forEach((id, k) => {
        if (vis) { // restore handled by caller storing originals; here we just scale
        }
        void k; void m;
      });
      // simpler: toggle via scale on stored originals
      bush.berryIds.forEach((id) => {
        berryMesh.getMatrixAt(id, m);
        if (!vis) { m.elements[0] = 0; m.elements[5] = 0; m.elements[10] = 0; }
        berryMesh.setMatrixAt(id, m);
      });
      berryMesh.instanceMatrix.needsUpdate = true;
    },
    storeBerryMats() {
      berryBushes.forEach((b) => {
        b._mats = b.berryIds.map((id) => { const m = new THREE.Matrix4(); berryMesh.getMatrixAt(id, m); return m; });
      });
    },
    restoreBerries(bush) {
      bush.berryIds.forEach((id, k) => berryMesh.setMatrixAt(id, bush._mats[k]));
      berryMesh.instanceMatrix.needsUpdate = true;
    },
    skyUni, sun, hemi, moon,
    update(dt, t, tod) {
      wNorm.offset.x = t * 0.008; wNorm.offset.y = t * 0.005;
      clouds.forEach((c, i) => { c.position.x += dt * (0.5 + (i % 3) * 0.22); if (c.position.x > 480) c.position.x = -480; });
      const ff = fireflies.material;
      ff.opacity = tod.nightMix * (0.55 + 0.3 * Math.sin(t * 2.3));
      const fp = fireflies.geometry.attributes.position;
      for (let i = 0; i < fp.count; i++) fp.setY(i, fp.getY(i) + Math.sin(t * 1.7 + i * 2.1) * dt * 0.12);
      fp.needsUpdate = true;
    },
  };
  api.storeBerryMats();
  return api;
}
