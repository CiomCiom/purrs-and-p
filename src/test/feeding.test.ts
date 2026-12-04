import { describe, expect, it } from "vitest";

import {
  CHEW_MS,
  PURR_MS,
  canPickUp,
  inMouthZone,
  initialFeedingState,
  mouthZoneRadius,
  phaseAt,
  pickUp,
  purrEndsAt,
  putBack,
  release,
  settle,
} from "@/lib/feeding";

const fed = (at: number) => release(pickUp(initialFeedingState, "drag", at), true, at);

describe("feeding rules", () => {
  it("purrs for exactly 10 seconds after the chew", () => {
    const state = fed(1000);
    const purrStart = 1000 + CHEW_MS;

    expect(PURR_MS).toBe(10_000);
    expect(phaseAt(state, purrStart - 1)).toBe("chewing");
    expect(phaseAt(state, purrStart)).toBe("purring");
    expect(phaseAt(state, purrStart + 9_999)).toBe("purring");
    expect(phaseAt(state, purrStart + 10_000)).toBe("ready");
    expect(purrEndsAt(state)).toBe(purrStart + 10_000);
  });

  it("carries only one piece at a time", () => {
    const held = pickUp(initialFeedingState, "drag", 0);

    expect(held.held).toBe("drag");
    expect(pickUp(held, "select", 5)).toBe(held);
  });

  it("returns the piece to the bowl on a miss without feeding the cat", () => {
    const missed = release(pickUp(initialFeedingState, "drag", 0), false, 50);

    expect(missed).toEqual({ held: "none", fedAt: null });
    expect(phaseAt(missed, 60)).toBe("ready");
    expect(putBack(pickUp(initialFeedingState, "select", 0))).toEqual(initialFeedingState);
  });

  it("refuses new food while the cat chews or purrs, so the purr is never extended", () => {
    const state = fed(0);

    expect(canPickUp(state, 100)).toBe(false);
    expect(canPickUp(state, CHEW_MS + 5_000)).toBe(false);
    expect(pickUp(state, "drag", CHEW_MS + 5_000)).toBe(state);
    expect(release(state, true, CHEW_MS + 5_000)).toBe(state);
    expect(purrEndsAt(state)).toBe(CHEW_MS + 10_000);
  });

  it("can be fed again, endlessly, once the purr is over", () => {
    let state = initialFeedingState;
    let now = 0;
    for (let round = 0; round < 5; round += 1) {
      state = release(pickUp(state, "select", now), true, now);
      expect(phaseAt(state, now)).toBe("chewing");
      now += CHEW_MS + PURR_MS;
      state = settle(state, now);
      expect(canPickUp(state, now)).toBe(true);
    }
  });

  it("keeps the mouth zone finger-sized on small screens", () => {
    expect(mouthZoneRadius(200, true)).toBe(80);
    expect(mouthZoneRadius(200, false)).toBe(64);
    expect(mouthZoneRadius(500, false)).toBe(100);
    expect(inMouthZone({ x: 60, y: 0 }, { x: 0, y: 0 }, 64)).toBe(true);
    expect(inMouthZone({ x: 60, y: 40 }, { x: 0, y: 0 }, 64)).toBe(false);
  });
});
