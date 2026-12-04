import { afterEach, describe, expect, it, vi } from "vitest";

import { createPurrPlayer } from "@/lib/purr-audio";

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
  return { sources };
}

afterEach(() => vi.unstubAllGlobals());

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
});
