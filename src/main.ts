import './ui/styles.css';
import { BALANCE, createSim, createTestYard, stepSim, type SimState } from './core';
import { installDebugApi } from './app/debugApi';
import { InputCollector } from './app/input';
import { pickQuality, WorldView } from './render/worldView';
import { Hud } from './ui/hud';

/** Fixed-tick game loop (GDD §3.1): input → ticks → render with interpolation. */
function boot(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
  const hudRoot = document.querySelector<HTMLElement>('#hud');
  if (!canvas || !hudRoot) throw new Error('Missing #game-canvas or #hud element.');

  const touch = window.matchMedia('(pointer: coarse)').matches;
  const world = createTestYard();
  const view = new WorldView(canvas, world, pickQuality(touch));
  const input = new InputCollector(canvas);
  const hud = new Hud(
    hudRoot,
    { crouch: () => input.pressCrouch(), focus: () => input.pressFocus() },
    touch,
  );

  let state: SimState = createSim(world, { x: 0, z: 4 });
  let prev = state;
  let acc = 0;
  let last = performance.now();
  const tick = BALANCE.tickSeconds;

  const frame = (now: number) => {
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (acc >= tick) {
      prev = state;
      state = stepSim(state, input.take());
      acc -= tick;
    }
    view.render(prev, state, acc / tick);
    hud.update(state, input.stick, input.pointerLocked);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  installDebugApi(() => state);
  document.body.dataset.ready = 'true';
}

boot();
