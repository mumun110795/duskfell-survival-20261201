// All-synthesised WebAudio: wind, birds, fire crackle, bow, hits, growls.
// No audio files — everything is oscillators and shaped noise.
export function createAudio() {
  let ac = null, master, windGain, windFilter, started = false;
  const api = { muted: false };

  function noiseBuffer(sec = 2) {
    const buf = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  let sharedNoise;
  function burst({ dur = 0.15, freq = 800, q = 1, gain = 0.3, type = 'bandpass', sweep = 0 }) {
    if (!ac || api.muted) return;
    const src = ac.createBufferSource(); src.buffer = sharedNoise;
    src.playbackRate.value = 0.7 + Math.random() * 0.6;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + sweep), ac.currentTime + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(gain, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    src.connect(f).connect(g).connect(master);
    src.start(); src.stop(ac.currentTime + dur + 0.05);
  }
  function tone({ freq = 440, dur = 0.2, gain = 0.15, type = 'sine', sweep = 0, vib = 0 }) {
    if (!ac || api.muted) return;
    const o = ac.createOscillator(); o.type = type; o.frequency.value = freq;
    if (sweep) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + sweep), ac.currentTime + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(gain, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    let node = o;
    if (vib) {
      const lfo = ac.createOscillator(); lfo.frequency.value = vib;
      const lg = ac.createGain(); lg.gain.value = freq * 0.12;
      lfo.connect(lg).connect(o.frequency); lfo.start(); lfo.stop(ac.currentTime + dur);
    }
    node.connect(g).connect(master);
    o.start(); o.stop(ac.currentTime + dur + 0.05);
  }

  api.start = () => {
    if (started) { ac && ac.resume(); return; }
    started = true;
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0.85; master.connect(ac.destination);
    sharedNoise = noiseBuffer(2);
    // wind bed: looped noise through a wandering bandpass
    const src = ac.createBufferSource(); src.buffer = sharedNoise; src.loop = true;
    windFilter = ac.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 480; windFilter.Q.value = 0.6;
    windGain = ac.createGain(); windGain.gain.value = 0.05;
    src.connect(windFilter).connect(windGain).connect(master);
    src.start();
    api._windT = 0;
  };

  api.update = (dt, { nightMix = 0, nearFire = 0, time = 0 }) => {
    if (!ac) return;
    api._windT += dt;
    if (windFilter) {
      windFilter.frequency.value = 430 + Math.sin(time * 0.23) * 130 + Math.sin(time * 0.071) * 90;
      windGain.gain.value = 0.038 + nightMix * 0.02 + Math.sin(time * 0.4) * 0.008;
    }
    // birdsong in daylight, fire crackle when close to a lit fire
    if (Math.random() < dt * (nightMix < 0.3 ? 0.5 : 0.02)) {
      const base = 2100 + Math.random() * 1400;
      tone({ freq: base, dur: 0.09, gain: 0.035, sweep: 500 });
      setTimeout(() => tone({ freq: base * 1.1, dur: 0.07, gain: 0.028, sweep: -300 }), 110);
    }
    if (nearFire > 0 && Math.random() < dt * 7 * nearFire) {
      burst({ dur: 0.03 + Math.random() * 0.05, freq: 1400 + Math.random() * 1800, gain: 0.05 * nearFire, type: 'highpass' });
    }
  };

  api.bowDraw = () => burst({ dur: 0.25, freq: 300, gain: 0.05, type: 'lowpass' });
  api.bowRelease = (power) => {
    burst({ dur: 0.12, freq: 900, gain: 0.12 + power * 0.1, sweep: -500 });
    tone({ freq: 160 - power * 40, dur: 0.1, gain: 0.06, type: 'triangle', sweep: -60 });
  };
  api.hitFlesh = () => { burst({ dur: 0.14, freq: 240, gain: 0.3, type: 'lowpass' }); tone({ freq: 90, dur: 0.16, gain: 0.2, sweep: -40 }); };
  api.hitGround = () => burst({ dur: 0.07, freq: 500, gain: 0.08, type: 'lowpass' });
  api.pickup = () => { tone({ freq: 620, dur: 0.07, gain: 0.08, type: 'triangle' }); setTimeout(() => tone({ freq: 880, dur: 0.09, gain: 0.08, type: 'triangle' }), 60); };
  api.craft = () => { burst({ dur: 0.08, freq: 700, gain: 0.14 }); setTimeout(() => burst({ dur: 0.08, freq: 500, gain: 0.12 }), 90); };
  api.eat = () => burst({ dur: 0.12, freq: 350, gain: 0.1, type: 'lowpass' });
  api.growl = () => { tone({ freq: 68, dur: 0.9, gain: 0.22, type: 'sawtooth', vib: 9 }); burst({ dur: 0.7, freq: 200, gain: 0.1, type: 'lowpass' }); };
  api.hurt = () => { tone({ freq: 220, dur: 0.2, gain: 0.2, type: 'square', sweep: -120 }); };
  api.death = () => { tone({ freq: 196, dur: 1.4, gain: 0.2, type: 'triangle', sweep: -120 }); tone({ freq: 98, dur: 1.8, gain: 0.16, type: 'sine', sweep: -40 }); };
  api.dawn = () => { tone({ freq: 523, dur: 0.3, gain: 0.07, type: 'triangle' }); setTimeout(() => tone({ freq: 784, dur: 0.4, gain: 0.07, type: 'triangle' }), 160); };
  return api;
}
