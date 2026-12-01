// A small hand-rolled post chain: MSAA scene target -> bloom pyramid ->
// composite with warm film grade, vignette, grain, and (capture mode only)
// depth-of-field from a depth pre-pass.
import * as THREE from '../vendor/three.module.min.js';

const QUAD_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export function createPost(renderer) {
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadScene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
  quad.frustumCulled = false; quadScene.add(quad);

  let W = 0, H = 0, rtScene, rtDepth, bloomA, bloomB;
  function makeRT(w, h, opts = {}) {
    return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, ...opts });
  }
  function setSize(w, h) {
    W = w; H = h;
    rtScene?.dispose(); rtDepth?.dispose(); bloomA?.dispose(); bloomB?.dispose();
    rtScene = makeRT(w, h, { samples: 4 });
    rtDepth = makeRT(w, h, { samples: 0 });
    bloomA = makeRT(w >> 2, h >> 2); bloomB = makeRT(w >> 2, h >> 2);
  }

  const extractMat = new THREE.ShaderMaterial({
    vertexShader: QUAD_VS,
    fragmentShader: `uniform sampler2D t; varying vec2 vUv;
      void main(){ vec3 c = texture2D(t, vUv).rgb;
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        float k = smoothstep(0.72, 1.15, l);
        gl_FragColor = vec4(c * k, 1.0); }`,
    uniforms: { t: { value: null } }, depthTest: false, depthWrite: false,
  });
  const blurMat = new THREE.ShaderMaterial({
    vertexShader: QUAD_VS,
    fragmentShader: `uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
      void main(){
        vec3 s = texture2D(t, vUv).rgb * 0.227;
        s += texture2D(t, vUv + dir * 1.38).rgb * 0.316;
        s += texture2D(t, vUv - dir * 1.38).rgb * 0.316;
        s += texture2D(t, vUv + dir * 3.23).rgb * 0.070;
        s += texture2D(t, vUv - dir * 3.23).rgb * 0.070;
        gl_FragColor = vec4(s, 1.0); }`,
    uniforms: { t: { value: null }, dir: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false,
  });
  const compMat = new THREE.ShaderMaterial({
    vertexShader: QUAD_VS,
    fragmentShader: `
      uniform sampler2D tScene, tBloom, tDepth;
      uniform float uTime, uBloom, uDof, uFocus, uRange, uCocMax, uNear, uFar;
      varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float viewZ(float d){ return (uNear * uFar) / ((uFar - uNear) * d - uFar); }
      vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      vec3 toSRGB(vec3 c){ return mix(1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, c * 12.92, step(c, vec3(0.0031308))); }
      void main(){
        vec3 col = texture2D(tScene, vUv).rgb;
        if (uDof > 0.5) {
          float d = -viewZ(texture2D(tDepth, vUv).r);
          float coc = clamp(abs(d - uFocus) / uRange, 0.0, 1.0) * uCocMax;
          if (coc > 0.0004) {
            vec3 acc = col; float wsum = 1.0;
            for (int i = 0; i < 12; i++) {
              float a = float(i) * 2.39996;
              vec2 off = vec2(cos(a), sin(a)) * coc * (0.35 + 0.65 * fract(float(i) * 0.37));
              acc += texture2D(tScene, vUv + off).rgb; wsum += 1.0;
            }
            col = acc / wsum;
          }
        }
        col += texture2D(tBloom, vUv).rgb * uBloom;
        // warm split-tone grade
        float l = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(col, col * vec3(1.06, 1.0, 0.92), 0.5);
        col += (vec3(0.98, 0.87, 0.70) - vec3(0.5)) * pow(1.0 - l, 2.0) * 0.05;
        col = (col - 0.5) * 1.045 + 0.5;                       // gentle S-curve-ish contrast
        col = aces(col * 1.12);                                // filmic tonemap (scene target is linear HDR)
        col = toSRGB(col);
        float vig = smoothstep(1.25, 0.45, length(vUv - 0.5) * 1.6);
        col *= mix(0.72, 1.0, vig);
        col += (hash(vUv * (800.0 + fract(uTime) * 371.0)) - 0.5) * 0.028;  // grain
        gl_FragColor = vec4(col, 1.0);
      }`,
    uniforms: {
      tScene: { value: null }, tBloom: { value: null }, tDepth: { value: null },
      uTime: { value: 0 }, uBloom: { value: 0.32 }, uDof: { value: 0 },
      uFocus: { value: 12 }, uRange: { value: 16 }, uCocMax: { value: 0.0075 },
      uNear: { value: 0.1 }, uFar: { value: 400 },
    },
    depthTest: false, depthWrite: false,
  });
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });

  function pass(mat, target) {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  }
  return {
    setSize,
    render(scene, camera, { dof = false, focus = 12, range = 16, cocMax = 0.0075, time = 0, bloom = 0.32 } = {}) {
      if (dof) {
        scene.overrideMaterial = depthMat;
        renderer.setRenderTarget(rtDepth);
        renderer.render(scene, camera);
        scene.overrideMaterial = null;
      }
      renderer.setRenderTarget(rtScene);
      renderer.render(scene, camera);
      extractMat.uniforms.t.value = rtScene.texture;
      pass(extractMat, bloomA);
      const bw = W >> 2, bh = H >> 2;
      for (let i = 0; i < 2; i++) {
        blurMat.uniforms.t.value = bloomA.texture; blurMat.uniforms.dir.value.set(1 / bw, 0);
        pass(blurMat, bloomB);
        blurMat.uniforms.t.value = bloomB.texture; blurMat.uniforms.dir.value.set(0, 1 / bh);
        pass(blurMat, bloomA);
      }
      compMat.uniforms.tScene.value = rtScene.texture;
      compMat.uniforms.tBloom.value = bloomA.texture;
      compMat.uniforms.tDepth.value = rtDepth.texture;
      compMat.uniforms.uDof.value = dof ? 1 : 0;
      compMat.uniforms.uFocus.value = focus;
      compMat.uniforms.uRange.value = range;
      compMat.uniforms.uCocMax.value = cocMax;
      compMat.uniforms.uNear.value = camera.near; compMat.uniforms.uFar.value = camera.far;
      compMat.uniforms.uTime.value = time;
      compMat.uniforms.uBloom.value = bloom;
      pass(compMat, null);
      renderer.setRenderTarget(null);
    },
  };
}
