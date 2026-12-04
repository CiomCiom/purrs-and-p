// The purr is synthesised with Web Audio: no audio files, nothing to download.
// Browser APIs are only touched inside functions called from effects and handlers.

type AudioCtor = typeof AudioContext;

const LEVEL = 0.55;

function brownNoise(ctx: BaseAudioContext): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * 2);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  return buffer;
}

export interface PurrVoice {
  /** Fade out quickly and release the sources. */
  stop(): void;
  /** Called once when the voice has finished, however it ended. */
  onEnded(callback: () => void): void;
}

/** Build one purr of `seconds` length starting at `t0` on any audio context. */
export function buildPurr(
  ctx: BaseAudioContext,
  out: AudioNode,
  t0: number,
  seconds: number,
): PurrVoice {
  const end = t0 + seconds;
  const attack = Math.min(0.9, seconds / 3);
  const releaseTime = Math.min(1.1, seconds / 3);

  const noise = ctx.createBufferSource();
  noise.buffer = brownNoise(ctx);
  noise.loop = true;
  const noiseLp = ctx.createBiquadFilter();
  noiseLp.type = "lowpass";
  noiseLp.frequency.value = 480;

  const hum = ctx.createOscillator();
  hum.type = "triangle";
  hum.frequency.value = 52;
  const humGain = ctx.createGain();
  humGain.gain.value = 0.5;

  const buzz = ctx.createOscillator();
  buzz.type = "sawtooth";
  buzz.frequency.value = 104;
  const buzzLp = ctx.createBiquadFilter();
  buzzLp.type = "lowpass";
  buzzLp.frequency.value = 340;
  const buzzGain = ctx.createGain();
  buzzGain.gain.value = 0.16;

  // ~25 pulses a second is what makes a rumble read as a purr.
  const pulse = ctx.createGain();
  pulse.gain.value = 0.5;
  const lfo = ctx.createOscillator();
  lfo.type = "sawtooth";
  lfo.frequency.value = 25;
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 0.5;

  // Slow in-and-out breathing: louder and slightly faster on the way in.
  const breath = ctx.createGain();
  breath.gain.value = 0.72;
  const breathLfo = ctx.createOscillator();
  breathLfo.type = "sine";
  breathLfo.frequency.value = 0.42;
  const breathDepth = ctx.createGain();
  breathDepth.gain.value = 0.28;
  const breathPitch = ctx.createGain();
  breathPitch.gain.value = 1.6;

  const smooth = ctx.createBiquadFilter();
  smooth.type = "lowpass";
  smooth.frequency.value = 900;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(1, t0 + attack);
  env.gain.setValueAtTime(1, Math.max(t0 + attack, end - releaseTime));
  env.gain.linearRampToValueAtTime(0, end);

  const level = ctx.createGain();
  level.gain.value = LEVEL;

  noise.connect(noiseLp).connect(pulse);
  hum.connect(humGain).connect(pulse);
  buzz.connect(buzzLp).connect(buzzGain).connect(pulse);
  lfo.connect(lfoDepth).connect(pulse.gain);
  breathLfo.connect(breathDepth).connect(breath.gain);
  breathLfo.connect(breathPitch).connect(lfo.frequency);
  pulse.connect(breath).connect(smooth).connect(env).connect(level).connect(out);

  const sources = [noise, hum, buzz, lfo, breathLfo];
  for (const source of sources) {
    source.start(t0);
    source.stop(end + 0.05);
  }

  let ended = false;
  let endedCallback: (() => void) | null = null;
  noise.onended = () => {
    if (ended) return;
    ended = true;
    level.disconnect();
    endedCallback?.();
  };

  return {
    stop() {
      const now = ctx.currentTime;
      try {
        env.gain.cancelScheduledValues(now);
        env.gain.setTargetAtTime(0, now, 0.03);
        for (const source of sources) source.stop(now + 0.2);
      } catch {
        // Already stopped.
      }
    },
    onEnded(callback) {
      endedCallback = callback;
    },
  };
}

export interface PurrPlayer {
  /** Call from a user gesture so the browser allows sound later. */
  unlock(): void;
  /** Start a purr; false when the browser will not play sound right now. */
  start(seconds: number): boolean;
  /** Silence at once (tab hidden, purr over). */
  stop(): void;
  setMuted(muted: boolean): void;
  dispose(): void;
}

export function createPurrPlayer(onPlayingChange: (playing: boolean) => void): PurrPlayer {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let voice: PurrVoice | null = null;
  let muted = false;

  const drop = () => {
    if (!voice) return;
    voice = null;
    onPlayingChange(false);
  };

  const rest = () => {
    if (ctx && ctx.state === "running") void ctx.suspend().catch(() => undefined);
  };

  return {
    unlock() {
      try {
        if (!ctx) {
          const w = window as unknown as {
            AudioContext?: AudioCtor;
            webkitAudioContext?: AudioCtor;
          };
          const Ctor = w.AudioContext ?? w.webkitAudioContext;
          if (!Ctor) return;
          const created = new Ctor();
          ctx = created;
          master = created.createGain();
          master.gain.value = muted ? 0 : 1;
          master.connect(created.destination);
          created.onstatechange = () => {
            if (voice && created.state !== "running") {
              voice.stop();
              drop();
            }
          };
        }
        if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
      } catch {
        ctx = null;
        master = null;
      }
    },
    start(seconds) {
      if (!ctx || !master || ctx.state !== "running" || seconds <= 0) return false;
      try {
        voice?.stop();
        const next = buildPurr(ctx, master, ctx.currentTime + 0.02, seconds);
        voice = next;
        next.onEnded(() => {
          if (voice !== next) return;
          drop();
          rest();
        });
        onPlayingChange(true);
        return true;
      } catch {
        voice = null;
        return false;
      }
    },
    stop() {
      if (voice) {
        voice.stop();
        drop();
      }
      rest();
    },
    setMuted(next) {
      muted = next;
      if (ctx && master) master.gain.setTargetAtTime(next ? 0 : 1, ctx.currentTime, 0.04);
    },
    dispose() {
      voice?.stop();
      voice = null;
      if (ctx) void ctx.close().catch(() => undefined);
      ctx = null;
      master = null;
    },
  };
}
