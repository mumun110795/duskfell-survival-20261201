// Deterministic screenshot staging: ?shot=cover|hunt|camp|title&seed=N.
// Every action shot is staged OVER THE HUNTER'S SHOULDER, his back to the
// camera, facing the animal — never face-to-camera.
import * as THREE from '../vendor/three.module.min.js';

function place(a, world, x, z, heading) {
  a.root.position.set(x, world.heightAt(x, z), z);
  a.root.rotation.y = heading;
  a.state = 'staged'; a.speed = 0;
}
function settlePlayer(player, yaw, aim, draw) {
  player.yaw = yaw; player.drawing = draw;
  for (let i = 0; i < 14; i++) player.update(0.05, {}, yaw, aim);
}

export function stageShot(name, ctx) {
  const { world, animals, player, survival: S, hud, camera } = ctx;
  const out = { dof: false, focus: 12, range: 16, cocMax: 0.0075, name };
  const setInv = (inv, day, objective, meters = {}) => {
    Object.assign(S.inv, inv); S.day = day; S.objective = objective;
    Object.assign(S, meters);
    S.started = true; S.frozen = true;
  };
  const camBehind = (px, pz, yaw, dist, up, right, target) => {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const gx = px - fx * dist + rx * right, gz = pz - fz * dist + rz * right;
    out.camPos = new THREE.Vector3(gx, world.heightAt(gx, gz) + up, gz);
    out.camTarget = target;
  };

  if (name === 'cover') {
    S.tod = 17.55;
    setInv({ wood: 7, stone: 4, berries: 3, raw: 1, cooked: 1, arrows: 5 }, 1,
      'Build a campfire before dark — wolves hunt at night', { health: 100, hunger: 78, warmth: 84, stamina: 92 });
    const moose = animals.list.find((a) => a.kind === 'moose');
    const px = 6, pz = 3, mx = -3.6, mz = -4.2;
    const viewYaw = Math.atan2(mx - px, mz - pz);
    place(moose, world, mx, mz, viewYaw + Math.PI / 2 + 0.22); // broadside, head turned a touch toward us
    moose.neck.rotation.x = moose.neckBase - 0.18;             // head up, alert
    player.pos.set(px, world.heightAt(px, pz), pz);
    settlePlayer(player, viewYaw, 1, 0.85);
    // rear three-quarter camera: from his right-rear, so the drawn bow, the
    // string triangle and the nocked arrow read in profile against the meadow
    {
      const cy = viewYaw - 0.58;
      const fx = Math.sin(cy), fz = Math.cos(cy), rx = Math.cos(cy), rz = -Math.sin(cy);
      const gx = px - fx * 3.35 + rx * 0.5, gz = pz - fz * 3.35 + rz * 0.5;
      out.camPos = new THREE.Vector3(gx, world.heightAt(gx, gz) + 1.58, gz);
      out.camTarget = new THREE.Vector3(mx, world.heightAt(mx, mz) + 1.4, mz);
    }
    // polish round: barely-there DoF — focus sits on the moose, the hunter's
    // shoulder and bow stay defined, only the far tree line softens a touch
    out.dof = true; out.focus = out.camPos.distanceTo(out.camTarget); out.range = 42; out.cocMax = 0.0018;
  } else if (name === 'hunt') {
    S.tod = 9.4;
    setInv({ wood: 4, stone: 2, berries: 1, raw: 0, cooked: 0, arrows: 4 }, 1,
      'Gather wood and stone — night comes fast in Duskfell', { health: 100, hunger: 88, warmth: 95, stamina: 100 });
    const deer = animals.list.find((a) => a.kind === 'deer');
    const px = -6.0, pz = 17.0, dx = -10.8, dz = 12.2;
    const viewYaw = Math.atan2(dx - px, dz - pz);
    place(deer, world, dx, dz, viewYaw + Math.PI / 2 - 0.3);
    deer.neck.rotation.x = deer.neckBase + 1.0;                // head dropped — struck
    deer.legs[0].root.rotation.x = 0.6;                        // front leg buckled
    deer.body.rotation.x = 0.045; deer.body.position.y = deer.bodyH - 0.05;
    player.pos.set(px, world.heightAt(px, pz), pz);
    settlePlayer(player, viewYaw, 0, 0);
    camBehind(px, pz, viewYaw, 3.3, 1.66, 0.85,
      new THREE.Vector3(dx, world.heightAt(dx, dz) + 0.95, dz));
    // the arrow, lodged in the flank on the CAMERA side, fletching toward us
    const arrow = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.78, 6),
      new THREE.MeshStandardMaterial({ color: 0x8a683c, roughness: 0.6 }));
    shaft.rotation.x = Math.PI / 2; arrow.add(shaft);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.09, 0.13),
      new THREE.MeshStandardMaterial({ color: 0xc34a32, roughness: 0.8 }));
    fl.position.z = 0.32; arrow.add(fl);
    const toCam = out.camPos.clone().sub(deer.root.position); toCam.y = 0; toCam.normalize();
    arrow.position.copy(deer.root.position).addScaledVector(toCam, 0.30);
    arrow.position.y = deer.root.position.y + 1.04;
    arrow.lookAt(arrow.position.clone().addScaledVector(toCam, 1).add(new THREE.Vector3(0, 0.35, 0)));
    ctx.scene.add(arrow);
    out.dof = true; out.focus = out.camPos.distanceTo(out.camTarget); out.range = 30; out.cocMax = 0.0032;
  } else if (name === 'camp') {
    S.tod = 23.15;
    setInv({ wood: 3, stone: 2, berries: 2, raw: 2, cooked: 1, arrows: 3 }, 2,
      'Stay near the fire until dawn', { health: 86, hunger: 54, warmth: 71, stamina: 88 });
    const fx = 5.2, fz = 29.8;
    S.placeFire(fx, fz, true);
    S.placeLeanTo(1.4, 28.2, 1.31, true);
    const px = 3.2, pz = 33.5;
    const viewYaw = Math.atan2(13.5 - px, 23 - pz);
    player.pos.set(px, world.heightAt(px, pz), pz);
    settlePlayer(player, viewYaw, 0, 0);
    const w1 = animals.wolves[0], w2 = animals.wolves[1];
    place(w1, world, 13.5, 23, Math.atan2(px - 13.5, pz - 23));
    place(w2, world, 17, 26, Math.atan2(px - 17, pz - 26));
    for (const w of [w1, w2]) if (w.eyes) {
      w.eyes[0].material.emissiveIntensity = 3.2; w.eyes[2].material.emissiveIntensity = 3.2;
      w.eyes[1].material.opacity = 0.95; w.eyes[3].material.opacity = 0.95;
      w.eyes[1].scale.setScalar(0.34); w.eyes[3].scale.setScalar(0.34);
    }
    camBehind(px, pz, viewYaw, 3.9, 1.7, 0.75,
      new THREE.Vector3(11, world.heightAt(11, 25) + 0.9, 25));
    out.dof = true;
    out.focus = out.camPos.distanceTo(new THREE.Vector3(fx, world.heightAt(fx, fz) + 0.6, fz));
    out.range = 13;
  } else { // title
    S.tod = 6.4;
    setInv({ wood: 0, stone: 0, berries: 2, raw: 0, cooked: 0, arrows: 6 }, 1, '', {});
    S.started = false;
    const moose = animals.list.find((a) => a.kind === 'moose');
    place(moose, world, 4, -2, 2.2);
    moose.neck.rotation.x = moose.neckBase + 0.42;             // grazing
    const deer = animals.list.find((a) => a.kind === 'deer');
    place(deer, world, -25, 15, -0.8);
    deer.neck.rotation.x = deer.neckBase + 0.9;
    player.pos.set(4, world.heightAt(4, 34), 34);
    settlePlayer(player, Math.PI, 0, 0);
    const cx = 16, cz = 40;
    out.camPos = new THREE.Vector3(cx, world.heightAt(cx, cz) + 7.5, cz);
    out.camTarget = new THREE.Vector3(-14, world.heightAt(-14, -4) + 1.0, -4);
    hud.showTitle(true);
  }
  if (out.camPos) { camera.position.copy(out.camPos); camera.lookAt(out.camTarget); }
  return out;
}
