import { expect, type Page } from '@playwright/test';
import type { SimState } from '../src/core';

/**
 * Opens the game; `query` like `?mission=range&seed=2` starts a fixed test mission.
 * Always at low quality: CI renders in software, and full resolution makes frames slow.
 */
export async function startGame(page: Page, query = ''): Promise<void> {
  await page.goto(`/${query}${query ? '&' : '?'}quality=low`);
  await page.waitForSelector('body[data-ready=true]');
}

export async function getState(page: Page): Promise<SimState> {
  return page.evaluate(() => window.__fpt!.getState());
}

export function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

/** One finger down at `from`, moved to `to` in steps and held there (CDP touch). */
export async function holdTouch(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Promise<() => Promise<void>> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ ...from, id: 1 }],
  });
  for (let i = 1; i <= 8; i++) {
    const p = {
      x: from.x + ((to.x - from.x) * i) / 8,
      y: from.y + ((to.y - from.y) * i) / 8,
      id: 1,
    };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
  }
  return async () => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
}

export async function expectTouchTarget(page: Page, testId: string): Promise<void> {
  const box = await page.getByTestId(testId).boundingBox();
  expect(box, testId).not.toBeNull();
  expect(box!.width, testId).toBeGreaterThanOrEqual(44);
  expect(box!.height, testId).toBeGreaterThanOrEqual(44);
}
