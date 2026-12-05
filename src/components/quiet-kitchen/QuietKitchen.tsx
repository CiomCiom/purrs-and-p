import { useHydrated } from "@tanstack/react-router";
import { Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

import {
  type FeedingState,
  type Phase,
  type Point,
  PURR_MS,
  canPickUp,
  inMouthZone,
  initialFeedingState,
  mouthZoneRadius,
  nextBoundary,
  phaseAt,
  pickUp,
  purrEndsAt,
  putBack,
  release,
  settle,
  switchHold,
} from "@/lib/feeding";
import { type PurrPlayer, createPurrPlayer } from "@/lib/purr-audio";

import { BowlArt, FoodPieceArt } from "./BowlArt";
import { CatArt } from "./CatArt";
import { LampArt, LightPool, WindowArt } from "./KitchenArt";

/** How far above the finger the piece is shown on touch screens, in px. */
const TOUCH_LIFT = 56;
/** Movement below this still counts as a tap, in px. */
const TAP_SLOP = 8;
/** Matches the lift of a selected piece in CSS (3.25rem). */
const SELECT_LIFT = 52;
/** How quickly the eyes catch up with what they follow, in ms. */
const GAZE_EASE_MS = 110;
/** A click this soon after a pointer event was already handled by it, in ms. */
const POINTER_CLICK_WINDOW = 600;

interface Drag {
  pointerId: number;
  start: Point;
  moved: boolean;
  touch: boolean;
  wasSelected: boolean;
  home: Point;
  mouth: Point;
  radius: number;
}

type GazeValues = [gx: number, gy: number, lean: number];

interface Gaze {
  /** Ease toward these values, or take them at once when `instant`. */
  lookToward(target: GazeValues, instant: boolean): void;
  cancel(): void;
}

/** Eases the cat's gaze toward its target a little every frame, so the eyes glide. */
function createGaze(getCat: () => HTMLElement | null): Gaze {
  let current: GazeValues = [0, 0, 0];
  let target: GazeValues = [0, 0, 0];
  let frame: number | null = null;
  let last = 0;

  const paint = () => {
    const cat = getCat();
    if (!cat) return;
    cat.style.setProperty("--gx", current[0].toFixed(4));
    cat.style.setProperty("--gy", current[1].toFixed(4));
    cat.style.setProperty("--lean", current[2].toFixed(4));
  };

  const glide = (now: number) => {
    const blend = 1 - Math.exp(-Math.min(64, Math.max(0, now - last)) / GAZE_EASE_MS);
    last = now;
    const next: GazeValues = [
      current[0] + (target[0] - current[0]) * blend,
      current[1] + (target[1] - current[1]) * blend,
      current[2] + (target[2] - current[2]) * blend,
    ];
    const settled = next.every((value, index) => Math.abs((target[index] ?? 0) - value) < 0.002);
    current = settled ? target : next;
    paint();
    frame = settled ? null : window.requestAnimationFrame(glide);
  };

  return {
    lookToward(next, instant) {
      target = next;
      if (instant) {
        if (frame !== null) window.cancelAnimationFrame(frame);
        frame = null;
        current = next;
        paint();
      } else if (frame === null) {
        last = performance.now();
        frame = window.requestAnimationFrame(glide);
      }
    },
    cancel() {
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = null;
    },
  };
}

function centerOf(element: Element): Point {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

export function QuietKitchen() {
  const hydrated = useHydrated();

  const catRef = useRef<HTMLDivElement>(null);
  const mouthRef = useRef<HTMLButtonElement>(null);
  const foodRef = useRef<HTMLButtonElement>(null);
  const slotRef = useRef<HTMLSpanElement>(null);

  const [game, setGame] = useState<FeedingState>(initialFeedingState);
  const gameRef = useRef(game);
  const [phase, setPhase] = useState<Phase>("ready");
  const phaseRef = useRef<Phase>("ready");
  const [dragNear, setDragNear] = useState(false);
  const [mouthHot, setMouthHot] = useState(false);
  const [muted, setMuted] = useState(false);
  const [soundPlaying, setSoundPlaying] = useState(false);

  const dragRef = useRef<Drag | null>(null);
  const playerRef = useRef<PurrPlayer | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const lastPointerAt = useRef(Number.NEGATIVE_INFINITY);
  const reducedMotion = useRef(false);
  /** Where the cursor last was, or null when there is none to watch. */
  const pointerRef = useRef<Point | null>(null);
  const [nearBowl, setNearBowl] = useState(false);

  const commit = useCallback((next: FeedingState) => {
    if (next === gameRef.current) return;
    gameRef.current = next;
    setGame(next);
  }, []);

  const getPlayer = useCallback(() => {
    playerRef.current ??= createPurrPlayer(setSoundPlaying);
    return playerRef.current;
  }, []);

  const gazeRef = useRef<Gaze | null>(null);

  /** Point the cat's eyes (and lean) at a spot on screen, or at the bowl. */
  const lookAt = useCallback((target: Point | null, leanIn = false) => {
    const cat = catRef.current;
    const slot = slotRef.current;
    if (!cat || !slot) return;
    const rect = cat.getBoundingClientRect();
    if (rect.width === 0) return;
    const eyes = { x: rect.left + rect.width * 0.515, y: rect.top + rect.height * 0.36 };
    const spot = target ?? centerOf(slot);
    const dx = spot.x - eyes.x;
    const dy = spot.y - eyes.y;
    const distance = Math.hypot(dx, dy) || 1;
    // The glance grows gradually with distance, so the eyes glide instead of snapping to the rim.
    const reach = Math.tanh(distance / (rect.width * 0.6)) * (target ? 1 : 0.7);
    let gx = (dx / distance) * reach;
    let gy = (dy / distance) * reach;
    let lean = target && leanIn ? Math.min(1, Math.max(0, 1 - distance / (rect.width * 1.1))) : 0;
    if (reducedMotion.current) {
      // Poses instead of motion: a few fixed glances, leaning or not.
      gx = Math.round(gx * 2) / 2;
      gy = Math.round(gy * 2) / 2;
      lean = lean > 0.45 ? 1 : 0;
    }
    gazeRef.current ??= createGaze(() => catRef.current);
    gazeRef.current.lookToward([gx, gy, lean], reducedMotion.current);
  }, []);

  /** Bring the visible phase in line with the clock and arm the next change. */
  const syncPhase = useCallback(() => {
    window.clearTimeout(timerRef.current);
    const now = performance.now();
    const state = gameRef.current;
    const next = phaseAt(state, now);
    const previous = phaseRef.current;

    if (next !== previous) {
      phaseRef.current = next;
      setPhase(next);
      if (next === "purring" && document.visibilityState === "visible") {
        const remaining = (purrEndsAt(state) ?? now) - now;
        getPlayer().start(remaining / 1000);
      }
      if (next === "ready") {
        playerRef.current?.stop();
        commit(settle(state, now));
      }
    }

    const boundary = nextBoundary(gameRef.current, now);
    if (boundary !== null) {
      timerRef.current = window.setTimeout(syncPhase, Math.max(0, boundary - now) + 1);
    }
  }, [commit, getPlayer]);

  const endDrag = useCallback(() => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragNear(false);
    if (drag) {
      try {
        foodRef.current?.releasePointerCapture(drag.pointerId);
      } catch {
        // The pointer is already gone.
      }
    }
  }, []);

  /** Put the piece back in the bowl, however it was being carried. */
  const cancelHold = useCallback(() => {
    endDrag();
    commit(putBack(gameRef.current));
  }, [commit, endDrag]);

  const feed = useCallback(() => {
    const food = foodRef.current;
    const mouth = mouthRef.current;
    const slot = slotRef.current;
    if (food && mouth && slot) {
      const from = centerOf(slot);
      const to = centerOf(mouth);
      food.style.setProperty("--mx", `${(to.x - from.x).toFixed(1)}px`);
      food.style.setProperty("--my", `${(to.y - from.y).toFixed(1)}px`);
    }
    endDrag();
    getPlayer().unlock();
    commit(release(gameRef.current, true, performance.now()));
    syncPhase();
    // Shape the purr while the cat chews, so it starts on the dot.
    window.setTimeout(() => playerRef.current?.prime(PURR_MS / 1000), 80);
    if (mouth && document.activeElement === mouth) food?.focus({ preventScroll: true });
  }, [commit, endDrag, getPlayer, syncPhase]);

  const moveDrag = useCallback(
    (drag: Drag, clientX: number, clientY: number): boolean => {
      const piece = { x: clientX, y: clientY - (drag.touch ? TOUCH_LIFT : 0) };
      const food = foodRef.current;
      if (food) {
        food.style.setProperty("--dx", `${(piece.x - drag.home.x).toFixed(1)}px`);
        food.style.setProperty("--dy", `${(piece.y - drag.home.y).toFixed(1)}px`);
      }
      const near = inMouthZone(piece, drag.mouth, drag.radius);
      setDragNear(near);
      lookAt(piece, true);
      return near;
    },
    [lookAt],
  );

  const onFoodPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    lastPointerAt.current = performance.now();
    if (event.pointerType === "mouse" && event.button !== 0) return;
    // A second finger or button never takes a second piece.
    if (dragRef.current) return;
    const cat = catRef.current;
    const mouth = mouthRef.current;
    const slot = slotRef.current;
    if (!cat || !mouth || !slot) return;

    const state = gameRef.current;
    const now = performance.now();
    const wasSelected = state.held === "select";
    if (wasSelected) commit(switchHold(state, "drag"));
    else if (canPickUp(state, now)) commit(pickUp(state, "drag", now));
    else return;

    getPlayer().unlock();
    getPlayer().prime(PURR_MS / 1000);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Dragging still works without capture while the pointer stays on the page.
    }
    const touch = event.pointerType !== "mouse";
    const drag: Drag = {
      pointerId: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      moved: false,
      touch,
      wasSelected,
      home: centerOf(slot),
      mouth: centerOf(mouth),
      radius: mouthZoneRadius(cat.getBoundingClientRect().width, touch),
    };
    dragRef.current = drag;
    moveDrag(drag, event.clientX, event.clientY);
  };

  const onFoodPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { clientX: x, clientY: y } = event;
    const root = document.documentElement;
    if (x < 0 || y < 0 || x > root.clientWidth || y > root.clientHeight) {
      cancelHold();
      return;
    }
    if (Math.hypot(x - drag.start.x, y - drag.start.y) > TAP_SLOP) drag.moved = true;
    moveDrag(drag, x, y);
  };

  const onFoodPointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    lastPointerAt.current = performance.now();
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    // Touch activation is granted on release, not reliably on pointerdown.
    getPlayer().unlock();
    const atMouth = moveDrag(drag, event.clientX, event.clientY);
    if (atMouth) {
      feed();
    } else if (!drag.moved && !drag.wasSelected) {
      // A plain tap or click selects the piece for the two-step way of feeding.
      endDrag();
      commit(switchHold(gameRef.current, "select"));
    } else {
      cancelHold();
    }
  };

  const onFoodPointerLost = (event: ReactPointerEvent<HTMLButtonElement>) => {
    lastPointerAt.current = performance.now();
    const drag = dragRef.current;
    if (drag && event.pointerId === drag.pointerId) cancelHold();
  };

  /** Keyboard and assistive-technology activation; pointers are handled above. */
  const onFoodClick = () => {
    if (performance.now() - lastPointerAt.current < POINTER_CLICK_WINDOW) return;
    if (dragRef.current) return;
    const state = gameRef.current;
    if (state.held === "select") {
      commit(putBack(state));
      return;
    }
    const next = pickUp(state, "select", performance.now());
    if (next !== state) {
      getPlayer().unlock();
      getPlayer().prime(PURR_MS / 1000);
      commit(next);
    }
  };

  const onMouthClick = () => {
    if (gameRef.current.held === "select" && !dragRef.current) feed();
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    getPlayer().setMuted(next);
    if (!next) getPlayer().unlock();
  };

  // Where the cat looks follows what is happening.
  useEffect(() => {
    if (dragRef.current) return;
    const slot = slotRef.current;
    if (game.held === "select" && slot) {
      const home = centerOf(slot);
      lookAt({ x: home.x, y: home.y - SELECT_LIFT }, true);
    } else {
      lookAt(pointerRef.current);
    }
  }, [game.held, phase, lookAt]);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const applyMotion = () => {
      reducedMotion.current = motion.matches;
      if (!dragRef.current) lookAt(pointerRef.current);
    };
    applyMotion();
    motion.addEventListener("change", applyMotion);

    // With nothing in hand the cat watches the cursor, and brightens when it nears the bowl.
    const forgetPointer = () => {
      pointerRef.current = null;
      setNearBowl(false);
      if (!dragRef.current && gameRef.current.held === "none") lookAt(null);
    };
    const onPointerMove = (event: PointerEvent) => {
      const point = { x: event.clientX, y: event.clientY };
      pointerRef.current = point;
      const bowl = foodRef.current?.getBoundingClientRect();
      if (bowl) {
        const dx = point.x - (bowl.left + bowl.width / 2);
        const dy = point.y - (bowl.top + bowl.height / 2);
        setNearBowl(Math.hypot(dx, dy) <= Math.max(bowl.width * 0.85, 110));
      }
      if (!dragRef.current && gameRef.current.held === "none") lookAt(point);
    };
    // A lifted finger is gone; a mouse stays where it was.
    const onPointerGone = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") forgetPointer();
    };
    const onPointerLeave = () => {
      if (dragRef.current) cancelHold();
      forgetPointer();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && gameRef.current.held !== "none") cancelHold();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        cancelHold();
        // Stop the sound; coming back never restarts it.
        playerRef.current?.stop();
      } else {
        syncPhase();
      }
    };
    const onPageHide = () => {
      cancelHold();
      playerRef.current?.stop();
    };
    const dropDrag = () => {
      if (dragRef.current) cancelHold();
    };
    // Rotating or resizing mid-drag returns the piece; the purr clock is untouched.
    const onResize = () => {
      if (dragRef.current) cancelHold();
      else if (gameRef.current.held === "none") lookAt(pointerRef.current);
    };

    // Phones only allow sound from certain finished gestures, and not always from
    // the end of a drag, so every tap, release and key press asks for it.
    const allowSound = () => getPlayer().unlock();
    const gestures = ["touchend", "pointerup", "mousedown", "click", "keydown"] as const;
    for (const type of gestures) {
      document.addEventListener(type, allowSound, { capture: true, passive: true });
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onVisibility);
    document.documentElement.addEventListener("mouseleave", onPointerLeave);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerGone);
    window.addEventListener("pointercancel", onPointerGone);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("blur", dropDrag);
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      motion.removeEventListener("change", applyMotion);
      for (const type of gestures) document.removeEventListener(type, allowSound, true);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("visibilitychange", onVisibility);
      document.documentElement.removeEventListener("mouseleave", onPointerLeave);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerGone);
      window.removeEventListener("pointercancel", onPointerGone);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("blur", dropDrag);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, [cancelHold, getPlayer, lookAt, syncPhase]);

  useEffect(
    () => () => {
      window.clearTimeout(timerRef.current);
      gazeRef.current?.cancel();
      playerRef.current?.dispose();
      playerRef.current = null;
    },
    [],
  );

  const selected = game.held === "select";
  const eager = nearBowl && phase === "ready" && game.held === "none";
  const near = phase === "ready" && (dragNear || (selected && mouthHot));
  // The smile stays on once a piece is in hand, until the mouth opens for it.
  const smiling = eager || (phase === "ready" && game.held !== "none" && !near);
  const audible = soundPlaying && !muted;
  const purring = phase === "purring";

  return (
    <main
      className="qk-root"
      data-live={hydrated ? "true" : "false"}
      data-phase={phase}
      data-held={game.held}
      data-near={near ? "true" : "false"}
      data-eager={eager ? "true" : "false"}
      data-smile={smiling ? "true" : "false"}
      data-audible={audible ? "true" : "false"}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className="qk-panel">
        <div className="qk-floor" />
        <div className="qk-pool">
          <LightPool />
        </div>
        <div className="qk-halftone" />
        <div className="qk-floor-line" />
        <div className="qk-window">
          <WindowArt />
        </div>
        <div className="qk-lamp">
          <span className="qk-cord" />
          <LampArt />
        </div>

        <div className="qk-bowl">
          <BowlArt />
          <button
            ref={foodRef}
            type="button"
            className="qk-food-btn"
            aria-label="Pick up food"
            aria-pressed={selected}
            aria-disabled={phase !== "ready"}
            onPointerDown={onFoodPointerDown}
            onPointerMove={onFoodPointerMove}
            onPointerUp={onFoodPointerUp}
            onPointerCancel={onFoodPointerLost}
            onLostPointerCapture={onFoodPointerLost}
            onClick={onFoodClick}
          >
            <span className="qk-slot" ref={slotRef}>
              <span className="qk-piece">
                <FoodPieceArt />
              </span>
            </span>
          </button>
        </div>

        <div className="qk-cat" ref={catRef}>
          <CatArt />
          <button
            ref={mouthRef}
            type="button"
            className="qk-mouth-btn"
            aria-label="Feed the cat"
            aria-disabled={!selected}
            onClick={onMouthClick}
            onFocus={() => setMouthHot(true)}
            onBlur={() => setMouthHot(false)}
            onPointerEnter={() => setMouthHot(true)}
            onPointerLeave={() => setMouthHot(false)}
          />
          <p
            className="qk-purr"
            aria-hidden="true"
            data-show={purring && !audible ? "true" : "false"}
          >
            Purr…
          </p>
        </div>

        <header className="qk-caption">
          <h1 className="qk-title">Feed the Kitty</h1>
          <p className="qk-hint">Drag a piece of food to the cat.</p>
          <p className="sr-only">Select a piece of food, then select the cat.</p>
        </header>

        <button type="button" className="qk-mute" onClick={toggleMute}>
          {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
          <span>{muted ? "Unmute sound" : "Mute sound"}</span>
        </button>

        <p className="sr-only" role="status">
          {purring ? "Purr…" : ""}
        </p>
        <div className="qk-grain" />
      </div>
    </main>
  );
}
