import { BALANCE, weaponOf, type EnemyMode, type SimState } from '../core';

/** A readable name for an enemy: "Guard 1" for the first in the mission's order. */
export function enemyName(state: SimState, id: string): string {
  const i = state.enemyOrder.indexOf(id);
  return i >= 0 ? `Guard ${i + 1}` : id;
}
import { STICK_RADIUS_PX, type ShotKey, type StickState } from '../app/input';

/**
 * The HUD only displays state and forwards button presses (GDD §4.2). Touch targets ≥ 44 px.
 * The shot choices (GDD §4.3, Q17) sit next to the target in the view, not in a panel.
 */
export interface HudActions {
  crouch(): void;
  endTurn(): void;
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
  private readonly endTurnButton: HTMLButtonElement;
  private readonly banner: HTMLElement;
  private readonly bannerTitle: HTMLElement;
  private readonly bannerPips: HTMLElement;
  private readonly bannerSub: HTMLElement;
  private readonly moveBar: HTMLElement;
  private readonly moveFill: HTMLElement;
  private readonly moveText: HTMLElement;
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
    this.vignette = el('div', 'hud-combat-vignette', { 'aria-hidden': 'true' });
    this.bloodEdge = el('div', 'hud-blood', { 'aria-hidden': 'true' });
    this.hurtFlash = el('div', 'hud-hurt', { 'aria-hidden': 'true' });
    this.hint = el('div', 'hud-hint', { 'data-testid': 'hint' });
    this.hint.textContent = touch
      ? 'Left thumb: move · right side: look · tap an enemy to aim · in a fight you have 2 actions per turn'
      : 'Click to look around · W A S D move · Shift run · C crouch · click an enemy to aim, again to fire · 1–5 shot · R reload · B bandage · E end turn';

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
    this.endTurnButton = button('End turn', 'end-turn', 'End your turn (E)', () =>
      actions.endTurn(),
    );
    this.endTurnButton.classList.add('hud-end-turn');
    this.endTurnButton.hidden = true;
    buttons.append(this.bandageButton, this.reloadButton, this.crouchButton, this.endTurnButton);

    // ---- combat turn banner (GDD §3.2) ----
    this.banner = el('div', 'hud-banner', { 'data-testid': 'turn-banner' });
    this.bannerTitle = el('span', 'hud-banner-title');
    this.bannerPips = el('span', 'hud-banner-pips', { 'data-testid': 'actions-left' });
    this.bannerSub = el('div', 'hud-banner-sub');
    const head = el('div', 'hud-banner-head');
    head.append(this.bannerTitle, this.bannerPips);
    this.moveBar = el('div', 'hud-move', { 'data-testid': 'move-bar' });
    this.moveFill = el('div', 'hud-move-fill');
    this.moveText = el('span', 'hud-move-text');
    this.moveBar.append(this.moveFill, this.moveText);
    this.banner.append(head, this.bannerSub, this.moveBar);
    this.banner.hidden = true;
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
      this.banner,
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
    const combat = state.clock.combat;
    const myTurn = combat?.phase === 'player';
    this.vignette.classList.toggle('on', !!combat);
    this.vignette.classList.toggle('enemy', combat?.phase === 'enemy');
    this.updateBanner(state);
    this.endTurnButton.hidden = !myTurn;
    const pips = (n: number) => (combat ? ` ${'●'.repeat(n)}` : '');
    const cost = BALANCE.combat.cost;
    const left = combat?.actionsLeft ?? 99;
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
    const enemyTurn = combat?.phase === 'enemy';
    this.reloadButton.textContent = `Reload${pips(cost.reload)}`;
    this.reloadButton.disabled =
      p.ammo >= weaponOf(p).magazine ||
      p.spareMags === 0 ||
      !!p.action ||
      enemyTurn ||
      left < cost.reload;
    this.bandageButton.textContent = `Bandage ${p.bandages}${pips(cost.bandage)}`;
    this.bandageButton.disabled =
      w.bleeding === 0 || p.bandages === 0 || !!p.action || enemyTurn || left < cost.bandage;
    this.busyText.textContent =
      p.action?.kind === 'reload' ? 'Reloading…' : p.action?.kind === 'bandage' ? 'Bandaging…' : '';

    // Target overlay.
    const t = v.target;
    this.overlay.hidden = !t || !t.box;
    this.fireButton.hidden = !t;
    if (t) {
      const chance = t.chances[t.choice];
      this.fireButton.textContent = t.blocked ? t.blocked : `Fire ${chance}%`;
      const shotCost = t.choice === 'snap' ? cost.snap : cost.aimed;
      this.fireButton.disabled =
        !!t.blocked || !!p.action || p.ammo === 0 || enemyTurn || left < shotCost;
      for (const c of CHOICES) {
        const b = this.chipButtons.get(c.key)!;
        const pct = t.chances[c.key];
        const chipCost = c.key === 'snap' ? cost.snap : cost.aimed;
        b.textContent = (pct === null ? c.label : `${c.label} ${pct}%`) + pips(chipCost);
        b.classList.toggle('active', t.choice === c.key);
        b.classList.toggle('too-dear', !!combat && left < chipCost);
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

  /** GDD §3.2: whose turn it is, the actions left, and the move under way. */
  private updateBanner(state: SimState): void {
    const combat = state.clock.combat;
    this.banner.hidden = !combat;
    if (!combat) return;
    const mine = combat.phase === 'player';
    this.banner.classList.toggle('enemy', !mine);
    this.banner.dataset.phase = combat.phase;
    this.bannerTitle.textContent = mine ? 'Your turn' : 'Enemy turn';
    const total = BALANCE.combat.actionsPerTurn;
    this.bannerPips.textContent = mine
      ? '●'.repeat(Math.max(0, combat.actionsLeft)) +
        '○'.repeat(Math.max(0, total - combat.actionsLeft))
      : '';
    this.bannerPips.dataset.value = String(combat.actionsLeft);
    this.bannerSub.textContent = mine
      ? `Turn ${combat.turn}`
      : combat.actor
        ? `${enemyName(state, combat.actor)} acts`
        : '';
    const moving = mine && combat.moveLeft !== null;
    this.moveBar.hidden = !moving;
    if (moving) {
      const left = combat.moveLeft ?? 0;
      this.moveFill.style.width = `${(left / BALANCE.combat.moveMetres) * 100}%`;
      this.moveText.textContent = left > 0 ? `Move: ${left.toFixed(1)} m left` : 'Move used';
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
