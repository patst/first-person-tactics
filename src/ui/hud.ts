import type { SimState } from '../core';
import { STICK_RADIUS_PX, type StickState } from '../app/input';

/**
 * The HUD only displays state and forwards button presses (GDD §4.2). Touch targets ≥ 44 px.
 */
export interface HudActions {
  crouch(): void;
  focus(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  attrs: Record<string, string> = {},
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = className;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

export class Hud {
  private readonly focusButton: HTMLButtonElement;
  private readonly focusFill: HTMLElement;
  private readonly crouchButton: HTMLButtonElement;
  private readonly hint: HTMLElement;
  private readonly stickBase: HTMLElement;
  private readonly stickKnob: HTMLElement;
  private readonly vignette: HTMLElement;

  constructor(root: HTMLElement, actions: HudActions, touch: boolean) {
    root.append(el('div', 'hud-crosshair', { 'aria-hidden': 'true' }));
    this.vignette = el('div', 'hud-focus-vignette', { 'aria-hidden': 'true' });
    this.hint = el('div', 'hud-hint', { 'data-testid': 'hint' });
    this.hint.textContent = touch
      ? 'Left thumb: move · right side: look · Focus: the world moves only when you do'
      : 'Click to look around · W A S D move · Shift run · C crouch · F focus · Esc frees the mouse';

    const buttons = el('div', 'hud-buttons');
    this.crouchButton = el('button', 'hud-button', { type: 'button', 'data-testid': 'crouch' });
    this.crouchButton.textContent = 'Crouch';
    this.crouchButton.addEventListener('click', () => actions.crouch());
    this.focusButton = el('button', 'hud-button hud-focus', {
      type: 'button',
      'data-testid': 'focus',
      'aria-pressed': 'false',
      title: 'Focus (F): the world only moves while you move',
    });
    const label = el('span', 'hud-focus-label');
    label.textContent = 'Focus';
    const meter = el('span', 'hud-focus-meter', { 'aria-hidden': 'true' });
    this.focusFill = el('span', 'hud-focus-fill');
    meter.append(this.focusFill);
    this.focusButton.append(label, meter);
    this.focusButton.addEventListener('click', () => actions.focus());
    // Buttons must not start a stick or look drag underneath them.
    for (const b of [this.crouchButton, this.focusButton]) {
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
    }
    buttons.append(this.crouchButton, this.focusButton);

    this.stickBase = el('div', 'hud-stick', { 'data-testid': 'move-stick', 'aria-hidden': 'true' });
    this.stickKnob = el('div', 'hud-stick-knob');
    this.stickBase.append(this.stickKnob);
    this.stickBase.style.width = this.stickBase.style.height = `${STICK_RADIUS_PX * 2}px`;
    this.stickBase.hidden = true;

    root.append(this.vignette, this.hint, buttons, this.stickBase);
  }

  update(state: SimState, stick: StickState | null, pointerLocked: boolean): void {
    const f = state.clock.focus;
    this.focusButton.classList.toggle('active', f.active);
    this.focusButton.setAttribute('aria-pressed', String(f.active));
    this.focusButton.dataset.meter = String(Math.round(f.meter));
    this.focusFill.style.width = `${f.meter}%`;
    this.vignette.classList.toggle('on', f.active);
    const crouched = state.player.stance === 'crouch';
    this.crouchButton.textContent = crouched ? 'Stand' : 'Crouch';
    this.hint.hidden = pointerLocked;

    this.stickBase.hidden = !stick;
    if (stick) {
      this.stickBase.style.left = `${stick.origin.x - STICK_RADIUS_PX}px`;
      this.stickBase.style.top = `${stick.origin.y - STICK_RADIUS_PX}px`;
      const kx = stick.knob.x - stick.origin.x;
      const ky = stick.knob.y - stick.origin.y;
      this.stickKnob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
    }
  }
}
