import { BALANCE, weaponOf, type EnemyMode, type SimState } from '../core';
import { STICK_RADIUS_PX, type ShotKey, type StickState } from '../app/input';

/**
 * The HUD only displays state and forwards button presses (GDD §4.2). Touch targets ≥ 44 px.
 * The shot choices (GDD §4.3, Q17) sit next to the target in the view, not in a panel.
 */
export interface HudActions {
  crouch(): void;
  focus(): void;
  reload(): void;
  bandage(): void;
  fire(): void;
  choose(choice: ShotKey): void;
  retry(): void;
  newMission(): void;
}

export interface TargetView {
  enemyId: string;
  box: { x: number; top: number; bottom: number; width: number } | null;
  distance: number;
  choice: ShotKey;
  /** Hit chance per choice; null when the shot is blocked. */
  chances: Record<ShotKey, number | null>;
  blocked: string | null;
}

export interface HudView {
  state: SimState;
  stick: StickState | null;
  pointerLocked: boolean;
  target: TargetView | null;
  alerts: { enemyId: string; x: number; y: number; mode: EnemyMode }[];
}

const CHOICES: { key: ShotKey; label: string; hotkey: string }[] = [
  { key: 'snap', label: 'Snap', hotkey: '1' },
  { key: 'head', label: 'Head', hotkey: '2' },
  { key: 'torso', label: 'Torso', hotkey: '3' },
  { key: 'arms', label: 'Arms', hotkey: '4' },
  { key: 'legs', label: 'Legs', hotkey: '5' },
];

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

function button(
  label: string,
  testId: string,
  title: string,
  onClick: () => void,
): HTMLButtonElement {
  const b = el('button', 'hud-button', { type: 'button', 'data-testid': testId, title });
  b.textContent = label;
  b.addEventListener('click', onClick);
  // Buttons must not start a stick or look drag underneath them.
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  return b;
}

export class Hud {
  private readonly focusButton: HTMLButtonElement;
  private readonly focusFill: HTMLElement;
  private readonly crouchButton: HTMLButtonElement;
  private readonly reloadButton: HTMLButtonElement;
  private readonly bandageButton: HTMLButtonElement;
  private readonly fireButton: HTMLButtonElement;
  private readonly hint: HTMLElement;
  private readonly stickBase: HTMLElement;
  private readonly stickKnob: HTMLElement;
  private readonly vignette: HTMLElement;
  private readonly bloodEdge: HTMLElement;
  private readonly hurtFlash: HTMLElement;
  private readonly objective: HTMLElement;
  private readonly hpFill: HTMLElement;
  private readonly hpBar: HTMLElement;
  private readonly woundsText: HTMLElement;
  private readonly ammoText: HTMLElement;
  private readonly busyText: HTMLElement;
  private readonly overlay: HTMLElement;
  private readonly brackets: HTMLElement;
  private readonly targetLabel: HTMLElement;
  private readonly chips: HTMLElement;
  private readonly chipButtons = new Map<ShotKey, HTMLButtonElement>();
  private readonly alertLayer: HTMLElement;
  private readonly alerts = new Map<string, HTMLElement>();
  private readonly toastEl: HTMLElement;
  private readonly fx: HTMLElement;
  private readonly endOverlay: HTMLElement;
  private readonly endTitle: HTMLElement;
  private readonly endText: HTMLElement;
  private readonly retryButton: HTMLButtonElement;
  private toastTimer: number | undefined;

