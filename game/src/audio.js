// Synthesized sound effects and ambience with WebAudio; no audio files.
export function createAudio() {
  let ctx = null, master = null, muted = false, rainGain = null, fireGain = null;
  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
      startLoops();
      return true;
    } catch (e) { return false; }
  }
  function noiseBuffer() {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  function startLoops() {
    const buf = noiseBuffer();
    const rain = ctx.createBufferSource(); rain.buffer = buf; rain.loop = true;
    const rf = ctx.createBiquadFilter(); rf.type = "lowpass"; rf.frequency.value = 1400;
    rainGain = ctx.createGain(); rainGain.gain.value = 0;
    rain.connect(rf); rf.connect(rainGain); rainGain.connect(master); rain.start();
    const fire = ctx.createBufferSource(); fire.buffer = buf; fire.loop = true; fire.playbackRate.value = 0.4;
    const ff = ctx.createBiquadFilter(); ff.type = "lowpass"; ff.frequency.value = 500;
    fireGain = ctx.createGain(); fireGain.gain.value = 0;
    fire.connect(ff); ff.connect(fireGain); fireGain.connect(master); fire.start();
  }
  function tone(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine"; o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.2, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(master); o.start(); o.stop(ctx.currentTime + dur);
  }
  function thock(vol, freq) {
    if (!ctx || muted) return;
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer();
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq || 300; f.Q.value = 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(); src.stop(ctx.currentTime + 0.13);
  }
  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; },
    setAmbience(rain, nearFire) {
      if (!ctx) return;
      rainGain.gain.value += ((rain * 0.16) - rainGain.gain.value) * 0.05;
      fireGain.gain.value += (((nearFire ? 0.12 : 0)) - fireGain.gain.value) * 0.05;
    },
    play(name) {
      if (!ctx || muted) return;
      if (name === "chop") thock(0.5, 260);
      else if (name === "pickup") { tone(660, 0.09, "sine", 0.16, 880); }
      else if (name === "craft" || name === "build") { thock(0.4, 700); tone(440, 0.12, "triangle", 0.14, 560); }
      else if (name === "cook") tone(520, 0.16, "sine", 0.16, 760);
      else if (name === "eat") { tone(300, 0.1, "triangle", 0.18, 200); }
      else if (name === "swing") thock(0.18, 1200);
      else if (name === "hit") { thock(0.55, 180); tone(140, 0.12, "sawtooth", 0.12, 80); }
      else if (name === "hurt") tone(200, 0.2, "sawtooth", 0.2, 90);
      else if (name === "wolves") tone(110, 0.7, "sawtooth", 0.16, 70);
      else if (name === "dawn") { tone(523, 0.2, "sine", 0.14); setTimeout(() => tone(784, 0.3, "sine", 0.12), 140); }
      else if (name === "death") tone(220, 1.1, "triangle", 0.22, 55);
      else if (name === "wallhit") thock(0.45, 200);
      else if (name === "fire") thock(0.3, 500);
      else if (name === "bird") tone(1800 + Math.random() * 600, 0.08, "sine", 0.05, 2400);
    },
  };
}
