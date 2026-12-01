// DUSKFELL — boot, environment (sun/sky/fog/IBL), input, camera, game loop.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp } from './rng.js';
import { createWorld } from './world.js';
import { createAnimals } from './animals.js';
import { createPlayer } from './player.js';
import { createSurvival, dayPhase } from './survival.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { createPost } from './post.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = (parseInt(params.get('seed') || '1', 10) >>> 0) || 1;
const shotName = params.get('shot');

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
// still captures pass &hq=1 and run at deviceScaleFactor 2: render up to 2x
// so the downscaled JPEG keeps real detail instead of a 1x upscale's softness
renderer.setPixelRatio(Math.min(devicePixelRatio, params.has('hq') ? 2 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xc3d5dd, 0.0035);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1200);
camera.position.set(10, 4, 44);

const world = createWorld(seed);
scene.add(world.group);
const animals = createAnimals(world, seed);
scene.add(animals.group);
const player = createPlayer(world, seed);
scene.add(player.group); scene.add(player.arrowsGroup);
const audio = createAudio();
const hud = createHud();
const survival = createSurvival({ world, animals, player, audio });
const post = createPost(renderer);
function syncPostSize() { // post chain must match the drawing buffer, not CSS px
  const s = new THREE.Vector2();
  renderer.getDrawingBufferSize(s);
  post.setSize(s.x, s.y);
}
syncPostSize();

