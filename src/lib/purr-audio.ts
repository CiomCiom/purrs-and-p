// The purr is synthesised with Web Audio: no audio files, nothing to download.
// Browser APIs are only touched inside functions called from effects and handlers.

type AudioCtor = typeof AudioContext;

const LEVEL = 1.25;

const between = (low: number, high: number) => low + Math.random() * (high - low);

/**
 * The raw purr before the "throat": one short soft thump per glottal pulse,
 * about 25 a second, grouped into breaths. Breathing in is a little faster,
 * louder and airier than breathing out, and no two pulses are quite alike.
 */
function purrExcitation(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.ceil(rate * (seconds + 0.1));
  const buffer = ctx.createBuffer(1, length, rate);
  const data = buffer.getChannelData(0);

  // One pulse: quick rise, slower fall, faded out so it never clicks.
  const pulseLength = Math.floor(rate * 0.014);
  const tau = rate * 0.0008;
  const shape = new Float32Array(pulseLength);
  for (let i = 0; i < pulseLength; i += 1) {
    const fade = Math.min(1, (pulseLength - i) / (pulseLength * 0.25));
    shape[i] = (i / tau) * Math.exp(1 - i / tau) * fade;
  }

  let time = 0;
  let breathingIn = true;
  while (time < seconds) {
    const duration = breathingIn ? between(0.5, 0.62) : between(0.64, 0.82);
    const pulsesPerSecond = breathingIn ? between(26, 28) : between(22.5, 24.5);
    const strength = breathingIn ? 1 : 0.7;
    const air = breathingIn ? 0.5 : 0.28;
    const end = time + duration;
    // Each breath swells and eases off; the purr never drops out completely.
    const swell = (at: number) => {
      const x = Math.min(1, Math.max(0, (at - time) / duration));
      return 0.28 + 0.72 * Math.sin(Math.PI * x) ** 0.6;
    };

    let pulseAt = time + between(0.012, 0.03);
    while (pulseAt < end - 0.012) {
      const start = Math.floor(pulseAt * rate);
      const amplitude = strength * swell(pulseAt) * between(0.88, 1.12);
      for (let k = 0; k < pulseLength && start + k < length; k += 1) {
        const grain = 1 + air * (Math.random() * 2 - 1) * 1.2;
        data[start + k] = (data[start + k] ?? 0) + amplitude * (shape[k] ?? 0) * grain;
      }
      pulseAt += (1 / pulsesPerSecond) * between(0.965, 1.035);
    }

    // A trace of moving air under the pulses.
    const from = Math.floor(time * rate);
    const to = Math.min(length, Math.floor(end * rate));
    for (let i = from; i < to; i += 1) {
      const level = 0.035 * strength * swell(i / rate);
      data[i] = (data[i] ?? 0) + (Math.random() * 2 - 1) * level;
    }

    time = end;
    breathingIn = !breathingIn;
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
  excitation?: AudioBuffer,
): PurrVoice {
  const end = t0 + seconds;
  const attack = Math.min(1.2, seconds / 3);
  const releaseTime = Math.min(1.4, seconds / 3);

  const source = ctx.createBufferSource();
  source.buffer = excitation ?? purrExcitation(ctx, seconds);

  const rumbleCut = ctx.createBiquadFilter();
  rumbleCut.type = "highpass";
  rumbleCut.frequency.value = 30;

  // The pulses ring through a small chest and throat: a few soft resonances,
  // strongest low down, with just enough higher up to carry on small speakers.
  const mix = ctx.createGain();
  const resonances: Array<[frequency: number, q: number, gain: number]> = [
    [95, 1.4, 0.3],
    [215, 2.4, 1],
    [450, 3, 1.3],
    // Phone speakers reproduce little below about 500 Hz, so these two carry the purr there.
    [720, 2.2, 0.9],
    [1050, 2, 0.95],
  ];
  for (const [frequency, q, gain] of resonances) {
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = frequency;
    band.Q.value = q;
    const amount = ctx.createGain();
    amount.gain.value = gain;
    rumbleCut.connect(band).connect(amount).connect(mix);
  }
  const body = ctx.createBiquadFilter();
  body.type = "lowpass";
  body.frequency.value = 140;
  const bodyAmount = ctx.createGain();
  bodyAmount.gain.value = 0.08;
  rumbleCut.connect(body).connect(bodyAmount).connect(mix);

  const soften = ctx.createBiquadFilter();
  soften.type = "lowpass";
  soften.frequency.value = 2200;
  soften.Q.value = 0.5;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(1, t0 + attack);
  env.gain.setValueAtTime(1, Math.max(t0 + attack, end - releaseTime));
  env.gain.linearRampToValueAtTime(0, end);

  const level = ctx.createGain();
  level.gain.value = LEVEL;

  // Holds the loudest pulses back so the raised level never clips.
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -9;
  limiter.knee.value = 8;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.08;

  source.connect(rumbleCut);
  mix.connect(soften).connect(env).connect(level).connect(limiter).connect(out);

  source.start(t0);
  source.stop(end + 0.05);

  let ended = false;
  let endedCallback: (() => void) | null = null;
  source.onended = () => {
    if (ended) return;
    ended = true;
    limiter.disconnect();
    endedCallback?.();
  };

  return {
    stop() {
      const now = ctx.currentTime;
      try {
        env.gain.cancelScheduledValues(now);
        env.gain.setTargetAtTime(0, now, 0.03);
        source.stop(now + 0.2);
      } catch {
        // Already stopped.
      }
    },
    onEnded(callback) {
      endedCallback = callback;
    },
  };
}

/** Sample rate of the purr rendered for media playback: enough for its sub-2.2 kHz sound. */
const MEDIA_RATE = 22050;

/** Mono 16-bit WAV, so a rendered purr can play through an ordinary media element. */
export function encodeWav(samples: Float32Array, rate: number): Blob {
  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(bytes);
  const text = (at: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) view.setUint8(at + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  return new Blob([bytes], { type: "audio/wav" });
}

type OfflineCtor = new (channels: number, length: number, rate: number) => OfflineAudioContext;

/** The same purr, rendered ahead of time instead of played live. */
async function renderPurrSamples(seconds: number): Promise<Float32Array | null> {
  const w = window as unknown as {
    OfflineAudioContext?: OfflineCtor;
    webkitOfflineAudioContext?: OfflineCtor;
  };
  const Ctor = w.OfflineAudioContext ?? w.webkitOfflineAudioContext;
  if (!Ctor) return null;
  const offline = new Ctor(1, Math.ceil(MEDIA_RATE * (seconds + 0.1)), MEDIA_RATE);
  buildPurr(offline, offline.destination, 0, seconds);
  const rendered = await new Promise<AudioBuffer>((resolve, reject) => {
    // Older WebKit only reports through oncomplete; newer browsers return a promise.
    offline.oncomplete = (event) => resolve(event.renderedBuffer);
    const result = offline.startRendering() as Promise<AudioBuffer> | undefined;
    result?.then(resolve, reject);
  });
  return rendered.getChannelData(0);
}

/** iPhone and iPad, including iPads that report themselves as a Mac. */
function isAppleTouch(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export interface PurrPlayer {
  /** Call from a user gesture so the browser allows sound later. */
  unlock(): void;
  /** Work out the next purr ahead of time so starting it costs nothing. */
  prime(seconds: number): void;
  /** Start a purr; false when the browser will not play sound right now. */
  start(seconds: number): boolean;
  /** Silence at once (tab hidden, purr over). */
  stop(): void;
  setMuted(muted: boolean): void;
  dispose(): void;
}

/**
 * Plays the purr live through Web Audio, or as a pre-rendered track through a
 * media element. iPhone and iPad (Safari and in-app browsers such as LinkedIn's)
 * use the media element first, because it plays through the silent switch and
 * where the app keeps Web Audio quiet; elsewhere it covers a blocked Web Audio.
 */
export function createPurrPlayer(onPlayingChange: (playing: boolean) => void): PurrPlayer {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let voice: PurrVoice | null = null;
  let voiceOnSpeaker = false;
  let muted = false;
  let primed: AudioBuffer | null = null;
  let silentPlayed = false;
  /** When a purr the browser would not play yet is due to end (performance.now ms). */
  let waitingUntil: number | null = null;
  let disposed = false;

  let preferSpeaker: boolean | null = null;
  let speaker: HTMLAudioElement | null = null;
  /** The browser has let the media element play once, so later play() calls are allowed. */
  let speakerAllowed = false;
  let silentUrl: string | null = null;
  let track: { url: string; seconds: number } | null = null;
  let rendering = false;

  const prefersSpeaker = () => (preferSpeaker ??= isAppleTouch());
  const webAudioRunning = () => !!ctx && !!master && ctx.state === "running";

  const drop = () => {
    if (!voice) return;
    voice = null;
    voiceOnSpeaker = false;
    onPlayingChange(false);
  };

  const begin = (seconds: number): boolean => {
    if (!ctx || !master) return false;
    try {
      voice?.stop();
      drop();
      const next = buildPurr(ctx, master, ctx.currentTime + 0.02, seconds, primed ?? undefined);
      primed = null;
      voice = next;
      next.onEnded(() => {
        if (voice !== next) return;
        drop();
      });
      onPlayingChange(true);
      return true;
    } catch {
      voice = null;
      return false;
    }
  };

  /** During a gesture: play a moment of silence so the media element may play later. */
  const wakeSpeaker = () => {
    if (speakerAllowed || voiceOnSpeaker || typeof Audio === "undefined") return;
    try {
      if (!speaker) {
        const element = new Audio();
        element.preload = "auto";
        element.setAttribute("playsinline", "");
        element.setAttribute("webkit-playsinline", "");
        speaker = element;
      }
      silentUrl ??= URL.createObjectURL(
        encodeWav(new Float32Array(Math.floor(MEDIA_RATE * 0.1)), MEDIA_RATE),
      );
      const element = speaker;
      element.loop = false;
      element.muted = muted;
      if (element.src !== silentUrl) element.src = silentUrl;
      void element.play().then(
        () => {
          speakerAllowed = true;
        },
        () => undefined,
      );
    } catch {
      // No media element here; Web Audio alone will have to do.
    }
  };

  /** Render the next purr for the media element in the background. */
  const renderAhead = (seconds: number) => {
    if (rendering || disposed || (track && Math.abs(track.seconds - seconds) < 0.01)) return;
    if (!prefersSpeaker() && webAudioRunning()) return;
    if (typeof URL.createObjectURL !== "function") return;
    rendering = true;
    renderPurrSamples(seconds).then(
      (samples) => {
        rendering = false;
        if (!samples || disposed) return;
        if (track) URL.revokeObjectURL(track.url);
        track = { url: URL.createObjectURL(encodeWav(samples, MEDIA_RATE)), seconds };
      },
      () => {
        rendering = false;
      },
    );
  };

  const beginOnSpeaker = (seconds: number): boolean => {
    const element = speaker;
    const purr = track;
    // Only a whole purr: one that has to start late is played live instead.
    if (!element || !speakerAllowed || !purr || Math.abs(purr.seconds - seconds) > 0.6) {
      return false;
    }
    track = null;
    voice?.stop();
    drop();

    const startedAt = performance.now();
    let finished = false;
    let endedCallback: (() => void) | null = null;
    const finish = () => {
      if (finished) return;
      finished = true;
      element.onended = null;
      URL.revokeObjectURL(purr.url);
      endedCallback?.();
    };
    const next: PurrVoice = {
      stop() {
        element.pause();
        finish();
      },
      onEnded(callback) {
        endedCallback = callback;
      },
    };
    next.onEnded(() => {
      if (voice === next) drop();
    });
    voice = next;
    voiceOnSpeaker = true;

    element.loop = false;
    element.muted = muted;
    element.onended = finish;
    element.src = purr.url;
    onPlayingChange(true);
    element.play().catch(() => {
      if (voice !== next) return;
      finish();
      // Refused after all: carry on live, or wait for the next touch to allow sound.
      const left = seconds - (performance.now() - startedAt) / 1000;
      if (webAudioRunning()) {
        if (left > 0.6) begin(left);
      } else {
        waitingUntil = startedAt + seconds * 1000;
      }
    });
    return true;
  };

  /** Sound has just been allowed: let the purr already under way be heard for what is left of it. */
  const startWaiting = () => {
    if (waitingUntil === null || voice || !webAudioRunning()) return;
    const left = (waitingUntil - performance.now()) / 1000;
    waitingUntil = null;
    if (left > 0.6) begin(left);
  };

  return {
    unlock() {
      wakeSpeaker();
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
            if (created.state === "running") {
              startWaiting();
            } else if (voice && !voiceOnSpeaker) {
              voice.stop();
              drop();
            }
          };
          // On iPhone, play like a game's own sound rather than a ringtone,
          // so the ring/silent switch does not swallow the purr.
          try {
            const session = (navigator as unknown as { audioSession?: { type: string } })
              .audioSession;
            if (session) session.type = "playback";
          } catch {
            // Not supported here.
          }
        }
        if (ctx.state === "running" && silentPlayed) return;
        void ctx
          .resume()
          .then(startWaiting)
          .catch(() => undefined);
        // Mobile Safari needs a source started inside a completed touch gesture,
        // not just resume() during pointerdown. This buffer is entirely silent.
        const silent = ctx.createBufferSource();
        silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        silent.connect(ctx.destination);
        silent.onended = () => silent.disconnect();
        silent.start();
        silentPlayed = true;
      } catch {
        ctx = null;
        master = null;
      }
    },
    prime(seconds) {
      renderAhead(seconds);
      if (!ctx || primed) return;
      try {
        primed = purrExcitation(ctx, seconds);
      } catch {
        primed = null;
      }
    },
    start(seconds) {
      if (seconds <= 0) return false;
      waitingUntil = null;
      if (prefersSpeaker() && beginOnSpeaker(seconds)) return true;
      if (webAudioRunning()) return begin(seconds);
      if (beginOnSpeaker(seconds)) return true;
      // Not allowed yet: remember it, in case a later touch unlocks sound mid-purr.
      waitingUntil = performance.now() + seconds * 1000;
      return false;
    },
    stop() {
      waitingUntil = null;
      if (voice) {
        voice.stop();
        drop();
      }
      // Leave the unlocked context running silently. An asynchronous suspend
      // can otherwise race the next touch's resume and block its delayed purr.
    },
    setMuted(next) {
      muted = next;
      if (speaker) speaker.muted = next;
      if (ctx && master) master.gain.setTargetAtTime(next ? 0 : 1, ctx.currentTime, 0.04);
    },
    dispose() {
      disposed = true;
      waitingUntil = null;
      voice?.stop();
      voice = null;
      voiceOnSpeaker = false;
      if (speaker) {
        speaker.pause();
        speaker.removeAttribute("src");
      }
      speaker = null;
      if (silentUrl) URL.revokeObjectURL(silentUrl);
      if (track) URL.revokeObjectURL(track.url);
      silentUrl = null;
      track = null;
      if (ctx) void ctx.close().catch(() => undefined);
      ctx = null;
      master = null;
    },
  };
}
