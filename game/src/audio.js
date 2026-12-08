// Floodlight Cup v2 — procedural broadcast soundscape, zero audio files.
// A low crowd bed runs under everything; kicks, whistles, chain chimes and
// the goal roar are all synthesised. Sound is garnish: every call is guarded,
// so a browser without audio still plays the game.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let crowdGain = null;
  let crowdFilter = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      // Crowd bed: looped brown-ish noise through a low-pass filter.
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i += 1) {
        last = (last + (Math.random() * 2 - 1) * 0.02) / 1.02;
        data[i] = last * 3.2;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      crowdFilter = ctx.createBiquadFilter();
      crowdFilter.type = 'lowpass';
      crowdFilter.frequency.value = 420;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.035;
      noise.connect(crowdFilter);
      crowdFilter.connect(crowdGain);
      crowdGain.connect(ctx.destination);
      noise.start();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, seconds, type, gain, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    try {
      const osc = ac.createOscillator();
      const amp = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + seconds);
      amp.gain.setValueAtTime(gain, ac.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + seconds);
      osc.connect(amp);
      amp.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + seconds);
    } catch {
      // ignore
    }
  }

  function noiseBurst(seconds, filterFreq, gain, type = 'bandpass') {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    try {
      const len = Math.floor(ac.sampleRate * seconds);
      const buffer = ac.createBuffer(1, len, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource();
      src.buffer = buffer;
      const filter = ac.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = filterFreq;
      const amp = ac.createGain();
      amp.gain.value = gain;
      src.connect(filter);
      filter.connect(amp);
      amp.connect(ac.destination);
      src.start();
    } catch {
      // ignore
    }
  }

  function swell(amount) {
    if (!crowdGain || muted) return;
    try {
      const t = ctx.currentTime;
      crowdGain.gain.cancelScheduledValues(t);
      crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
      crowdGain.gain.linearRampToValueAtTime(Math.min(0.22, 0.035 + amount), t + 0.25);
      crowdGain.gain.linearRampToValueAtTime(0.035, t + 2.2);
      crowdFilter.frequency.linearRampToValueAtTime(400 + amount * 4000, t + 0.3);
      crowdFilter.frequency.linearRampToValueAtTime(420, t + 2.2);
    } catch {
      // ignore
    }
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (crowdGain) crowdGain.gain.value = muted ? 0 : 0.035;
      return muted;
    },
    kick(power) {
      tone(150, 0.12, 'sine', 0.1 + power / 9000, 48);
      noiseBurst(0.05, 900, 0.06);
    },
    pass() {
      tone(320, 0.07, 'triangle', 0.05, 240);
    },
    chain(count) {
      // Ascending synth chord: C5, E5, G5, then higher for longer chains.
      const base = [523, 659, 784, 1047];
      const note = base[Math.min(count - 1, base.length - 1)];
      tone(note, 0.22, 'triangle', 0.08);
      tone(note * 1.5, 0.22, 'sine', 0.04);
    },
    strike() {
      tone(90, 0.5, 'sine', 0.16, 32);
      noiseBurst(0.25, 300, 0.1, 'lowpass');
    },
    goal() {
      tone(392, 0.5, 'triangle', 0.07);
      tone(494, 0.5, 'triangle', 0.07);
      tone(587, 0.7, 'triangle', 0.07);
      swell(0.16);
      noiseBurst(1.2, 1100, 0.12);
    },
    nearMiss() {
      tone(650, 0.5, 'sawtooth', 0.04, 290);
    },
    post() {
      tone(820, 0.35, 'sine', 0.08, 780);
      tone(1240, 0.25, 'sine', 0.04);
    },
    board() {
      noiseBurst(0.08, 300, 0.08, 'lowpass');
    },
    tackle() {
      noiseBurst(0.09, 500, 0.07, 'lowpass');
    },
    replayWhoosh() {
      noiseBurst(0.4, 1800, 0.06);
      tone(220, 0.35, 'sine', 0.05, 660);
    },
    whistle(pattern) {
      // Pea-whistle trill: two detuned oscillators with a fast LFO.
      const blasts = pattern === 'full' ? [0.12, 0.3, 0.12, 0.3, 0.5] : [0.14, 0.18, 0.22];
      let at = 0;
      for (const dur of blasts) {
        setTimeout(() => {
          tone(2720, dur, 'square', 0.035);
          tone(2860, dur, 'square', 0.03);
        }, at);
        at += dur * 1000 + 90;
      }
    },
  };
}
