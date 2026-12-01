// Animals: moose (hero), deer, rabbits, wolves. Built from smooth-shaded
// primitives with jointed legs, procedural fur, and a small behaviour loop
// (graze / wander / flee / stalk). Staging hooks let the shot mode pose them.
import * as THREE from '../vendor/three.module.min.js';
import { mulberry32, clamp, lerp } from './rng.js';
import { furTexture, glowTexture } from './textures.js';

const sph = (mat, r, sx, sy, sz, x = 0, y = 0, z = 0, seg = 20) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(10, seg - 4)), mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
};
const cyl = (mat, r1, r2, len, x = 0, y = 0, z = 0, seg = 10) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, len, seg), mat);
  m.position.set(x, y, z); m.castShadow = true;
  return m;
};
// two-segment leg pivoting at the hip/shoulder, knee group at the joint
function leg(mat, matLow, upper, lower, r) {
  const root = new THREE.Group();
  const up = cyl(mat, r * 0.82, r, upper, 0, -upper / 2, 0); root.add(up);
  const knee = new THREE.Group(); knee.position.y = -upper; root.add(knee);
  const lo = cyl(matLow, r * 0.62, r * 0.5, lower, 0, -lower / 2, 0); knee.add(lo);
  const hoof = cyl(matLow, r * 0.62, r * 0.7, 0.07, 0, -lower - 0.02, 0.01);
  hoof.material = matLow; knee.add(hoof);
  return { root, knee };
}

