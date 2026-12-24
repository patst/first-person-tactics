import './ui/styles.css';
import {
  BALANCE,
  createMission,
  distance,
  shotPreview,
  stepSim,
  type BodyPart,
  type MissionName,
  type SimEvent,
  type SimState,
} from './core';
import { simpleBrain } from './ai';
import { installDebugApi } from './app/debugApi';
import { InputCollector, type ShotKey } from './app/input';
import { clearCheckpoint, loadCheckpoint, saveCheckpoint } from './app/persistence';
import { pickQuality, WorldView } from './render/worldView';
import { enemyName, Hud, type TargetView } from './ui/hud';

const SHOT_KEYS: ShotKey[] = ['snap', 'head', 'torso', 'arms', 'legs'];
const BLOCK_TEXT = {
  downed: 'Down',
  outOfRange: 'Out of range',
  noLineOfSight: 'No line of sight',
} as const;
const REJECT_TEXT = {
  noAmmo: 'Magazine empty — reload (R)',
  busy: 'Busy',
  noTarget: 'No target',
  noBandage: 'No bandages left',
  notBleeding: 'Not bleeding',
  fullMag: 'Magazine is full',
  noActions: 'Not enough actions left — end your turn (E)',
  notYourTurn: 'Wait for your turn',
} as const;

/** `?mission=range|yard&seed=n` start a fresh mission (used by tests); otherwise a checkpoint resumes. */
function startState(): { state: SimState; resumed: boolean } {
  const params = new URLSearchParams(location.search);
  const name = params.get('mission');
  const seed = Number(params.get('seed') ?? '') || 1;
  if (name === 'range' || name === 'yard')
    return { state: createMission(name as MissionName, seed), resumed: false };
  const saved = loadCheckpoint();
  if (saved && saved.mission.status === 'playing') return { state: saved, resumed: true };
  return { state: createMission('yard', seed), resumed: false };
}

