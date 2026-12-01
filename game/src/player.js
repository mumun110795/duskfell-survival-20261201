// The hunter: layered-clothing character model, third-person controller,
// bow with ballistic arrows. In shots he is always posed from behind.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp } from './rng.js';
import { clothTexture, furTexture } from './textures.js';

const sph = (mat, r, sx, sy, sz, x = 0, y = 0, z = 0, seg = 16) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(10, seg - 4)), mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true;
  return m;
};
const cyl = (mat, r1, r2, len, x = 0, y = 0, z = 0, seg = 10) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, len, seg), mat);
  m.position.set(x, y, z); m.castShadow = true;
  return m;
};

export function buildHunter(seed) {
  const jacket = new THREE.MeshStandardMaterial({ map: clothTexture(seed ^ 0x21, '#5c5a38'), roughness: 0.95 });
  const trouser = new THREE.MeshStandardMaterial({ map: clothTexture(seed ^ 0x22, '#4a3d2c'), roughness: 0.97 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.8 });
  const furM = new THREE.MeshStandardMaterial({ map: furTexture(seed ^ 0x23, '#7a6248', ['#8a7050', '#66522f']), roughness: 1 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc9a180, roughness: 0.65 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2e2620, roughness: 0.85 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x77542e, roughness: 0.7 });

  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);

  function leg(side) {
    const hip = new THREE.Group(); hip.position.set(0.11 * side, 0.98, 0); body.add(hip);
    hip.add(cyl(trouser, 0.075, 0.06, 0.46, 0, -0.23, 0));                    // thigh
    const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee);
    knee.add(cyl(trouser, 0.055, 0.045, 0.4, 0, -0.2, 0));                    // shin
    knee.add(cyl(leather, 0.05, 0.055, 0.16, 0, -0.42, 0));                   // gaiter
    const boot = sph(leather, 0.055, 0.9, 0.7, 1.7, 0, -0.5, 0.05); knee.add(boot);
    return { hip, knee };
  }
  const legL = leg(-1), legR = leg(1);

  const torso = new THREE.Group(); torso.position.y = 0.98; body.add(torso);
  torso.add(cyl(jacket, 0.205, 0.26, 0.6, 0, 0.3, 0, 12));                    // jacket
  torso.add(sph(jacket, 0.21, 1.05, 0.75, 0.9, 0, 0.58, 0));                 // shoulders
  torso.add(cyl(dark, 0.245, 0.25, 0.07, 0, 0.06, 0, 12));                   // belt
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xb8a24a, metalness: 0.7, roughness: 0.35 }));
  buckle.position.set(0, 0.06, 0.25); torso.add(buckle);
  const pouch = sph(leather, 0.07, 1, 1.2, 0.6, 0.17, 0.02, 0.16); torso.add(pouch);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.045, 8, 14), furM);
  collar.position.y = 0.62; collar.rotation.x = Math.PI / 2 - 0.25; collar.castShadow = true; torso.add(collar);
  // backpack + bedroll (the stills mostly see his back — dress it)
  torso.add(sph(leather, 0.16, 1.05, 1.35, 0.55, 0, 0.32, -0.24));
  const roll = cyl(furM, 0.048, 0.048, 0.36, 0, 0.52, -0.27); roll.rotation.z = Math.PI / 2; torso.add(roll);

  const headG = new THREE.Group(); headG.position.y = 0.72; torso.add(headG);
  headG.add(cyl(skin, 0.05, 0.055, 0.08, 0, -0.05, 0));                      // neck
  headG.add(sph(skin, 0.105, 0.92, 1.05, 0.98, 0, 0.06, 0));                 // face
  headG.add(sph(dark, 0.045, 1.1, 0.75, 1.2, 0, -0.035, 0.075));             // beard
  headG.add(sph(skin, 0.022, 1, 1.2, 1, 0, 0.045, 0.105, 8));                // nose
  headG.add(sph(dark, 0.013, 1, 1, 1, -0.038, 0.085, 0.092, 8));
  headG.add(sph(dark, 0.013, 1, 1, 1, 0.038, 0.085, 0.092, 8));
  const hood = sph(furM, 0.125, 1, 1.08, 1, 0, 0.085, -0.028);               // fur hood
  hood.scale.z = 1.02; headG.add(hood);
  const hoodRim = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.028, 8, 14), furM);
  hoodRim.position.set(0, 0.075, 0.03); hoodRim.rotation.x = 0.35; headG.add(hoodRim);

  function arm(side) {
    const sh = new THREE.Group(); sh.position.set(0.27 * side, 0.52, 0); torso.add(sh);
    sh.add(cyl(jacket, 0.055, 0.048, 0.34, 0, -0.17, 0));                    // upper arm
    const el = new THREE.Group(); el.position.y = -0.34; sh.add(el);
    el.add(cyl(jacket, 0.045, 0.04, 0.3, 0, -0.15, 0));                      // forearm
    el.add(sph(leather, 0.045, 0.9, 1.15, 0.9, 0, -0.33, 0));                // glove
    return { sh, el };
  }
  const armL = arm(-1), armR = arm(1);

  // bow, held in the left hand: limbs curve away from the archer (+Z local),
  // the string runs tip to tip and pulls back toward the archer when drawn.
  const bow = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.72, 0), new THREE.Vector3(0, -0.38, 0.10),
    new THREE.Vector3(0, 0, 0.145), new THREE.Vector3(0, 0.38, 0.10),
    new THREE.Vector3(0, 0.72, 0),
  ]);
  const limb = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.028, 6),
    new THREE.MeshStandardMaterial({ color: 0x8a6134, roughness: 0.62 }));
  limb.castShadow = true; bow.add(limb);
  const stringGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.72, 0), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.72, 0)]);
  const string = new THREE.Line(stringGeo, new THREE.LineBasicMaterial({ color: 0xe8e2d2 }));
  bow.add(string);
  const nock = new THREE.Group(); // the nocked arrow, visible while drawing
  const nShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.72, 5),
    new THREE.MeshStandardMaterial({ color: 0x8a683c, roughness: 0.6 }));
  nShaft.rotation.x = Math.PI / 2; nock.add(nShaft);
  const nTip = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.06, 6),
    new THREE.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 0.6, roughness: 0.4 }));
  nTip.rotation.x = Math.PI / 2; nTip.position.z = 0.38; nock.add(nTip);
  nock.position.z = 0.02; nock.visible = false; bow.add(nock);
  bow.position.set(0, -0.36, 0.06); armL.el.add(bow);

  // quiver on the back with four arrows
  const quiver = new THREE.Group(); quiver.position.set(0.13, 0.34, -0.30); quiver.rotation.z = 0.35; quiver.rotation.x = 0.15; torso.add(quiver);
  quiver.add(cyl(leather, 0.05, 0.042, 0.42, 0, 0, 0, 8));
  const fletchCols = [0xf2ede2, 0xc34a32, 0xf2ede2, 0xc34a32];
  for (let i = 0; i < 4; i++) {
    const a = cyl(wood, 0.008, 0.008, 0.34, (i - 1.5) * 0.022, 0.3, (i % 2) * 0.02 - 0.01, 5);
    quiver.add(a);
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.07, 0.035),
      new THREE.MeshStandardMaterial({ color: fletchCols[i], roughness: 0.8 }));
    f.position.set((i - 1.5) * 0.022, 0.44, (i % 2) * 0.02 - 0.01); quiver.add(f);
  }

  return { root, body, torso, headG, legL, legR, armL, armR, bow, string, nock, parts: { jacket, leather } };
}

