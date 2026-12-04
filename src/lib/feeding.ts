// Pure rules of the feeding loop. Phases are derived from timestamps, so a
// throttled or hidden tab can never stretch or restart the purr.

export const CHEW_MS = 700;
export const PURR_MS = 10_000;

export type Phase = "ready" | "chewing" | "purring";
export type Held = "none" | "drag" | "select";

export interface FeedingState {
  held: Held;
  /** Timestamp of the last successful feeding, or null when the cat is ready. */
  fedAt: number | null;
}

export interface Point {
  x: number;
  y: number;
}

export const initialFeedingState: FeedingState = { held: "none", fedAt: null };

export function phaseAt(state: FeedingState, now: number): Phase {
  if (state.fedAt === null) return "ready";
  const elapsed = now - state.fedAt;
  if (elapsed < CHEW_MS) return "chewing";
  if (elapsed < CHEW_MS + PURR_MS) return "purring";
  return "ready";
}

/** When the purr that follows the last feeding ends, or null. */
export function purrEndsAt(state: FeedingState): number | null {
  return state.fedAt === null ? null : state.fedAt + CHEW_MS + PURR_MS;
}

/** Timestamp of the next phase change, or null when nothing is pending. */
export function nextBoundary(state: FeedingState, now: number): number | null {
  if (state.fedAt === null) return null;
  const phase = phaseAt(state, now);
  if (phase === "chewing") return state.fedAt + CHEW_MS;
  if (phase === "purring") return state.fedAt + CHEW_MS + PURR_MS;
  return null;
}

export function canPickUp(state: FeedingState, now: number): boolean {
  return state.held === "none" && phaseAt(state, now) === "ready";
}

/** Take one piece from the bowl. Ignored while one is held or the cat is busy. */
export function pickUp(state: FeedingState, mode: "drag" | "select", now: number): FeedingState {
  if (!canPickUp(state, now)) return state;
  return { held: mode, fedAt: null };
}

/** Change how the held piece is carried (dragging vs. selected). */
export function switchHold(state: FeedingState, mode: "drag" | "select"): FeedingState {
  if (state.held === "none" || state.held === mode) return state;
  return { ...state, held: mode };
}

/** Return the held piece to the bowl. */
export function putBack(state: FeedingState): FeedingState {
  if (state.held === "none") return state;
  return { ...state, held: "none" };
}

/** Let go of the held piece: the cat eats only when it is released at the mouth. */
export function release(state: FeedingState, atMouth: boolean, now: number): FeedingState {
  if (state.held === "none") return state;
  if (!atMouth) return putBack(state);
  return { held: "none", fedAt: now };
}

/** Clear a finished feeding so the timestamps do not linger. */
export function settle(state: FeedingState, now: number): FeedingState {
  if (state.fedAt === null || phaseAt(state, now) !== "ready") return state;
  return { ...state, fedAt: null };
}

/** Radius of the mouth drop zone in CSS pixels; never shrinks below a finger-sized target. */
export function mouthZoneRadius(catSize: number, touch: boolean): number {
  return Math.max(catSize * 0.2, touch ? 80 : 64);
}

export function inMouthZone(point: Point, mouth: Point, radius: number): boolean {
  return Math.hypot(point.x - mouth.x, point.y - mouth.y) <= radius;
}
