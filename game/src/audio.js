// Tiny WebAudio synth: every sound is generated, no audio files ship.
// The context starts on the first user gesture; M mutes.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function blip(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t); osc.stop(t + dur);
  }

  function noise(dur, vol) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const t = ac.currentTime;
    const len = Math.floor(ac.sampleRate * dur);
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(gain).connect(ac.destination);
    src.start(t);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    shoot() { blip(880, 0.07, 'square', 0.05, 320); },
    hit() { blip(220, 0.05, 'square', 0.04, 140); },
    boom() { noise(0.28, 0.16); blip(160, 0.25, 'sawtooth', 0.08, 40); },
    hurt() { noise(0.4, 0.22); blip(300, 0.35, 'sawtooth', 0.12, 50); },
    pickup() { blip(660, 0.09, 'sine', 0.09, 990); setTimeout(() => blip(990, 0.1, 'sine', 0.08, 1320), 60); },
    wave() { blip(440, 0.14, 'triangle', 0.1, 660); setTimeout(() => blip(660, 0.16, 'triangle', 0.1, 880), 120); },
    dash() { noise(0.14, 0.07); },
    over() { blip(392, 0.3, 'triangle', 0.12, 392); setTimeout(() => blip(311, 0.3, 'triangle', 0.12, 311), 240); setTimeout(() => blip(233, 0.5, 'triangle', 0.12, 196), 480); },
  };
}