export function createAnimals(world, seed) {
  const rand = mulberry32(seed ^ 0xf00d);
  const group = new THREE.Group();
  const glowTex = glowTexture();

  const mooseFur = new THREE.MeshStandardMaterial({ map: furTexture(seed ^ 1, '#6b5136', ['#7d6242', '#59422a', '#86704e', '#4c3822']), roughness: 0.94 });
  const mooseDark = new THREE.MeshStandardMaterial({ map: furTexture(seed ^ 2, '#4c3a24', ['#5d4830', '#3c2d1a']), roughness: 0.95 });
  const moosePale = new THREE.MeshStandardMaterial({ color: 0x9a8563, roughness: 0.9 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xd8c9a3, roughness: 0.72 });
  const deerFur = new THREE.MeshStandardMaterial({ map: furTexture(seed ^ 3, '#8a6a44', ['#9c7c50', '#77572f', '#a8875c']), roughness: 0.94 });
  const deerPale = new THREE.MeshStandardMaterial({ color: 0xe6dcc4, roughness: 0.9 });
  const rabFur = new THREE.MeshStandardMaterial({ map: furTexture(seed ^ 4, '#8d8378', ['#9d9484', '#7a7062']), roughness: 0.97 });
  const wolfFur = new THREE.MeshStandardMaterial({ map: furTexture(seed ^ 5, '#5f6066', ['#6e6f75', '#4c4d52', '#7d7c74']), roughness: 0.96 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2c2118, roughness: 0.85 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a120a, roughness: 0.25 });

  function antlerPaddle(side) {
    // broad palmate antler: an extruded fan outline with points along the top
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.lineTo(0.30, 0.05); s.lineTo(0.44, 0.22); s.lineTo(0.40, 0.30);
    s.lineTo(0.47, 0.44); s.lineTo(0.36, 0.47); s.lineTo(0.34, 0.60); s.lineTo(0.24, 0.50);
    s.lineTo(0.16, 0.62); s.lineTo(0.10, 0.48); s.lineTo(-0.02, 0.55); s.lineTo(-0.02, 0.38);
    s.lineTo(-0.08, 0.18); s.lineTo(-0.04, 0.02); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 });
    const m = new THREE.Mesh(g, boneMat); m.castShadow = true;
    const grp = new THREE.Group(); grp.add(m);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.3), boneMat);
    brow.position.set(0.02, 0.03, 0.14); brow.rotation.x = 0.5; brow.castShadow = true; grp.add(brow);
    grp.scale.setScalar(side);
    return grp;
  }

  function buildMoose(bull = true) {
    const root = new THREE.Group();
    const body = new THREE.Group(); body.position.y = 1.52; root.add(body);
    body.add(sph(mooseFur, 0.52, 1.02, 1.08, 1.22, 0, -0.04, 0.48));       // deep chest
    body.add(sph(mooseFur, 0.40, 0.95, 0.78, 1.0, 0, 0.34, 0.40));        // shoulder hump
    body.add(sph(mooseFur, 0.50, 0.94, 1.0, 1.35, 0, 0.02, -0.12));       // barrel
    body.add(sph(mooseFur, 0.45, 0.9, 0.95, 1.0, 0, 0.05, -0.78));        // rump
    body.add(sph(moosePale, 0.47, 0.9, 0.55, 1.25, 0, 0.30, -0.25));      // pale saddle
    const neck = new THREE.Group(); neck.position.set(0, 0.22, 0.92); neck.rotation.x = 0.62; body.add(neck);
    neck.add(cyl(mooseFur, 0.20, 0.26, 0.6, 0, 0.22, 0.06));
    const head = new THREE.Group(); head.position.set(0, 0.48, 0.16); neck.add(head);
    head.add(sph(mooseFur, 0.21, 0.84, 0.92, 1.12, 0, 0.02, 0));          // skull
    head.add(sph(mooseFur, 0.155, 0.74, 0.85, 1.55, 0, -0.05, 0.26));     // long face
    head.add(sph(mooseDark, 0.125, 0.88, 1.0, 1.1, 0, -0.17, 0.50));      // drooping muzzle
    head.add(sph(mooseDark, 0.085, 1.0, 0.8, 1.0, 0, -0.06, 0.55));       // overhanging lip
    const bell = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.30, 3, 8), mooseDark);
    bell.position.set(0, -0.42, 0.10); bell.castShadow = true; head.add(bell);
    const earL = sph(mooseFur, 0.09, 1.25, 0.5, 0.8, -0.20, 0.12, -0.02); earL.rotation.z = 0.5; head.add(earL);
    const earR = sph(mooseFur, 0.09, 1.25, 0.5, 0.8, 0.20, 0.12, -0.02); earR.rotation.z = -0.5; head.add(earR);
    head.add(sph(eyeMat, 0.028, 1, 1, 1, -0.145, 0.05, 0.16, 8));
    head.add(sph(eyeMat, 0.028, 1, 1, 1, 0.145, 0.05, 0.16, 8));
    if (bull) {
      const aL = antlerPaddle(1); aL.position.set(0.13, 0.17, -0.02); aL.rotation.set(-0.25, 0.15, 0.55); head.add(aL);
      const aR = antlerPaddle(-1); aR.position.set(-0.13, 0.17, -0.02); aR.rotation.set(-0.25, -0.15, -0.55); head.add(aR);
    }
    const legs = [];
    [[-0.27, 0.60], [0.27, 0.60], [-0.27, -0.72], [0.27, -0.72]].forEach(([x, z]) => {
      const l = leg(mooseFur, moosePale, 0.78, 0.72, 0.105);
      l.root.position.set(x, -0.12, z); body.add(l.root); legs.push(l);
    });
    const tail = cyl(mooseDark, 0.03, 0.05, 0.3, 0, 0.18, -1.24); tail.rotation.x = 0.5; body.add(tail);
    root.add(body);
    return { root, body, neck, head, legs, earL, earR, tail, neckBase: 0.62 };
  }

  function buildDeer(buck = true) {
    const root = new THREE.Group();
    const body = new THREE.Group(); body.position.y = 0.98; root.add(body);
    body.add(sph(deerFur, 0.30, 0.88, 0.98, 1.5, 0, 0, -0.05));
    body.add(sph(deerFur, 0.26, 0.9, 0.95, 1.0, 0, 0.03, 0.38));
    body.add(sph(deerPale, 0.20, 0.8, 0.8, 1.0, 0, -0.16, -0.05));        // pale belly
    const neck = new THREE.Group(); neck.position.set(0, 0.16, 0.52); neck.rotation.x = -0.5; body.add(neck);
    neck.add(cyl(deerFur, 0.085, 0.12, 0.52, 0, 0.24, 0));
    const head = new THREE.Group(); head.position.set(0, 0.5, 0.02); neck.add(head);
    head.add(sph(deerFur, 0.115, 0.8, 0.9, 1.25, 0, 0, 0.02));
    head.add(sph(deerFur, 0.075, 0.72, 0.8, 1.5, 0, -0.045, 0.17));
    head.add(sph(darkMat, 0.035, 1, 0.9, 1, 0, -0.05, 0.30, 8));
    const earL = sph(deerFur, 0.075, 1.3, 0.45, 0.9, -0.13, 0.09, -0.02); earL.rotation.z = 0.7; head.add(earL);
    const earR = sph(deerFur, 0.075, 1.3, 0.45, 0.9, 0.13, 0.09, -0.02); earR.rotation.z = -0.7; head.add(earR);
    head.add(sph(eyeMat, 0.02, 1, 1, 1, -0.085, 0.03, 0.10, 8));
    head.add(sph(eyeMat, 0.02, 1, 1, 1, 0.085, 0.03, 0.10, 8));
    if (buck) for (const s of [-1, 1]) {
      const ag = new THREE.Group(); ag.position.set(0.07 * s, 0.12, -0.02); ag.rotation.z = -0.35 * s; head.add(ag);
      const main = cyl(boneMat, 0.016, 0.024, 0.42, 0, 0.2, -0.04, 6); main.rotation.x = -0.35; ag.add(main);
      const t1 = cyl(boneMat, 0.010, 0.016, 0.2, 0, 0.22, 0.06, 6); t1.rotation.x = 0.7; ag.add(t1);
      const t2 = cyl(boneMat, 0.008, 0.013, 0.16, 0, 0.36, -0.06, 6); t2.rotation.x = 0.9; ag.add(t2);
    }
    const legs = [];
    [[-0.13, 0.34], [0.13, 0.34], [-0.13, -0.40], [0.13, -0.40]].forEach(([x, z]) => {
      const l = leg(deerFur, deerFur, 0.44, 0.42, 0.05);
      l.root.position.set(x, -0.08, z); body.add(l.root); legs.push(l);
    });
    const tail = sph(deerPale, 0.07, 0.8, 1.1, 0.6, 0, 0.14, -0.52); tail.rotation.x = 0.6; body.add(tail);
    root.add(body);
    return { root, body, neck, head, legs, earL, earR, tail, neckBase: -0.5 };
  }

  function buildRabbit() {
    const root = new THREE.Group();
    const body = new THREE.Group(); body.position.y = 0.20; root.add(body);
    body.add(sph(rabFur, 0.16, 0.9, 0.85, 1.25, 0, 0, -0.02));
    const head = new THREE.Group(); head.position.set(0, 0.07, 0.20); body.add(head);
    head.add(sph(rabFur, 0.095, 0.9, 0.9, 1.0, 0, 0, 0.02));
    const earL = sph(rabFur, 0.032, 0.7, 2.6, 0.35, -0.045, 0.16, -0.01); earL.rotation.x = -0.15; head.add(earL);
    const earR = sph(rabFur, 0.032, 0.7, 2.6, 0.35, 0.045, 0.16, -0.01); earR.rotation.x = -0.15; earR.rotation.z = 0.12; head.add(earR);
    head.add(sph(eyeMat, 0.016, 1, 1, 1, -0.07, 0.02, 0.07, 8));
    head.add(sph(eyeMat, 0.016, 1, 1, 1, 0.07, 0.02, 0.07, 8));
    body.add(sph(deerPale, 0.05, 1, 1, 1, 0, 0.03, -0.22));              // white scut
    const legs = [];
    [[-0.08, 0.10], [0.08, 0.10], [-0.09, -0.12], [0.09, -0.12]].forEach(([x, z]) => {
      const l = leg(rabFur, rabFur, 0.10, 0.09, 0.03);
      l.root.position.set(x, -0.10, z); body.add(l.root); legs.push(l);
    });
    root.add(body);
    return { root, body, neck: head, head, legs, earL, earR, tail: null, neckBase: 0 };
  }

  function buildWolf() {
    const root = new THREE.Group();
    const body = new THREE.Group(); body.position.y = 0.78; root.add(body);
    body.add(sph(wolfFur, 0.26, 0.85, 0.95, 1.6, 0, 0, -0.02));
    body.add(sph(wolfFur, 0.23, 0.9, 0.95, 1.0, 0, 0.02, 0.36));
    const neck = new THREE.Group(); neck.position.set(0, 0.14, 0.52); neck.rotation.x = -0.25; body.add(neck);
    const head = new THREE.Group(); head.position.set(0, 0.14, 0.10); neck.add(head);
    head.add(sph(wolfFur, 0.135, 0.85, 0.9, 1.1, 0, 0, 0));
    head.add(sph(wolfFur, 0.085, 0.75, 0.7, 1.6, 0, -0.05, 0.16));        // snout
    head.add(sph(darkMat, 0.04, 1, 0.9, 1, 0, -0.045, 0.31, 8));          // nose
    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.13, 6), wolfFur);
    earL.position.set(-0.085, 0.13, -0.02); earL.castShadow = true; head.add(earL);
    const earR = earL.clone(); earR.position.x = 0.085; head.add(earR);
    const eyeGeo = new THREE.SphereGeometry(0.021, 8, 8);
    const eyes = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(eyeGeo, new THREE.MeshStandardMaterial({ color: 0x201408, roughness: 0.2, emissive: 0xff9a2a, emissiveIntensity: 0 }));
      e.position.set(0.068 * s, 0.03, 0.115); head.add(e); eyes.push(e);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa63e, transparent: true, opacity: 0, depthWrite: false }));
      spr.scale.setScalar(0.16); spr.position.copy(e.position).z += 0.03; head.add(spr); eyes.push(spr);
    }
    const legs = [];
    [[-0.12, 0.34], [0.12, 0.34], [-0.12, -0.38], [0.12, -0.38]].forEach(([x, z]) => {
      const l = leg(wolfFur, wolfFur, 0.36, 0.34, 0.05);
      l.root.position.set(x, -0.06, z); body.add(l.root); legs.push(l);
    });
    const tail = cyl(wolfFur, 0.045, 0.075, 0.5, 0, 0.10, -0.55); tail.rotation.x = 0.9; body.add(tail);
    root.add(body);
    return { root, body, neck, head, legs, earL, earR, tail, eyes, neckBase: -0.25 };
  }

  // ---- population ---------------------------------------------------------
  const list = [];
  const drops = [];
  function add(kind, parts, x, z, home, hp) {
    parts.root.position.set(x, world.heightAt(x, z), z);
    parts.root.rotation.y = rand() * Math.PI * 2;
    group.add(parts.root);
    const a = {
      kind, ...parts, hp, maxHp: hp, dead: false, state: 'graze',
      home: { x, z }, homeR: home, target: null, phase: rand() * 10,
      speed: 0, stateT: 2 + rand() * 4, fleeT: 0, heading: parts.root.rotation.y,
      radius: kind === 'moose' ? 1.15 : kind === 'deer' ? 0.62 : kind === 'wolf' ? 0.6 : 0.25,
      bodyH: kind === 'moose' ? 1.55 : kind === 'deer' ? 1.0 : kind === 'wolf' ? 0.8 : 0.22,
    };
    list.push(a); return a;
  }
  const moose = add('moose', buildMoose(true), -4, -2, 16, 5);
  add('deer', buildDeer(true), -30, 17, 13, 3);
  add('deer', buildDeer(false), -13, 24, 12, 3);
  add('deer', buildDeer(true), 16, -18, 15, 3);
  for (let i = 0; i < 5; i++) add('rabbit', buildRabbit(), -14 + rand() * 30, -12 + rand() * 26, 9, 1);
  const wolves = [add('wolf', buildWolf(), 40, -32, 10, 4), add('wolf', buildWolf(), -48, -40, 10, 4)];
  void moose;

  function kill(a) {
    a.dead = true; a.state = 'dead'; a.stateT = 0;
    const meat = sph(new THREE.MeshStandardMaterial({ color: 0x8e3b2e, roughness: 0.6 }), 0.16, 1.2, 0.7, 1.4,
      a.root.position.x + 0.8, 0, a.root.position.z + 0.4);
    meat.position.y = world.heightAt(meat.position.x, meat.position.z) + 0.1;
    group.add(meat);
    drops.push({ mesh: meat, kind: 'meat', taken: false });
  }

  const V = new THREE.Vector3();
  function update(dt, ctx) {
    const t = ctx.time;
    for (const a of list) {
      const p = a.root.position;
      if (a.dead) { // fall over and settle
        a.stateT += dt;
        const k = Math.min(1, a.stateT * 2.2);
        a.body.rotation.z = k * (Math.PI / 2) * 0.92;
        a.body.position.y = a.bodyH * (1 - k * 0.55);
        continue;
      }
      a.stateT -= dt; a.phase += dt * (1 + a.speed * 2.4);
      const toPlayer = V.set(ctx.playerPos.x - p.x, 0, ctx.playerPos.z - p.z);
      const distPlayer = toPlayer.length();

      if (a.kind === 'wolf') {
        const active = ctx.nightMix > 0.35;
        if (active && distPlayer < 30) {
          a.state = 'stalk';
          const want = distPlayer > 3.2 ? 1.85 : 0.0;
          a.speed = lerp(a.speed, want, dt * 2);
          if (distPlayer > 2.4) a.heading = Math.atan2(toPlayer.x, toPlayer.z);
          if (distPlayer < 2.3 && ctx.onWolfBite) { ctx.onWolfBite(a); }
        } else if (active) { a.state = 'prowl'; a.speed = lerp(a.speed, 0.7, dt); if (a.stateT < 0) { a.stateT = 4 + rand() * 5; a.heading = rand() * Math.PI * 2; } }
        else { a.state = 'rest'; a.speed = 0; a.body.rotation.x = 0.06; }
        const glow = ctx.nightMix * (distPlayer < 26 ? 1 : 0.25);
        if (a.eyes) { a.eyes[0].material.emissiveIntensity = glow * 2.4; a.eyes[2].material.emissiveIntensity = glow * 2.4; a.eyes[1].material.opacity = glow * 0.8; a.eyes[3].material.opacity = glow * 0.8; }
      } else {
        // herbivores
        if (a.fleeT > 0) {
          a.fleeT -= dt; a.state = 'flee'; a.speed = lerp(a.speed, a.kind === 'rabbit' ? 4.6 : 4.1, dt * 3);
          a.heading = Math.atan2(p.x - ctx.playerPos.x, p.z - ctx.playerPos.z) + Math.sin(t * 2 + a.phase) * 0.3;
        } else if (a.stateT < 0) {
          a.stateT = 2.5 + rand() * 5;
          a.state = a.state === 'graze' ? (rand() < 0.55 ? 'wander' : 'graze') : 'graze';
          if (a.state === 'wander') {
            const ang = rand() * Math.PI * 2, rr = rand() * a.homeR;
            a.target = { x: a.home.x + Math.cos(ang) * rr, z: a.home.z + Math.sin(ang) * rr };
          }
        }
        if (a.state === 'wander' && a.target) {
          const dx = a.target.x - p.x, dz = a.target.z - p.z, d = Math.hypot(dx, dz);
          if (d < 0.6) { a.state = 'graze'; a.stateT = 2 + rand() * 3; }
          else { a.heading = Math.atan2(dx, dz); a.speed = lerp(a.speed, a.kind === 'rabbit' ? 1.3 : 0.75, dt * 2); }
        } else if (a.state === 'graze') a.speed = lerp(a.speed, 0, dt * 3);
        // spook if the player runs close
        if (distPlayer < (a.kind === 'rabbit' ? 4 : 6.5) && ctx.playerSpeed > 2.6) a.fleeT = Math.max(a.fleeT, 1.6);
      }

      // integrate + animate
      let dh = a.heading - a.root.rotation.y;
      while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
      a.root.rotation.y += dh * Math.min(1, dt * 4);
      p.x += Math.sin(a.root.rotation.y) * a.speed * dt;
      p.z += Math.cos(a.root.rotation.y) * a.speed * dt;
      const rr = Math.hypot(p.x, p.z);
      if (rr > 108) { p.x *= 108 / rr; p.z *= 108 / rr; a.heading += Math.PI; }
      p.y = world.heightAt(p.x, p.z);
      const sw = Math.sin(a.phase * 3.1) * clamp(a.speed * 0.24, 0, 0.55);
      a.legs[0].root.rotation.x = sw; a.legs[3].root.rotation.x = sw;
      a.legs[1].root.rotation.x = -sw; a.legs[2].root.rotation.x = -sw;
      a.legs.forEach((l) => { l.knee.rotation.x = Math.max(0, -sw) * 0.7; });
      const graze = a.state === 'graze' && a.kind !== 'wolf';
      const neckTarget = (a.neckBase ?? 0) + (graze ? (a.kind === 'deer' ? 1.05 : 0.5) : 0);
      a.neck.rotation.x = lerp(a.neck.rotation.x, neckTarget, dt * 2);
      a.body.position.y = a.bodyH + Math.abs(Math.sin(a.phase * 3.1)) * clamp(a.speed * 0.02, 0, 0.05) + Math.sin(t * 1.4 + a.phase) * 0.008;
      if (a.kind === 'rabbit' && a.speed > 0.4) a.body.position.y = a.bodyH + Math.abs(Math.sin(a.phase * 5.2)) * 0.13;
      if (a.earL) a.earL.rotation.z = (a.kind === 'moose' ? 0.5 : 0.7) + Math.sin(t * 0.9 + a.phase * 3) * 0.08 + (Math.sin(t * 7 + a.phase * 9) > 0.96 ? 0.3 : 0);
      if (a.tail) a.tail.rotation.y = Math.sin(t * 2.2 + a.phase * 2) * 0.25;
    }
  }

  return { group, list, wolves, drops, kill, update };
}