// ---- image-based lighting from the game's own sky ---------------------------
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
{
  const envSky = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: world.skyUni,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 topColor, horizonColor, sunColor, sunDir; varying vec3 vDir;
        void main(){ float h = clamp(vDir.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
          float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
          col += sunColor * (pow(s, 200.0) * 1.2 + pow(s, 10.0) * 0.25);
          gl_FragColor = vec4(col, 1.0); }`,
    }));
  envScene.add(envSky);
  const gnd = new THREE.Mesh(new THREE.CircleGeometry(48, 24),
    new THREE.MeshBasicMaterial({ color: 0x44502e }));
  gnd.rotation.x = -Math.PI / 2; gnd.position.y = -2; envScene.add(gnd);
}
let envBucket = -1;
function refreshEnv(force = false) {
  const ph = dayPhase(survival.tod);
  const bucket = Math.round(ph.elev * 8);
  if (!force && bucket === envBucket) return;
  envBucket = bucket;
  const rt = pmrem.fromScene(envScene, 0.05);
  if (scene.environment) scene.environment.dispose();
  scene.environment = rt.texture;
}

// ---- time-of-day environment ------------------------------------------------
const STOPS = [ // elev, top, horizon, fog, fogDensity, sunColor, sunI, hemiI
  { e: -0.45, top: 0x04060f, hor: 0x0d1524, fog: 0x0b1220, d: 0.0056, sun: 0x8fb0e8, si: 0.0, hi: 0.30 },
  { e: -0.10, top: 0x131c3d, hor: 0x51382c, fog: 0x2c2530, d: 0.0058, sun: 0xff9a50, si: 0.25, hi: 0.26 },
  { e: 0.03, top: 0x39508c, hor: 0xffab5e, fog: 0xdd9a68, d: 0.0048, sun: 0xff9440, si: 2.1, hi: 0.44 },
  { e: 0.22, top: 0x3565a3, hor: 0xf3cf9e, fog: 0xd8c4a2, d: 0.0039, sun: 0xffc98a, si: 2.6, hi: 0.62 },
  { e: 0.60, top: 0x2f62a8, hor: 0xc8dfeb, fog: 0xc3d5dd, d: 0.0033, sun: 0xfff1d6, si: 2.8, hi: 0.75 },
];
const _c1 = new THREE.Color(), _c2 = new THREE.Color();
function palette(elev) {
  let a = STOPS[0], b = STOPS[STOPS.length - 1];
  for (let i = 0; i < STOPS.length - 1; i++) if (elev >= STOPS[i].e && elev <= STOPS[i + 1].e) { a = STOPS[i]; b = STOPS[i + 1]; break; }
  const t = clamp((elev - a.e) / Math.max(0.001, b.e - a.e), 0, 1);
  const mix = (ka, kb) => _c1.setHex(ka).lerp(_c2.setHex(kb), t).clone();
  return {
    top: mix(a.top, b.top), hor: mix(a.hor, b.hor), fog: mix(a.fog, b.fog),
    sun: mix(a.sun, b.sun), d: lerp(a.d, b.d, t), si: lerp(a.si, b.si, t), hi: lerp(a.hi, b.hi, t),
  };
}
const sunDir = new THREE.Vector3();
function applyEnv(focus) {
  const ph = dayPhase(survival.tod);
  const a = ((survival.tod - 6) / 12) * Math.PI; // 6h sunrise -> 18h sunset
  sunDir.set(Math.cos(a) * 0.82, Math.sin(a), 0.38).normalize();
  const pal = palette(ph.elev);
  world.skyUni.topColor.value.copy(pal.top);
  world.skyUni.horizonColor.value.copy(pal.hor);
  world.skyUni.sunColor.value.copy(pal.sun);
  world.skyUni.nightMix.value = ph.nightMix;
  if (ph.elev > -0.06) world.skyUni.sunDir.value.copy(sunDir);
  else world.skyUni.sunDir.value.set(-0.4, 0.55, -0.3).normalize(); // moon
  scene.fog.color.copy(pal.fog); scene.fog.density = pal.d;
  const sun = world.sun;
  if (ph.elev > -0.06) {
    sun.color.copy(pal.sun); sun.intensity = pal.si;
    sun.position.copy(focus).addScaledVector(sunDir, 150);
  } else {
    sun.color.setHex(0x8fb0e8); sun.intensity = 0.5;
    sun.position.copy(focus).add(new THREE.Vector3(-60, 90, -45));
  }
  // clouds follow the light: bright by day, near-gone at night
  for (const c of world.clouds) {
    c.material.color.copy(pal.top).lerp(_c2.setHex(0xffffff), 0.6 * (1 - ph.nightMix));
    c.material.opacity = lerp(0.16, 0.018, ph.nightMix);
  }
  sun.target.position.copy(focus);
  world.hemi.intensity = pal.hi;
  world.moon.intensity = 0;
  return ph;
}

// ---- input ------------------------------------------------------------------
const keys = {};
let camYaw = Math.PI, camPitch = 0.12, locked = false, mouseDown = false;
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (!survival.started || survival.dead || shotName) return;
  if (e.code === 'KeyE') survival.doInteract(player.pos);
  if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
    const msg = survival.craft(Number(e.code.slice(-1)), player.pos, player.yaw);
    if (msg) hud.toast(msg);
  }
  if (e.code === 'KeyQ') { const msg = survival.eat(); if (msg) hud.toast(msg); }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
renderer.domElement.addEventListener('click', () => {
  if (survival.started && !survival.dead && !shotName && !locked) renderer.domElement.requestPointerLock();
});
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
});
addEventListener('mousemove', (e) => {
  if (!locked) return;
  camYaw -= e.movementX * 0.0026;
  camPitch = clamp(camPitch - e.movementY * 0.0026, -0.5, 1.15);
});
addEventListener('mousedown', (e) => { if (locked && e.button === 0) { mouseDown = true; if (player.drawing === 0 && survival.inv.arrows > 0) audio.bowDraw(); } });
addEventListener('mouseup', (e) => {
  if (e.button !== 0) return;
  if (mouseDown && locked && survival.started && !survival.dead && player.drawing > 0.22 && survival.inv.arrows > 0) {
    survival.inv.arrows--;
    const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
    const origin = camera.position.clone().addScaledVector(dir, 1.1);
    player.spawnArrow(origin, dir, player.drawing);
    audio.bowRelease(player.drawing);
  }
  mouseDown = false; player.drawing = 0;
});
document.getElementById('play-btn').addEventListener('click', () => {
  audio.start();
  survival.started = true;
  hud.showTitle(false);
  renderer.domElement.requestPointerLock();
});
document.getElementById('restart-btn').addEventListener('click', () => location.reload());

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  syncPostSize();
});

// ---- camera -----------------------------------------------------------------
const camTarget = new THREE.Vector3(), camPos = new THREE.Vector3();
function updateCamera(dt) {
  const aim = player.drawing > 0.03;
  const dist = aim ? 2.0 : 4.3;
  const right = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw));
  camTarget.copy(player.pos).add(new THREE.Vector3(0, 1.58, 0)).addScaledVector(right, aim ? 0.62 : 0.3);
  const cp = Math.cos(camPitch), sp = Math.sin(camPitch);
  const back = new THREE.Vector3(Math.sin(camYaw) * cp, sp, Math.cos(camYaw) * cp);
  camPos.copy(camTarget).addScaledVector(back, -dist);
  const gy = world.heightAt(camPos.x, camPos.z) + 0.35;
  if (camPos.y < gy) camPos.y = gy;
  camera.position.lerp(camPos, shotName ? 1 : Math.min(1, dt * 14));
  camera.lookAt(camTarget.clone().addScaledVector(back, 6));
}

// ---- boot + loop --------------------------------------------------------------
const clock = new THREE.Clock();
let shotOpts = null, frames = 0;
if (shotName) {
  survival.started = true;
  shotOpts = stageShot(shotName, { world, animals, player, survival, hud, camera, scene });
  if (shotName !== 'title') {
    hud.showTitle(false);
    survival.update(0.016); // frozen: sets phase + fire
    hud.update(0, survival, null, shotName === 'cover' ? 0.85 : 0);
  }
  applyEnv(shotOpts.camTarget || new THREE.Vector3());
  refreshEnv(true);
} else {
  hud.showTitle(true);
  applyEnv(player.pos);
  refreshEnv(true);
}

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (shotName) {
    survival.update(dt); // frozen: fire + phase only
    world.update(dt, t, dayPhase(survival.tod));
    post.render(scene, camera, { dof: shotOpts.dof, focus: shotOpts.focus, range: shotOpts.range, cocMax: shotOpts.cocMax, time: t, bloom: 0.3 });
    if (++frames > 45) window.__ready = true;
    return;
  }

  // play mode
  const ph = dayPhase(survival.tod);
  if (mouseDown && survival.inv.arrows > 0 && survival.stamina > 2) {
    player.drawing = Math.min(1, player.drawing + dt / 0.85);
  } else if (!mouseDown) player.drawing = Math.max(0, player.drawing - dt / 0.25);
  const input = {
    f: keys.KeyW || keys.ArrowUp, b: keys.KeyS || keys.ArrowDown,
    l: keys.KeyA || keys.ArrowLeft, r: keys.KeyD || keys.ArrowRight,
    sprint: keys.ShiftLeft || keys.ShiftRight,
  };
  if (survival.started && !survival.dead) {
    player.update(dt, input, camYaw, player.drawing);
    survival.update(dt);
    animals.update(dt, {
      time: t, playerPos: player.pos, playerSpeed: player.speed, nightMix: ph.nightMix,
      onWolfBite: survival.onWolfBite,
    });
    player.updateArrows(dt, animals.list, survival.onAnimalHit);
  }
  const envPh = applyEnv(player.pos);
  refreshEnv();
  world.update(dt, t, envPh);
  updateCamera(dt);
  audio.update(dt, { nightMix: envPh.nightMix, nearFire: survival.fires.length ? clamp(1 - survival.nearestFire(player.pos) / 7, 0, 1) : 0, time: t });
  const prompt = survival.started && !survival.dead ? survival.interactPrompt(player.pos) : null;
  hud.update(dt, survival, prompt, player.drawing);
  if (survival.dead) { hud.showDeath(survival.day); document.exitPointerLock && document.exitPointerLock(); }
  post.render(scene, camera, { dof: false, time: t, bloom: 0.3 });
}
loop();