/** Fixed-tick game loop (GDD §3.1): input → ticks → render with interpolation. */
function boot(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
  const hudRoot = document.querySelector<HTMLElement>('#hud');
  if (!canvas || !hudRoot) throw new Error('Missing #game-canvas or #hud element.');

  const touch = window.matchMedia('(pointer: coarse)').matches;
  const start = startState();
  let state = start.state;
  let prev = state;
  let checkpoint: SimState = state;
  saveCheckpoint(state); // GDD §4c: mission start is a checkpoint

  const lowQuality = new URLSearchParams(location.search).get('quality') === 'low';
  const view = new WorldView(canvas, state.world, pickQuality(touch, lowQuality));
  let target: { enemyId: string; choice: ShotKey } | null = null;

  const fire = () => {
    if (!target) return;
    const part: BodyPart = target.choice === 'snap' ? 'torso' : target.choice;
    input.pressFire({ targetId: target.enemyId, aimed: target.choice !== 'snap', part });
  };

  const input = new InputCollector(canvas, {
    onTap(x, y, locked) {
      if (state.mission.status !== 'playing') return;
      const hit = view.pick(x, y);
      if (!hit) {
        if (!locked) target = null;
        return;
      }
      // With the mouse captured, clicking the selected enemy again fires (GDD §4.2).
      if (locked && target?.enemyId === hit.enemyId) fire();
      else
        target = {
          enemyId: hit.enemyId,
          choice: target?.enemyId === hit.enemyId ? target.choice : 'snap',
        };
    },
    onShotKey(choice) {
      if (target) target = { ...target, choice };
    },
  });

  const restart = (from: SimState) => {
    state = prev = from;
    target = null;
    hud.showEnd(null, false);
  };
  const hud = new Hud(
    hudRoot,
    {
      crouch: () => input.pressCrouch(),
      endTurn: () => input.pressEndTurn(),
      reload: () => input.pressReload(),
      bandage: () => input.pressBandage(),
      fire,
      choose: (choice) => {
        if (target) target = { ...target, choice };
      },
      retry: () => restart(checkpoint),
      newMission: () => {
        const fresh = createMission(state.mission.name, state.rng.seed + 1);
        checkpoint = fresh;
        saveCheckpoint(fresh);
        restart(fresh);
      },
    },
    touch,
  );
  if (start.resumed) hud.toast('Resumed from checkpoint');

  const onEvent = (e: SimEvent) => {
    switch (e.type) {
      case 'shot': {
        view.shot(state, e.shooterId, e.targetId, e.hit, e.part);
        if (e.targetId === 'player') {
          if (e.hit) hud.hurt();
          // GDD §3.2: say what the acting enemy did.
          const result = e.hit ? `hits your ${e.part} −${e.damage}` : 'misses';
          hud.toast(`${enemyName(state, e.shooterId)} fires — ${result}`, 1100);
          break;
        }
        const enemy = state.enemies[e.targetId];
        const box = enemy && view.screenBox(enemy);
        if (box) {
          const text = e.hit ? `${e.crit ? 'Crit ' : ''}${e.part} −${e.damage}` : 'Miss';
          hud.float(box.x, box.top, text, e.hit ? (e.crit ? 'crit' : 'hit') : 'miss');
        }
        break;
      }
      case 'rejected':
        hud.toast(REJECT_TEXT[e.reason]);
        break;
      case 'combatStarted':
        hud.toast('Contact! Combat goes turn by turn', 1600);
        break;
      case 'combatEnded':
        hud.toast('Combat over — real time again', 1600);
        break;
      case 'intel':
        hud.toast('Intel secured — get to the extraction');
        break;
      case 'checkpoint':
        checkpoint = state;
        saveCheckpoint(state);
        break;
      case 'downed':
        if (target?.enemyId === e.id) target = null;
        break;
      case 'won':
        clearCheckpoint();
        hud.showEnd('won', false);
        break;
      case 'lost':
        hud.showEnd('lost', true);
        break;
      default:
        break;
    }
  };

  const targetView = (): TargetView | null => {
    if (!target) return null;
    const enemy = state.enemies[target.enemyId];
    if (!enemy || enemy.downed) return null;
    const chances = {} as Record<ShotKey, number | null>;
    let blocked: string | null = null;
    for (const key of SHOT_KEYS) {
      const preview = shotPreview(state.world, state.player, enemy, {
        aimed: key !== 'snap',
        part: key === 'snap' ? 'torso' : key,
      });
      chances[key] = preview.blocked ? null : preview.chance;
      if (preview.blocked) blocked = BLOCK_TEXT[preview.blocked];
    }
    return {
      enemyId: enemy.id,
      box: view.screenBox(enemy),
      distance: distance(state.player.pos, enemy.pos),
      choice: target.choice,
      chances,
      blocked,
    };
  };

  let acc = 0;
  let last = performance.now();
  const tick = BALANCE.tickSeconds;
  const frame = (now: number) => {
    const dt = Math.min(0.25, (now - last) / 1000);
    acc += dt;
    last = now;
    while (acc >= tick) {
      prev = state;
      state = stepSim(state, input.take(), simpleBrain);
      for (const e of state.events) onEvent(e);
      acc -= tick;
    }
    view.render(prev, state, acc / tick, dt);
    hud.update({
      state,
      stick: input.stick,
      pointerLocked: input.pointerLocked,
      target: targetView(),
      alerts: state.enemyOrder.flatMap((id) => {
        const e = state.enemies[id]!;
        const box = !e.downed && view.screenBox(e);
        return box ? [{ enemyId: id, x: box.x, y: box.top - 18, mode: e.mind.mode }] : [];
      }),
    });
    // Ready once the first frame is drawn, so the enemies can be picked.
    document.body.dataset.ready = 'true';
    requestAnimationFrame(frame);
  };
  installDebugApi(
    () => state,
    () => targetView(),
  );
  requestAnimationFrame(frame);
}

boot();