export function createPlayer(world, seed) {
  const hunter = buildHunter(seed);
  const pos = new THREE.Vector3(4, 0, 34);
  pos.y = world.heightAt(pos.x, pos.z);
  hunter.root.position.copy(pos);
  const arrows = [];
  const arrowGroup = new THREE.Group();
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0x8a683c, roughness: 0.6 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 0.6, roughness: 0.4 });

  const api = {
    group: hunter.root, hunter, pos, yaw: Math.PI, speed: 0, sprinting: false,
    drawing: 0, // 0..1 bow draw
    arrowsGroup: arrowGroup,
    spawnArrow(origin, dir, power) {
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.72, 6), shaftMat);
      shaft.rotation.x = Math.PI / 2; g.add(shaft);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.07, 6), tipMat);
      tip.rotation.x = Math.PI / 2; tip.position.z = 0.39; g.add(tip);
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.06, 0.09),
        new THREE.MeshStandardMaterial({ color: 0xc34a32, roughness: 0.8 }));
      fl.position.z = -0.3; g.add(fl);
      g.position.copy(origin);
      g.lookAt(origin.clone().add(dir));
      arrowGroup.add(g);
      arrows.push({ mesh: g, vel: dir.clone().multiplyScalar(17 + 23 * power), alive: true, stuck: 0 });
    },
    updateArrows(dt, animals, onHit) {
      for (const a of arrows) {
        if (!a.alive) { a.stuck += dt; continue; }
        a.vel.y -= 6.4 * dt;
        a.mesh.position.addScaledVector(a.vel, dt);
        const p = a.mesh.position;
        a.mesh.lookAt(p.clone().add(a.vel));
        let hit = false;
        for (const an of animals) {
          if (an.dead) continue;
          const c = an.root.position;
          const dx = p.x - c.x, dz = p.z - c.z, dy = p.y - (c.y + an.bodyH * 0.92);
          if (dx * dx + dz * dz < (an.radius + 0.12) ** 2 && Math.abs(dy) < an.bodyH * 0.62) {
            onHit(an, a); hit = true; break;
          }
        }
        const gy = world.heightAt(p.x, p.z);
        if (hit || p.y <= gy + 0.02) {
          a.alive = false;
          if (!hit) p.y = gy + 0.02;
        }
        if (Math.abs(p.x) > 130 || Math.abs(p.z) > 130) a.alive = false, a.stuck = 99;
      }
      for (let i = arrows.length - 1; i >= 0; i--) if (arrows[i].stuck > 25) {
        arrowGroup.remove(arrows[i].mesh); arrows.splice(i, 1);
      }
    },
    // locomotion + posing; input = {f,b,l,r,sprint}, facing = movement/camera yaw
    update(dt, input, camYaw, aiming) {
      const f = (input.f ? 1 : 0) - (input.b ? 1 : 0);
      const s = (input.r ? 1 : 0) - (input.l ? 1 : 0);
      const moving = f !== 0 || s !== 0;
      const wantSpeed = aiming > 0.1 ? 1.6 : input.sprint ? 5.4 : 3.1;
      api.sprinting = !!input.sprint && moving;
      api.speed = lerp(api.speed, moving ? wantSpeed : 0, dt * 7);
      if (moving) {
        const dir = Math.atan2(s, f) + camYaw;
        const targetYaw = aiming > 0.1 ? camYaw : dir;
        let dh = targetYaw - api.yaw;
        while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
        api.yaw += dh * Math.min(1, dt * 10);
        pos.x += Math.sin(dir) * api.speed * dt;
        pos.z += Math.cos(dir) * api.speed * dt;
      } else if (aiming > 0.1) {
        let dh = camYaw - api.yaw;
        while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
        api.yaw += dh * Math.min(1, dt * 10);
      }
      // pond wading slows you
      const pd = Math.hypot(pos.x - (-20), pos.z - 6);
      if (pd < 10) { pos.x -= Math.sin(api.yaw) * 0; }
      // collide with pines/rocks, clamp to the valley
      for (const t of world.pineSpots) {
        const dx = pos.x - t.x, dz = pos.z - t.z, d2 = dx * dx + dz * dz, rr = t.r + 0.3;
        if (d2 < rr * rr && d2 > 0.0001) { const d = Math.sqrt(d2); pos.x = t.x + (dx / d) * rr; pos.z = t.z + (dz / d) * rr; }
      }
      for (const t of world.rockSpots) {
        const dx = pos.x - t.x, dz = pos.z - t.z, d2 = dx * dx + dz * dz, rr = t.r + 0.25;
        if (d2 < rr * rr && d2 > 0.0001) { const d = Math.sqrt(d2); pos.x = t.x + (dx / d) * rr; pos.z = t.z + (dz / d) * rr; }
      }
      const rr = Math.hypot(pos.x, pos.z);
      if (rr > 106) { pos.x *= 106 / rr; pos.z *= 106 / rr; }
      pos.y = world.heightAt(pos.x, pos.z);
      hunter.root.position.copy(pos);
      hunter.root.rotation.y = api.yaw;

      // pose: walk cycle, idle breathing, bow aim
      const t = performance.now() / 1000;
      const ph = t * (2.1 + api.speed * 1.35);
      const sw = Math.sin(ph) * clamp(api.speed * 0.16, 0, 0.62);
      hunter.legL.hip.rotation.x = sw; hunter.legR.hip.rotation.x = -sw;
      hunter.legL.knee.rotation.x = Math.max(0, -sw) * 0.8; hunter.legR.knee.rotation.x = Math.max(0, sw) * 0.8;
      hunter.body.position.y = Math.abs(Math.sin(ph)) * clamp(api.speed * 0.012, 0, 0.05) + Math.sin(t * 1.6) * 0.006;
      const aim = aiming;
      // left arm: carries the bow — swings when walking, extends when aiming
      hunter.armL.sh.rotation.x = lerp(hunter.armL.sh.rotation.x, aim > 0.05 ? -1.5 : sw * 0.6, dt * 9);
      hunter.armL.el.rotation.x = lerp(hunter.armL.el.rotation.x, aim > 0.05 ? -0.06 : -0.25 - Math.max(0, sw) * 0.3, dt * 9);
      // right arm: draws the string to the cheek when aiming
      hunter.armR.sh.rotation.x = lerp(hunter.armR.sh.rotation.x, aim > 0.05 ? -0.62 : -sw * 0.6, dt * 9);
      hunter.armR.sh.rotation.z = lerp(hunter.armR.sh.rotation.z, aim > 0.05 ? -0.68 : 0, dt * 9);
      hunter.armR.el.rotation.x = lerp(hunter.armR.el.rotation.x, aim > 0.05 ? -2.15 : -0.3 - Math.max(0, -sw) * 0.3, dt * 9);
      hunter.torso.rotation.x = lerp(hunter.torso.rotation.x, aim * 0.06 + clamp(api.speed * 0.008, 0, 0.03), dt * 8);
      // bow string + nocked arrow follow the draw
      const pts = hunter.string.geometry.attributes.position;
      pts.setXYZ(1, 0, 0, -api.drawing * 0.34);
      pts.needsUpdate = true;
      hunter.nock.visible = api.drawing > 0.02;
      hunter.nock.position.z = 0.02 - api.drawing * 0.3;
      // keep the bow upright in the hand whatever the arm is doing: cancel the
      // arm chain's pitch so the bow's plane stays vertical, limbs up/down.
      hunter.bow.rotation.x = -(hunter.armL.sh.rotation.x + hunter.armL.el.rotation.x) + 0.08;
    },
  };
  return api;
}
