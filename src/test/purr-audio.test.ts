import { afterEach, describe, expect, it, vi } from "vitest";

import { createPurrPlayer, encodeWav } from "@/lib/purr-audio";

function audioHarness() {
  const sources: Array<{
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    buffer: { getChannelData(): Float32Array } | null;
  }> = [];
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });
  const node = () => {
    const result = {
      connect: vi.fn(),
      disconnect: vi.fn(),
      gain: param(),
      frequency: param(),
      Q: param(),
      threshold: param(),
      knee: param(),
      ratio: param(),
      attack: param(),
      release: param(),
      type: "",
    };
    result.connect.mockImplementation(() => result);
    return result;
  };
  class Context {
    state = "suspended";
    sampleRate = 8000;
    currentTime = 0;
    destination = node();
    onstatechange = null;
    resume = vi.fn(async () => {
      this.state = "running";
    });
    suspend = vi.fn(async () => {
      this.state = "suspended";
    });
    close = vi.fn(async () => {});
    createGain = node;
    createBiquadFilter = node;
    createDynamicsCompressor = node;
    createBuffer(_channels: number, length: number) {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    }
    createBufferSource() {
      const source = {
        ...node(),
        buffer: null as { getChannelData(): Float32Array } | null,
        start: vi.fn(),
        stop: vi.fn(),
        onended: null,
      };
      sources.push(source);
      return source;
    }
  }
  vi.stubGlobal("AudioContext", Context);
  return { sources, Context };
}

/** A media element and an offline renderer, as in-app browsers on phones provide. */
function mediaHarness(Context: new () => object, options: { allowPlay: boolean }) {
  const elements: Array<{ src: string; play: ReturnType<typeof vi.fn>; muted: boolean }> = [];
  class FakeAudio {
    src = "";
    muted = false;
    loop = false;
    preload = "";
    onended: (() => void) | null = null;
    play = vi.fn(() => (options.allowPlay ? Promise.resolve() : Promise.reject(new Error("blocked"))));
    pause = vi.fn();
    setAttribute = vi.fn();
    removeAttribute = vi.fn();
    constructor() {
      elements.push(this);
    }
  }
  class Offline extends (Context as new () => { createBuffer(c: number, l: number): unknown }) {
    oncomplete: ((event: { renderedBuffer: unknown }) => void) | null = null;
    constructor(_channels?: number, private readonly length = 1) {
      super();
    }
    startRendering() {
      return Promise.resolve(this.createBuffer(1, this.length));
    }
  }
  let urls = 0;
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("OfflineAudioContext", Offline);
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:purr-${(urls += 1)}`);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  return { elements };
}

const settle = async () => {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("mobile purr playback", () => {
  it("unlocks with a silent source without reporting a purr", () => {
    const { sources } = audioHarness();
    const playing = vi.fn();
    const player = createPurrPlayer(playing);
    player.unlock();
    expect(sources).toHaveLength(1);
    expect(sources[0]?.start).toHaveBeenCalledOnce();
    expect(Array.from(sources[0]?.buffer?.getChannelData() ?? [])).toEqual([0]);
    expect(playing).not.toHaveBeenCalled();
    player.dispose();
  });

  it("can play again after stopping without a suspend/resume race", () => {
    audioHarness();
    const playing = vi.fn();
    const player = createPurrPlayer(playing);
    expect(player.start(10)).toBe(false);
    player.unlock();
    expect(player.start(10)).toBe(true);
    player.stop();
    expect(playing).toHaveBeenLastCalledWith(false);
    expect(player.start(10)).toBe(true);
    player.dispose();
  });

  it("lets a purr the browser blocked be heard once a touch allows sound", async () => {
    audioHarness();
    const playing = vi.fn();
    const player = createPurrPlayer(playing);
    expect(player.start(10)).toBe(false);
    player.unlock();
    await Promise.resolve();
    await Promise.resolve();
    expect(playing).toHaveBeenLastCalledWith(true);
    player.dispose();
  });

  it("does not bring back a blocked purr after it was stopped", async () => {
    audioHarness();
    const playing = vi.fn();
    const player = createPurrPlayer(playing);
    expect(player.start(10)).toBe(false);
    player.stop();
    player.unlock();
    await Promise.resolve();
    await Promise.resolve();
    expect(playing).not.toHaveBeenCalledWith(true);
    player.dispose();
  });

  it("purrs through a media element when an in-app browser keeps Web Audio blocked", async () => {
    const { Context } = audioHarness();
    const blocked = class extends Context {
      override resume = vi.fn(async () => {});
    };
    vi.stubGlobal("AudioContext", blocked);
    const { elements } = mediaHarness(blocked, { allowPlay: true });
    const playing = vi.fn();
    const player = createPurrPlayer(playing);
    player.unlock();
    player.prime(10);
    await settle();
    expect(player.start(10)).toBe(true);
    expect(playing).toHaveBeenLastCalledWith(true);
    const speaker = elements[0];
    expect(speaker?.src).toMatch(/^blob:purr-/);
    expect(speaker?.play).toHaveBeenCalledTimes(2);
    player.dispose();
  });

  it("keeps the media purr muted when sound is off", async () => {
    const { Context } = audioHarness();
    const blocked = class extends Context {
      override resume = vi.fn(async () => {});
    };
    vi.stubGlobal("AudioContext", blocked);
    const { elements } = mediaHarness(blocked, { allowPlay: true });
    const player = createPurrPlayer(vi.fn());
    player.setMuted(true);
    player.unlock();
    player.prime(10);
    await settle();
    player.start(10);
    expect(elements[0]?.muted).toBe(true);
    player.dispose();
  });

  it("waits for the next touch when neither way of playing is allowed", async () => {
    const { Context } = audioHarness();
    const blocked = class extends Context {
      override resume = vi.fn(async () => {});
    };
    vi.stubGlobal("AudioContext", blocked);
    mediaHarness(blocked, { allowPlay: false });
    const playing = vi.fn();
    const player = createPurrPlayer(playing);
    player.unlock();
    player.prime(10);
    await settle();
    expect(player.start(10)).toBe(false);
    expect(playing).not.toHaveBeenCalledWith(true);
    player.dispose();
  });
});

describe("rendered purr track", () => {
  it("is a mono 16-bit WAV at the given rate", async () => {
    const blob = encodeWav(new Float32Array([0, 1, -1]), 22050);
    const bytes = await new Promise<ArrayBuffer>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.readAsArrayBuffer(blob);
    });
    const view = new DataView(bytes);
    expect(blob.type).toBe("audio/wav");
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(22050);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getInt16(46, true)).toBe(32767);
    expect(view.getInt16(48, true)).toBe(-32768);
  });
});
