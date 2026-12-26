(function (root) {
  const SH = (root.SH = root.SH || {});

  const MASTER_VOLUME = 0.3;
  const LOOKAHEAD = 0.4; // seconds of music scheduled ahead of the clock
  const TICK_MS = 100;

  // Sound effects: each is a few oscillator tones (frequency sweep f0 -> f1, starting `at`
  // seconds from now) plus an optional noise burst. `vol` is the tone's peak gain.
  const SFX = {
    hit: {
      tones: [{ type: 'square', f0: 220, f1: 90, dur: 0.1, vol: 0.5 }],
      noise: { dur: 0.08, vol: 0.4 },
    },
    hurt: {
      tones: [{ type: 'sawtooth', f0: 180, f1: 60, dur: 0.25, vol: 0.5 }],
      noise: { dur: 0.15, vol: 0.3 },
    },
    dash: {
      tones: [{ type: 'sine', f0: 300, f1: 900, dur: 0.12, vol: 0.25 }],
      noise: { dur: 0.12, vol: 0.2 },
    },
    special: {
      tones: [
        { type: 'sawtooth', f0: 200, f1: 1000, dur: 0.35, vol: 0.4 },
        { type: 'square', f0: 400, f1: 1500, dur: 0.3, vol: 0.2 },
      ],
      noise: { dur: 0.25, vol: 0.25 },
    },
    telegraph: {
      tones: [
        { type: 'triangle', f0: 440, f1: 440, dur: 0.12, vol: 0.45 },
        { type: 'triangle', f0: 440, f1: 440, at: 0.18, dur: 0.12, vol: 0.45 },
      ],
    },
    enemyDead: {
      tones: [{ type: 'square', f0: 400, f1: 40, dur: 0.4, vol: 0.45 }],
      noise: { dur: 0.3, vol: 0.35 },
    },
    coin: {
      tones: [
        { type: 'square', f0: 988, f1: 988, dur: 0.07, vol: 0.3 },
        { type: 'square', f0: 1319, f1: 1319, at: 0.07, dur: 0.18, vol: 0.3 },
      ],
    },
    chest: {
      tones: [
        { type: 'triangle', f0: 392, f1: 392, dur: 0.12, vol: 0.4 },
        { type: 'triangle', f0: 523, f1: 523, at: 0.1, dur: 0.12, vol: 0.4 },
        { type: 'triangle', f0: 659, f1: 659, at: 0.2, dur: 0.12, vol: 0.4 },
        { type: 'triangle', f0: 784, f1: 784, at: 0.3, dur: 0.35, vol: 0.4 },
      ],
    },
    win: {
      tones: [
        { type: 'square', f0: 523, f1: 523, dur: 0.15, vol: 0.35 },
        { type: 'square', f0: 659, f1: 659, at: 0.15, dur: 0.15, vol: 0.35 },
        { type: 'square', f0: 784, f1: 784, at: 0.3, dur: 0.15, vol: 0.35 },
        { type: 'square', f0: 1047, f1: 1047, at: 0.45, dur: 0.5, vol: 0.35 },
      ],
    },
    lose: {
      tones: [
        { type: 'triangle', f0: 392, f1: 392, dur: 0.25, vol: 0.45 },
        { type: 'triangle', f0: 330, f1: 330, at: 0.25, dur: 0.25, vol: 0.45 },
        { type: 'triangle', f0: 262, f1: 262, at: 0.5, dur: 0.25, vol: 0.45 },
        { type: 'triangle', f0: 196, f1: 120, at: 0.75, dur: 0.6, vol: 0.45 },
      ],
    },
    phase: {
      tones: [
        { type: 'sawtooth', f0: 90, f1: 45, dur: 0.6, vol: 0.5 },
        { type: 'square', f0: 120, f1: 60, dur: 0.5, vol: 0.2 },
      ],
      noise: { dur: 0.4, vol: 0.3 },
    },
    // ---------- level events ----------
    crystal: {
      tones: [
        { type: 'sine', f0: 880, f1: 880, dur: 0.12, vol: 0.4 },
        { type: 'sine', f0: 1175, f1: 1175, at: 0.08, dur: 0.12, vol: 0.4 },
        { type: 'sine', f0: 1760, f1: 1760, at: 0.16, dur: 0.35, vol: 0.35 },
      ],
    },
    button: {
      tones: [{ type: 'square', f0: 260, f1: 520, dur: 0.18, vol: 0.4 }],
      noise: { dur: 0.06, vol: 0.3 },
    },
    lever: {
      tones: [{ type: 'square', f0: 180, f1: 420, dur: 0.2, vol: 0.4 }],
      noise: { dur: 0.1, vol: 0.35 },
    },
    placed: {
      tones: [
        { type: 'triangle', f0: 659, f1: 659, dur: 0.14, vol: 0.4 },
        { type: 'triangle', f0: 988, f1: 988, at: 0.12, dur: 0.3, vol: 0.4 },
      ],
    },
    doorOpen: {
      tones: [
        { type: 'triangle', f0: 392, f1: 392, at: 0.15, dur: 0.15, vol: 0.45 },
        { type: 'triangle', f0: 523, f1: 523, at: 0.3, dur: 0.15, vol: 0.45 },
        { type: 'triangle', f0: 784, f1: 784, at: 0.45, dur: 0.4, vol: 0.45 },
      ],
      noise: { dur: 0.3, vol: 0.2 },
    },
    checkpoint: {
      tones: [
        { type: 'sine', f0: 523, f1: 784, dur: 0.2, vol: 0.4 },
        { type: 'sine', f0: 784, f1: 1047, at: 0.18, dur: 0.25, vol: 0.35 },
      ],
    },
    spring: { tones: [{ type: 'sine', f0: 200, f1: 1100, dur: 0.3, vol: 0.45 }] },
    crumble: {
      tones: [{ type: 'sawtooth', f0: 110, f1: 40, dur: 0.3, vol: 0.3 }],
      noise: { dur: 0.3, vol: 0.4 },
    },
    hazard: {
      tones: [{ type: 'sawtooth', f0: 500, f1: 80, dur: 0.3, vol: 0.45 }],
      noise: { dur: 0.2, vol: 0.3 },
    },
    respawn: { tones: [{ type: 'sine', f0: 300, f1: 900, at: 0.2, dur: 0.3, vol: 0.35 }] },
    // a meteor or a pounce lands
    impact: {
      tones: [{ type: 'sine', f0: 150, f1: 45, dur: 0.3, vol: 0.5 }],
      noise: { dur: 0.25, vol: 0.35 },
    },
  };

  // Music: one step = an eighth note. Patterns are scale degrees of the minor pentatonic
  // (0..4 is the first octave, 5..9 the next); null is a rest. Bass plays one octave lower.
  const SCALE = [0, 3, 5, 7, 10];
  const TRACKS = {
    menu: {
      bpm: 100,
      root: 110,
      bassWave: 'triangle',
      leadWave: 'sine',
      bass: [0, null, null, null, 2, null, null, null, 3, null, null, null, 2, null, null, null],
      melody: [4, null, 2, null, 3, null, null, 1, 2, null, null, null, 0, null, null, null],
    },
    battle: {
      bpm: 100,
      root: 98,
      bassWave: 'sawtooth',
      leadWave: 'square',
      bass: [0, null, 0, null, 0, null, 2, null, 3, null, 3, null, 2, null, 1, null],
      melody: [5, null, 4, 5, null, 7, 6, null, 4, null, 3, 4, null, 2, null, null],
    },
    boss: {
      bpm: 130,
      root: 82.41,
      bassWave: 'sawtooth',
      leadWave: 'square',
      bass: [0, 0, null, 0, 1, 1, null, 1, 0, 0, null, 0, 2, null, 3, null],
      melody: [7, null, 5, 6, 7, null, 8, null, 6, null, 5, 4, 5, null, 3, null],
    },
  };

  function degreeFreq(root, degree) {
    const semitones = SCALE[degree % SCALE.length] + 12 * Math.floor(degree / SCALE.length);
    return root * Math.pow(2, semitones / 12);
  }

  // makeContext: () => AudioContext | null, called only from unlock().
  // timers: optional { setTimeout, clearTimeout } so tests can drive the music loop.
  function createAudio(makeContext, timers) {
    const setT = (timers && timers.setTimeout) || ((fn, ms) => setTimeout(fn, ms));
    const clearT = (timers && timers.clearTimeout) || ((id) => clearTimeout(id));

    let ctx = null;
    let master = null;
    let noiseBuffer = null;
    let failed = false;
    let muted = false;
    let wanted = null; // the track the game asked for, played whenever audio is available
    let playing = null; // the track whose loop is currently scheduled
    let timer = null;
    let step = 0;
    let nextTime = 0;

    function tone(spec, t0, vol) {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = spec.type;
        osc.frequency.setValueAtTime(spec.f0, t0);
        if (spec.f1 && spec.f1 !== spec.f0) {
          osc.frequency.exponentialRampToValueAtTime(spec.f1, t0 + spec.dur);
        }
        gain.gain.setValueAtTime(vol, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + spec.dur);
        osc.connect(gain);
        gain.connect(master);
        osc.start(t0);
        osc.stop(t0 + spec.dur + 0.02);
      } catch (e) {
        // A failed note is just a missing note.
      }
    }

    function noise(spec, t0) {
      try {
        if (!noiseBuffer) {
          const len = Math.max(1, Math.floor(ctx.sampleRate * 0.5));
          noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
          const data = noiseBuffer.getChannelData(0);
          for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        }
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        src.buffer = noiseBuffer;
        gain.gain.setValueAtTime(spec.vol, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + spec.dur);
        src.connect(gain);
        gain.connect(master);
        src.start(t0);
        src.stop(t0 + spec.dur + 0.02);
      } catch (e) {
        // Same as tone: skip it.
      }
    }

    function sfx(type) {
      if (!ctx || muted || !Object.prototype.hasOwnProperty.call(SFX, type)) return;
      try {
        const recipe = SFX[type];
        const now = ctx.currentTime;
        for (const t of recipe.tones) tone(t, now + (t.at || 0), t.vol);
        if (recipe.noise) noise(recipe.noise, now + (recipe.noise.at || 0));
      } catch (e) {
        // Audio must never break the game.
      }
    }

    function stopLoop() {
      if (timer !== null) clearT(timer);
      timer = null;
      playing = null;
    }

    function tick() {
      timer = null;
      if (!ctx || muted || !playing) return;
      try {
        const track = TRACKS[playing];
        const stepDur = 60 / track.bpm / 2;
        const now = ctx.currentTime;
        if (nextTime < now) nextTime = now + 0.05; // fell behind (e.g. hidden tab): resync
        while (nextTime < now + LOOKAHEAD) {
          const i = step % track.bass.length;
          const b = track.bass[i];
          const m = track.melody[i % track.melody.length];
          if (b !== null) {
            const spec = { type: track.bassWave, f0: degreeFreq(track.root, b), dur: stepDur * 1.8 };
            tone(spec, nextTime, 0.35);
          }
          if (m !== null) {
            const spec = { type: track.leadWave, f0: degreeFreq(track.root * 2, m), dur: stepDur * 1.5 };
            tone(spec, nextTime, 0.18);
          }
          nextTime += stepDur;
          step += 1;
        }
      } catch (e) {
        // Skip this round; the loop re-arms below.
      }
      timer = setT(tick, TICK_MS);
    }

    // Start (or restart) the loop for the wanted track if audio is up and not muted.
    function syncMusic() {
      if (!ctx || muted || !wanted) {
        stopLoop();
        return;
      }
      if (playing === wanted && timer !== null) return;
      stopLoop();
      playing = wanted;
      step = 0;
      nextTime = ctx.currentTime + 0.05;
      tick();
    }

    function unlock() {
      if (!ctx && !failed) {
        try {
          ctx = makeContext();
          if (ctx) {
            master = ctx.createGain();
            master.gain.value = muted ? 0 : MASTER_VOLUME;
            master.connect(ctx.destination);
          }
        } catch (e) {
          ctx = null;
        }
        if (!ctx) failed = true;
      }
      if (!ctx) return;
      try {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') ctx.resume();
      } catch (e) {
        // Still blocked; a later gesture will try again.
      }
      syncMusic();
    }

    function music(track) {
      wanted = track && Object.prototype.hasOwnProperty.call(TRACKS, track) ? track : null;
      syncMusic();
    }

    function setMuted(m) {
      muted = !!m;
      try {
        if (master) master.gain.value = muted ? 0 : MASTER_VOLUME; // also cuts notes already scheduled
      } catch (e) {
        // Ignore.
      }
      syncMusic();
    }

    function handleEvents(events) {
      if (!Array.isArray(events)) return;
      for (const e of events) {
        if (e && typeof e.type === 'string') sfx(e.type);
      }
    }

    return {
      unlock,
      sfx,
      music,
      setMuted,
      handleEvents,
      get muted() {
        return muted;
      },
    };
  }

  SH.audio = { createAudio, SFX, TRACKS };

  if (typeof module !== 'undefined') module.exports = SH.audio;
})(typeof globalThis !== 'undefined' ? globalThis : this);
