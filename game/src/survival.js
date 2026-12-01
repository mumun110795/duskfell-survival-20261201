// Survival simulation: meters, day cycle, gathering, crafting, building
// (campfire / lean-to), cooking, wolf damage, death and dawn regrowth.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smoothstep } from './rng.js';

export const DAY_LEN = 300; // seconds per full day
export function dayPhase(tod) {
  // tod in hours 0..24 -> sun elevation + night blend
  const ang = ((tod - 6) / 24) * Math.PI * 2;
  const elev = Math.sin(ang);
  const nightMix = smoothstep(0.06, -0.14, elev);
  return { elev, nightMix, isNight: elev < -0.02 };
}

export function createSurvival({ world, animals, player, audio }) {
  const S = {
    started: false, dead: false, day: 1, tod: 8.2,
    health: 100, hunger: 82, warmth: 88, stamina: 100,
    inv: { wood: 0, stone: 0, berries: 2, raw: 0, cooked: 0, arrows: 6 },
    fires: [], leanTos: [], time: 0, biteCd: new Map(), gatherCd: 0,
    objective: 'Gather wood and stone — night comes fast in Duskfell',
  };
  const fireLightPool = [];

  function buildFireMesh() {
    const g = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x77756e, roughness: 1 });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), stoneMat);
      s.position.set(Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5); s.castShadow = true; g.add(s);
    }
    const logMat = new THREE.MeshStandardMaterial({ color: 0x4c3822, roughness: 1 });
    for (let i = 0; i < 3; i++) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.62, 6), logMat);
      l.rotation.z = Math.PI / 2; l.rotation.y = (i / 3) * Math.PI; l.position.y = 0.09; g.add(l);
    }
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xff9a3c });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 8), flameMat);
    flame.position.y = 0.36; g.add(flame);
    const flame2 = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.4, 8), new THREE.MeshBasicMaterial({ color: 0xffd97a }));
    flame2.position.y = 0.34; g.add(flame2);
    const light = new THREE.PointLight(0xff8f4d, 14, 13, 1.8);
    light.position.y = 0.7; g.add(light);
    return { group: g, flame, flame2, light };
  }
  function buildLeanToMesh() {
    // classic lean-to silhouette: two upright front poles, a ridge pole, and
    // one slanted thatch roof falling to a low back — open at the front.
    const g = new THREE.Group();
    const logMat = new THREE.MeshStandardMaterial({ color: 0x5d4630, roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4c6030, roughness: 1 });
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.45, 7), logMat);
      p.position.set(1.05 * s, 0.72, 0.8); p.castShadow = true; g.add(p);
      const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.35, 7), logMat);
      stub.position.set(1.05 * s, 0.17, -0.85); g.add(stub);
    }
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 7), logMat);
    ridge.rotation.z = Math.PI / 2; ridge.position.set(0, 1.45, 0.8); ridge.castShadow = true; g.add(ridge);
    const slope = Math.atan2(1.45 - 0.32, 0.8 + 0.85);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.06, 2.0), logMat);
    roof.position.set(0, 0.88, -0.02); roof.rotation.x = slope; roof.castShadow = true; g.add(roof);
    const thatch = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.05, 2.06), leafMat);
    thatch.position.set(0, 0.93, -0.02); thatch.rotation.x = slope; thatch.castShadow = true; g.add(thatch);
    return g;
  }

  S.placeFire = (x, z, silent = false) => {
    const f = buildFireMesh();
    f.group.position.set(x, world.heightAt(x, z), z);
    world.group.add(f.group);
    S.fires.push({ x, z, ...f, seed: Math.random() * 10 });
    if (!silent) audio.craft();
    return S.fires[S.fires.length - 1];
  };
  S.placeLeanTo = (x, z, ry = 0, silent = false) => {
    const m = buildLeanToMesh();
    m.position.set(x, world.heightAt(x, z), z); m.rotation.y = ry;
    world.group.add(m);
    S.leanTos.push({ x, z });
    if (!silent) audio.craft();
  };

  S.nearestFire = (pos) => {
    let best = 1e9;
    for (const f of S.fires) best = Math.min(best, Math.hypot(pos.x - f.x, pos.z - f.z));
    return best;
  };
  const inShelter = (pos) => S.leanTos.some((l) => Math.hypot(pos.x - l.x, pos.z - l.z) < 2.8);

  S.interactPrompt = (pos) => {
    for (const d of animals.drops) if (!d.taken && Math.hypot(pos.x - d.mesh.position.x, pos.z - d.mesh.position.z) < 2.2) return { label: 'Take raw meat', act: 'meat', ref: d };
    for (const b of world.berryBushes) if (b.has && Math.hypot(pos.x - b.x, pos.z - b.z) < b.r + 1.5) return { label: 'Pick berries', act: 'berries', ref: b };
    if (S.inv.raw > 0 && S.nearestFire(pos) < 2.6) return { label: 'Cook meat on the fire', act: 'cook' };
    for (const t of world.pineSpots) if (Math.hypot(pos.x - t.x, pos.z - t.z) < 3.1) return { label: 'Chop wood', act: 'wood' };
    for (const t of world.rockSpots) if (Math.hypot(pos.x - t.x, pos.z - t.z) < t.r + 1.7) return { label: 'Gather stone', act: 'stone' };
    return null;
  };
  S.doInteract = (pos) => {
    const p = S.interactPrompt(pos);
    if (!p || S.gatherCd > 0) return;
    S.gatherCd = 0.45;
    if (p.act === 'meat') { p.ref.taken = true; p.ref.mesh.visible = false; S.inv.raw++; audio.pickup(); }
    else if (p.act === 'berries') { p.ref.has = false; world.setBerriesVisible(p.ref, false); S.inv.berries += 2; audio.pickup(); }
    else if (p.act === 'cook') { S.inv.raw--; S.inv.cooked++; audio.eat(); }
    else if (p.act === 'wood') { S.inv.wood++; audio.craft(); }
    else if (p.act === 'stone') { S.inv.stone++; audio.craft(); }
  };

  S.craft = (n, pos, yaw) => {
    const inv = S.inv;
    if (n === 1 && inv.wood >= 1 && inv.stone >= 1) { inv.wood--; inv.stone--; inv.arrows += 3; audio.craft(); return 'Crafted 3 arrows'; }
    if (n === 2 && inv.wood >= 3 && inv.stone >= 2) {
      inv.wood -= 3; inv.stone -= 2;
      S.placeFire(pos.x + Math.sin(yaw) * 1.7, pos.z + Math.cos(yaw) * 1.7);
      return 'Campfire built — warmth and cooking';
    }
    if (n === 3 && inv.wood >= 5) {
      inv.wood -= 5;
      S.placeLeanTo(pos.x + Math.sin(yaw) * 2.2, pos.z + Math.cos(yaw) * 2.2, yaw + Math.PI);
      return 'Lean-to built — shelter for the night';
    }
    return 'Not enough materials';
  };
  S.eat = () => {
    const inv = S.inv;
    if (inv.cooked > 0) { inv.cooked--; S.hunger = clamp(S.hunger + 55, 0, 100); }
    else if (inv.raw > 0) { inv.raw--; S.hunger = clamp(S.hunger + 24, 0, 100); }
    else if (inv.berries > 0) { inv.berries--; S.hunger = clamp(S.hunger + 16, 0, 100); }
    else return 'Nothing to eat';
    audio.eat(); return null;
  };

  S.onWolfBite = (wolf) => {
    const last = S.biteCd.get(wolf) || 0;
    if (S.time - last < 1.7 || S.dead) return;
    S.biteCd.set(wolf, S.time);
    S.health = clamp(S.health - 12, 0, 100);
    audio.hurt(); audio.growl();
    S.hurtFlash = 1;
  };
  S.onAnimalHit = (a) => {
    a.hp--; a.fleeT = Math.max(a.fleeT, 3.2);
    audio.hitFlesh();
    if (a.hp <= 0) { animals.kill(a); }
    S.hitFlash = 1;
  };

  let wasNight = false;
  S.update = (dt) => {
    if (!S.started || S.dead) return;
    if (S.frozen) { // shot staging: keep the fire alive and the phase honest, nothing else moves
      S.time += dt;
      S.phase = dayPhase(S.tod);
      for (const f of S.fires) {
        const fl = 0.9 + Math.sin(S.time * 11 + f.seed * 7) * 0.12 + Math.sin(S.time * 23 + f.seed) * 0.07;
        f.flame.scale.set(fl, 0.9 + Math.sin(S.time * 13 + f.seed * 3) * 0.18, fl);
        f.flame2.scale.set(fl, 0.85 + Math.cos(S.time * 17 + f.seed) * 0.2, fl);
        f.light.intensity = 13 + Math.sin(S.time * 12 + f.seed * 9) * 2.4;
      }
      return;
    }
    S.time += dt; S.gatherCd = Math.max(0, S.gatherCd - dt);
    const prevTod = S.tod;
    S.tod += (dt / DAY_LEN) * 24;
    if (S.tod >= 24) { S.tod -= 24; }
    if (prevTod < 6 && S.tod >= 6 || (prevTod > S.tod && S.tod >= 6)) { /* dawn handled below */ }
    const ph = dayPhase(S.tod);
    if (ph.isNight && !wasNight) { /* dusk falls */ }
    if (!ph.isNight && wasNight && S.tod > 5 && S.tod < 12) {
      S.day++;
      for (const b of world.berryBushes) if (!b.has) { b.has = true; world.restoreBerries(b); }
      audio.dawn();
      S.objective = 'Day ' + S.day + ' — hunt, gather, and be ready for dark';
    }
    wasNight = ph.isNight;

    const pos = player.pos;
    // hunger / warmth / stamina / health
    S.hunger = clamp(S.hunger - dt * (100 / (DAY_LEN * 0.85)), 0, 100);
    const fireD = S.nearestFire(pos);
    let warmTarget = lerp(18, 100, clamp(ph.elev * 1.6 + 0.45, 0, 1));
    if (fireD < 6) warmTarget = 100;
    if (inShelter(pos) && ph.isNight) warmTarget = Math.max(warmTarget, 62);
    const pd = Math.hypot(pos.x - (-20), pos.z - 6);
    if (pd < 9.5) warmTarget = Math.min(warmTarget, 30); // wading in the pond
    S.warmth = clamp(S.warmth + (warmTarget - S.warmth) * dt * 0.05 - (ph.isNight ? dt * 0.55 : 0), 0, 100);
    if (player.sprinting) S.stamina = clamp(S.stamina - dt * 16, 0, 100);
    else if (player.drawing > 0.1) S.stamina = clamp(S.stamina - dt * 4, 0, 100);
    else S.stamina = clamp(S.stamina + dt * 11, 0, 100);
    if (S.hunger <= 0) S.health -= dt * 1.5;
    if (S.warmth <= 12) S.health -= dt * 1.8;
    if (S.hunger > 35 && S.warmth > 35 && S.health > 0) S.health = clamp(S.health + dt * 0.55, 0, 100);
    S.health = clamp(S.health, 0, 100);
    S.hurtFlash = Math.max(0, (S.hurtFlash || 0) - dt * 2);
    S.hitFlash = Math.max(0, (S.hitFlash || 0) - dt * 3);
    if (S.health <= 0 && !S.dead) { S.dead = true; audio.death(); }

    // objective hints
    if (S.day === 1 && S.fires.length === 0 && ph.elev < 0.25 && S.tod > 12) S.objective = 'Build a campfire before dark — wolves hunt at night';
    if (ph.isNight && fireD > 7) S.objective = 'Stay near the fire until dawn';

    // fire visuals
    for (const f of S.fires) {
      const fl = 0.9 + Math.sin(S.time * 11 + f.seed * 7) * 0.12 + Math.sin(S.time * 23 + f.seed) * 0.07;
      f.flame.scale.set(fl, 0.9 + Math.sin(S.time * 13 + f.seed * 3) * 0.18, fl);
      f.flame2.scale.set(fl, 0.85 + Math.cos(S.time * 17 + f.seed) * 0.2, fl);
      f.light.intensity = 13 + Math.sin(S.time * 12 + f.seed * 9) * 2.4;
      f.flame.material.color.setHSL(0.075, 0.92, 0.5 + ph.nightMix * 0.06);
    }
    S.phase = ph;
    void fireLightPool;
  };
  return S;
}