  constructor(root: HTMLElement, actions: HudActions, touch: boolean) {
    root.append(el('div', 'hud-crosshair', { 'aria-hidden': 'true' }));
    this.vignette = el('div', 'hud-focus-vignette', { 'aria-hidden': 'true' });
    this.bloodEdge = el('div', 'hud-blood', { 'aria-hidden': 'true' });
    this.hurtFlash = el('div', 'hud-hurt', { 'aria-hidden': 'true' });
    this.hint = el('div', 'hud-hint', { 'data-testid': 'hint' });
    this.hint.textContent = touch
      ? 'Left thumb: move · right side: look · tap an enemy to aim · Focus: the world moves only when you do'
      : 'Click to look around · W A S D move · Shift run · C crouch · F focus · click an enemy to aim, again to fire · 1–5 shot · R reload · B bandage';

    // ---- status (top left) ----
    const status = el('div', 'hud-status');
    this.objective = el('div', 'hud-objective', { 'data-testid': 'objective' });
    this.hpBar = el('div', 'hud-hp', { 'data-testid': 'hp' });
    this.hpFill = el('div', 'hud-hp-fill');
    this.hpBar.append(this.hpFill);
    this.woundsText = el('div', 'hud-wounds', { 'data-testid': 'wounds' });
    this.ammoText = el('div', 'hud-ammo', { 'data-testid': 'ammo' });
    status.append(this.objective, this.hpBar, this.woundsText, this.ammoText);

    this.busyText = el('div', 'hud-busy', { 'data-testid': 'busy' });

    // ---- buttons (bottom right) ----
    const buttons = el('div', 'hud-buttons');
    this.crouchButton = button('Crouch', 'crouch', 'Crouch / stand (C)', () => actions.crouch());
    this.reloadButton = button('Reload', 'reload', 'Reload (R)', () => actions.reload());
    this.bandageButton = button('Bandage', 'bandage', 'Bandage: stops bleeding (B)', () =>
      actions.bandage(),
    );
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
    this.focusButton.addEventListener('pointerdown', (e) => e.stopPropagation());
    buttons.append(this.bandageButton, this.reloadButton, this.crouchButton, this.focusButton);
    this.fireButton = button('Fire', 'fire', 'Fire at the target (click it again)', () =>
      actions.fire(),
    );
    this.fireButton.classList.add('hud-fire');
    this.fireButton.hidden = true;
    // Fire sits above the button row, however many lines the row wraps to.
    const actionsColumn = el('div', 'hud-actions');
    actionsColumn.append(this.fireButton, buttons);

    // ---- target overlay (GDD §4.3, Q17) ----
    this.overlay = el('div', 'hud-target', { 'data-testid': 'target-overlay' });
    this.brackets = el('div', 'hud-brackets');
    this.targetLabel = el('div', 'hud-target-label');
    this.brackets.append(this.targetLabel);
    this.chips = el('div', 'hud-chips');
    for (const c of CHOICES) {
      const b = button('', `shot-${c.key}`, `${c.label} (${c.hotkey})`, () =>
        actions.choose(c.key),
      );
      b.classList.add('hud-chip');
      this.chipButtons.set(c.key, b);
      this.chips.append(b);
    }
    this.overlay.append(this.brackets, this.chips);
    this.overlay.hidden = true;

    this.alertLayer = el('div', 'hud-alerts', { 'aria-hidden': 'true' });

    this.stickBase = el('div', 'hud-stick', { 'data-testid': 'move-stick', 'aria-hidden': 'true' });
    this.stickKnob = el('div', 'hud-stick-knob');
    this.stickBase.append(this.stickKnob);
    this.stickBase.style.width = this.stickBase.style.height = `${STICK_RADIUS_PX * 2}px`;
    this.stickBase.hidden = true;

    this.toastEl = el('div', 'hud-toast', { 'data-testid': 'toast', role: 'status' });
    this.fx = el('div', 'hud-fx', { 'aria-hidden': 'true' });

    // ---- mission end ----
    this.endOverlay = el('div', 'hud-end', { 'data-testid': 'end-overlay' });
    const box = el('div', 'hud-end-box');
    this.endTitle = el('div', 'hud-end-title', { 'data-testid': 'end-title' });
    this.endText = el('div', 'hud-end-text');
    const row = el('div', 'hud-end-row');
    this.retryButton = button(
      'Retry from checkpoint',
      'retry',
      'Retry from the last checkpoint',
      () => actions.retry(),
    );
    row.append(
      this.retryButton,
      button('New mission', 'new-mission', 'Start the mission again', () => actions.newMission()),
    );
    box.append(this.endTitle, this.endText, row);
    this.endOverlay.append(box);
    this.endOverlay.hidden = true;

    root.append(
      this.vignette,
      this.bloodEdge,
      this.hurtFlash,
      this.alertLayer,
      this.overlay,
      this.hint,
      status,
      this.busyText,
      actionsColumn,
      this.stickBase,
      this.toastEl,
      this.fx,
      this.endOverlay,
    );
  }

