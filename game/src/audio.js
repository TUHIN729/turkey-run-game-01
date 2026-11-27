// Tiny WebAudio synth: every sound is a few oscillators and a noise burst, made on the
// fly — no audio files. The context is created on the first user gesture (browsers
// refuse audio before one), and mute silences everything without tearing it down.

export function createSound() {
  let context = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;

  function ensure() {
    if (context === null) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  }

  function tone(frequency, duration, type, volume, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    const now = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  function noise(duration, volume, lowpass) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    const now = ctx.currentTime;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(now);
  }

  // A two-note gobble: the turkey's own voice, low then lower, with a wobble.
  function gobble() {
    tone(320, 0.09, 'square', 0.10, 210);
    setTimeout(() => tone(260, 0.12, 'square', 0.10, 160), 90);
  }

  // A little banjo-ish music loop: a cheerful farm tune in C major, one note a beat.
  const TUNE = [523, 659, 784, 659, 880, 784, 659, 523, 587, 659, 587, 523, 440, 523, 587, 659];
  function startMusic() {
    if (musicTimer !== null) return;
    musicTimer = setInterval(() => {
      if (muted) return;
      tone(TUNE[musicStep % TUNE.length], 0.22, 'triangle', 0.05);
      if (musicStep % 4 === 0) tone(TUNE[musicStep % TUNE.length] / 2, 0.3, 'sine', 0.04);
      musicStep += 1;
    }, 240);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    jump() {
      tone(300, 0.16, 'sine', 0.10, 620);
    },
    slide() {
      noise(0.18, 0.06, 900);
    },
    pickup() {
      tone(880, 0.1, 'sine', 0.10);
      setTimeout(() => tone(1318, 0.14, 'sine', 0.10), 70);
    },
    feather() {
      tone(660, 0.1, 'sine', 0.10);
      setTimeout(() => tone(880, 0.1, 'sine', 0.10), 70);
      setTimeout(() => tone(1320, 0.18, 'sine', 0.10), 140);
    },
    hit() {
      noise(0.25, 0.16, 500);
      tone(140, 0.3, 'sawtooth', 0.12, 60);
    },
    caught() {
      tone(392, 0.2, 'sawtooth', 0.10, 300);
      setTimeout(() => tone(311, 0.25, 'sawtooth', 0.10, 220), 180);
      setTimeout(() => tone(233, 0.5, 'sawtooth', 0.10, 110), 380);
    },
    escaped() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((note, index) => setTimeout(() => tone(note, 0.28, 'triangle', 0.11), index * 130));
    },
    gobble,
    startMusic,
    stopMusic() {
      if (musicTimer !== null) {
        clearInterval(musicTimer);
        musicTimer = null;
      }
    },
  };
}
