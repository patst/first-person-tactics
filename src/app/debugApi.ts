import type { SimState } from '../core';
import type { TargetView } from '../ui/hud';

/**
 * A small read-only window API for e2e tests and debugging. It must never change state:
 * tests drive the game through real keyboard, mouse and touch input.
 */
export interface DebugApi {
  version: string;
  getState(): SimState;
  /** The selected target with its screen box and hit chances, or null. */
  getTarget(): TargetView | null;
}

declare global {
  interface Window {
    __fpt?: DebugApi;
  }
}

export function installDebugApi(
  getState: () => SimState,
  getTarget: () => TargetView | null,
): void {
  window.__fpt = {
    version: __APP_VERSION__,
    getState: () => structuredClone(getState()),
    getTarget: () => structuredClone(getTarget()),
  };
}
