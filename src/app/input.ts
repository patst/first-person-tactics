import { NO_INPUT, type BodyPart, type TickInput } from '../core';

/**
 * Collects player input between ticks (GDD §4.2) and hands it out as one `TickInput` per tick.
 * - Desktop: click the view to capture the mouse (pointer lock), W A S D to move, Shift to run,
 *   C to crouch, E or Enter ends the turn in combat, Esc frees the mouse.
 *   With the mouse captured, a click picks the enemy under the crosshair (a second click on it
 *   fires); keys 1–5 choose Snap / Head / Torso / Arms / Legs, R reloads, B bandages.
 * - Touch: the left half of the screen is a move stick that appears under the thumb; dragging
 *   on the right half looks around. A short tap anywhere picks what is under the finger.
 *   Buttons in the HUD crouch, fire, reload, bandage and end the turn.
 */
export type ShotKey = 'snap' | BodyPart;

export interface InputHandlers {
  /** A tap or click at a screen point; `locked` when the mouse is captured (point = centre). */
  onTap(x: number, y: number, locked: boolean): void;
  onShotKey(choice: ShotKey): void;
}

const TAP_MS = 300;
const MAX_MOUSE_JUMP_PX = 250;
const TAP_PX = 12;
const SHOT_KEYS: Record<string, ShotKey> = {
  '1': 'snap',
  '2': 'head',
  '3': 'torso',
  '4': 'arms',
  '5': 'legs',
};
const MOUSE_RAD_PER_PX = 0.0022;
const TOUCH_LOOK_RAD_PER_PX = 0.006;
/** Thumb travel for full speed, CSS px. */
export const STICK_RADIUS_PX = 56;

export interface StickState {
  origin: { x: number; y: number };
  knob: { x: number; y: number };
}

export class InputCollector {
  private readonly keys = new Set<string>();
  private lookYaw = 0;
  private lookPitch = 0;
  private crouch = false;
  private endTurn = false;
  private fire: TickInput['fire'] = null;
  private reload = false;
  private bandage = false;
  private readonly downs = new Map<number, { x: number; y: number; t: number }>();
  private stickId: number | null = null;
  private lookId: number | null = null;
  private lookLast = { x: 0, y: 0 };
  /** The touch stick, for drawing it; null when not held. */
  stick: StickState | null = null;

  constructor(
    private readonly target: HTMLElement,
    private readonly handlers: InputHandlers,
  ) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'c') this.crouch = true;
      else if (k === 'e' || k === 'enter') this.endTurn = true;
      else if (k === 'r') this.reload = true;
      else if (k === 'b') this.bandage = true;
      else if (SHOT_KEYS[k]) handlers.onShotKey(SHOT_KEYS[k]);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== target) return;
      // Some browsers report one huge jump right after the mouse is captured: ignore it.
      if (Math.abs(e.movementX) > MAX_MOUSE_JUMP_PX || Math.abs(e.movementY) > MAX_MOUSE_JUMP_PX)
        return;
      this.lookYaw -= e.movementX * MOUSE_RAD_PER_PX;
      this.lookPitch -= e.movementY * MOUSE_RAD_PER_PX;
    });
    target.addEventListener('pointerdown', (e) => this.onDown(e));
    target.addEventListener('pointermove', (e) => this.onMove(e));
    target.addEventListener('pointerup', (e) => this.onUp(e));
    target.addEventListener('pointercancel', (e) => this.onUp(e));
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  get pointerLocked(): boolean {
    return document.pointerLockElement === this.target;
  }

  pressCrouch(): void {
    this.crouch = true;
  }

  pressEndTurn(): void {
    this.endTurn = true;
  }

  pressFire(fire: NonNullable<TickInput['fire']>): void {
    this.fire = fire;
  }

  pressReload(): void {
    this.reload = true;
  }

  pressBandage(): void {
    this.bandage = true;
  }

  /** The input for the next tick; one-shot presses and look deltas go to the first tick only. */
  take(): TickInput {
    const k = this.keys;
    let forward =
      (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    let strafe =
      (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    let run = k.has('shift');
    if (this.stick) {
      const dx = (this.stick.knob.x - this.stick.origin.x) / STICK_RADIUS_PX;
      const dy = (this.stick.knob.y - this.stick.origin.y) / STICK_RADIUS_PX;
      forward = -dy;
      strafe = dx;
      run = Math.hypot(dx, dy) > 0.95; // stick at the rim runs
    }
    const input: TickInput = {
      ...NO_INPUT,
      forward,
      strafe,
      run,
      lookYaw: this.lookYaw,
      lookPitch: this.lookPitch,
      toggleCrouch: this.crouch,
      endTurn: this.endTurn,
      fire: this.fire,
      reload: this.reload,
      bandage: this.bandage,
    };
    this.lookYaw = this.lookPitch = 0;
    this.crouch = this.endTurn = this.reload = this.bandage = false;
    this.fire = null;
    return input;
  }

  private onDown(e: PointerEvent): void {
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;
      if (this.pointerLocked) {
        const r = this.target.getBoundingClientRect();
        this.handlers.onTap(r.left + r.width / 2, r.top + r.height / 2, true);
        return;
      }
      this.handlers.onTap(e.clientX, e.clientY, false);
      void this.target.requestPointerLock?.()?.catch?.(() => {});
      return;
    }
    this.target.setPointerCapture(e.pointerId);
    this.downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
    const leftHalf = e.clientX < this.target.clientWidth / 2;
    if (leftHalf && this.stickId === null) {
      this.stickId = e.pointerId;
      const at = { x: e.clientX, y: e.clientY };
      this.stick = { origin: at, knob: { ...at } };
    } else if (!leftHalf && this.lookId === null) {
      this.lookId = e.pointerId;
      this.lookLast = { x: e.clientX, y: e.clientY };
    }
  }

  private onMove(e: PointerEvent): void {
    if (e.pointerId === this.stickId && this.stick) {
      const o = this.stick.origin;
      let dx = e.clientX - o.x;
      let dy = e.clientY - o.y;
      const len = Math.hypot(dx, dy);
      if (len > STICK_RADIUS_PX) {
        dx = (dx / len) * STICK_RADIUS_PX;
        dy = (dy / len) * STICK_RADIUS_PX;
      }
      this.stick.knob = { x: o.x + dx, y: o.y + dy };
    } else if (e.pointerId === this.lookId) {
      this.lookYaw -= (e.clientX - this.lookLast.x) * TOUCH_LOOK_RAD_PER_PX;
      this.lookPitch -= (e.clientY - this.lookLast.y) * TOUCH_LOOK_RAD_PER_PX;
      this.lookLast = { x: e.clientX, y: e.clientY };
    }
  }

  private onUp(e: PointerEvent): void {
    const down = this.downs.get(e.pointerId);
    this.downs.delete(e.pointerId);
    if (
      e.type === 'pointerup' &&
      down &&
      performance.now() - down.t < TAP_MS &&
      Math.hypot(e.clientX - down.x, e.clientY - down.y) < TAP_PX
    ) {
      this.handlers.onTap(e.clientX, e.clientY, false);
    }
    if (e.pointerId === this.stickId) {
      this.stickId = null;
      this.stick = null;
    } else if (e.pointerId === this.lookId) {
      this.lookId = null;
    }
  }
}