  update(v: HudView): void {
    const { state } = v;
    const p = state.player;
    const f = state.clock.focus;
    this.focusButton.classList.toggle('active', f.active);
    this.focusButton.setAttribute('aria-pressed', String(f.active));
    this.focusButton.dataset.meter = String(Math.round(f.meter));
    this.focusFill.style.width = `${f.meter}%`;
    this.vignette.classList.toggle('on', f.active);
    this.crouchButton.textContent = p.stance === 'crouch' ? 'Stand' : 'Crouch';
    this.hint.hidden = v.pointerLocked || !!v.target || state.tick > 60 * 20;

    // Status.
    const m = state.mission;
    this.objective.textContent = m.hasIntel
      ? 'Get to the extraction (green area)'
      : 'Find the intel (yellow case)';
    this.hpFill.style.width = `${(p.hp / p.maxHp) * 100}%`;
    this.hpBar.dataset.value = String(p.hp);
    const w = p.wounds;
    const tags = [
      w.legs > 0 ? `Leg ×${w.legs}` : '',
      w.arms > 0 ? `Arm ×${w.arms}` : '',
      w.bleeding > 0 ? `Bleeding ×${w.bleeding}` : '',
    ].filter(Boolean);
    this.woundsText.textContent = tags.join(' · ');
    this.woundsText.hidden = tags.length === 0;
    this.ammoText.textContent = `${weaponOf(p).name} ${p.ammo}/${weaponOf(p).magazine} · ${p.spareMags} mags`;
    this.bloodEdge.style.opacity = String(
      Math.min(1, w.bleeding / BALANCE.wounds.maxBleeding) * 0.9,
    );
    this.reloadButton.disabled = p.ammo >= weaponOf(p).magazine || p.spareMags === 0 || !!p.action;
    this.bandageButton.textContent = `Bandage ${p.bandages}`;
    this.bandageButton.disabled = w.bleeding === 0 || p.bandages === 0 || !!p.action;
    this.busyText.textContent =
      p.action?.kind === 'reload' ? 'Reloading…' : p.action?.kind === 'bandage' ? 'Bandaging…' : '';

    // Target overlay.
    const t = v.target;
    this.overlay.hidden = !t || !t.box;
    this.fireButton.hidden = !t;
    if (t) {
      const chance = t.chances[t.choice];
      this.fireButton.textContent = t.blocked ? t.blocked : `Fire ${chance}%`;
      this.fireButton.disabled = !!t.blocked || !!p.action || p.ammo === 0;
      for (const c of CHOICES) {
        const b = this.chipButtons.get(c.key)!;
        const pct = t.chances[c.key];
        b.textContent = pct === null ? c.label : `${c.label} ${pct}%`;
        b.classList.toggle('active', t.choice === c.key);
      }
      if (t.box) {
        const { x, top, bottom, width } = t.box;
        Object.assign(this.brackets.style, {
          left: `${x - width / 2}px`,
          top: `${top}px`,
          width: `${width}px`,
          height: `${bottom - top}px`,
        });
        this.targetLabel.textContent = `${Math.round(t.distance)} m`;
        // Chips beside the target; flip to the left side near the right edge.
        const chipsW = 120;
        const right = x + width / 2 + 10;
        const left = right + chipsW > window.innerWidth - 8 ? x - width / 2 - 10 - chipsW : right;
        const chipsH = CHOICES.length * 52;
        const topY = Math.min(
          Math.max(8, (top + bottom) / 2 - chipsH / 2),
          window.innerHeight - chipsH - 140,
        );
        Object.assign(this.chips.style, {
          left: `${Math.max(8, left)}px`,
          top: `${Math.max(8, topY)}px`,
        });
      }
    }

    // Alert markers over enemies that noticed something.
    const seen = new Set<string>();
    for (const a of v.alerts) {
      if (a.mode === 'patrol') continue;
      seen.add(a.enemyId);
      let mark = this.alerts.get(a.enemyId);
      if (!mark) {
        mark = el('div', 'hud-alert', { 'data-testid': `alert-${a.enemyId}` });
        this.alerts.set(a.enemyId, mark);
        this.alertLayer.append(mark);
      }
      mark.textContent = a.mode === 'fight' ? '!' : '?';
      mark.classList.toggle('fight', a.mode === 'fight');
      mark.style.transform = `translate(${a.x}px, ${a.y}px) translate(-50%, -100%)`;
    }
    for (const [id, mark] of this.alerts) {
      if (!seen.has(id)) {
        mark.remove();
        this.alerts.delete(id);
      }
    }

    this.stickBase.hidden = !v.stick;
    if (v.stick) {
      const s = v.stick;
      this.stickBase.style.left = `${s.origin.x - STICK_RADIUS_PX}px`;
      this.stickBase.style.top = `${s.origin.y - STICK_RADIUS_PX}px`;
      this.stickKnob.style.transform = `translate(calc(-50% + ${s.knob.x - s.origin.x}px), calc(-50% + ${s.knob.y - s.origin.y}px))`;
    }
  }

  toast(text: string, ms = 1800): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  /** Floating text at a screen point (hits, misses). */
  float(x: number, y: number, text: string, kind: 'hit' | 'miss' | 'crit'): void {
    const f = el('div', `hud-float ${kind}`);
    f.textContent = text;
    f.style.left = `${x}px`;
    f.style.top = `${y}px`;
    this.fx.append(f);
    window.setTimeout(() => f.remove(), 1100);
  }

  hurt(): void {
    this.hurtFlash.classList.remove('on');
    void this.hurtFlash.offsetWidth; // restart the animation
    this.hurtFlash.classList.add('on');
  }

  showEnd(result: 'won' | 'lost' | null, canRetry: boolean): void {
    this.endOverlay.hidden = result === null;
    if (!result) return;
    this.endTitle.textContent = result === 'won' ? 'Mission complete' : "You're down";
    this.endText.textContent =
      result === 'won'
        ? 'You got the intel out.'
        : 'The mission failed. Try again from the last checkpoint.';
    this.retryButton.hidden = result === 'won' || !canRetry;
  }
}
