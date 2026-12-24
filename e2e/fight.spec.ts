import { expect, test, type Page } from '@playwright/test';
import { collectPageErrors, expectTouchTarget, getState, startGame } from './helpers';

/**
 * The range mission (src/core/scenario.ts): one enemy 10 m straight ahead, facing away.
 * It stands in the middle of the screen at the start.
 */
async function tapEnemy(page: Page, isMobile: boolean): Promise<void> {
  const vp = page.viewportSize()!;
  const at = { x: vp.width / 2, y: vp.height / 2 + 5 };
  if (isMobile) await page.touchscreen.tap(at.x, at.y);
  else await page.mouse.click(at.x, at.y);
}

test.describe('shooting (GDD §4.3)', () => {
  test('tapping an enemy shows the shot choices next to it', async ({ page, isMobile }) => {
    const errors = collectPageErrors(page);
    await startGame(page, '?mission=range&seed=2');
    await expect(page.getByTestId('shot-snap')).toBeHidden();
    await tapEnemy(page, isMobile);
    await expect(page.getByTestId('shot-snap')).toBeVisible();
    for (const id of ['shot-snap', 'shot-head', 'shot-torso', 'shot-arms', 'shot-legs']) {
      await expect(page.getByTestId(id)).toContainText('%');
    }
    await expect(page.getByTestId('fire')).toContainText('Fire');
    if (isMobile) {
      for (const id of ['shot-head', 'fire', 'reload', 'bandage'])
        await expectTouchTarget(page, id);
    }
    const target = await page.evaluate(() => window.__fpt!.getTarget());
    expect(target?.enemyId).toBe('e1');
    expect(target?.distance).toBeCloseTo(10, 0);
    expect(errors).toEqual([]);
  });

  test('an aimed shot costs a round and the enemy fights back', async ({ page, isMobile }) => {
    await startGame(page, '?mission=range&seed=2');
    await tapEnemy(page, isMobile);
    await expect(page.getByTestId('shot-snap')).toBeVisible();
    if (isMobile) {
      await page.getByTestId('shot-head').tap();
      await expect(page.getByTestId('shot-head')).toHaveClass(/active/);
      await page.getByTestId('fire').tap();
    } else {
      // With the mouse captured: a key picks the shot, a second click on the enemy fires.
      await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
      await page.keyboard.press('2');
      await expect(page.getByTestId('shot-head')).toHaveClass(/active/);
      await tapEnemy(page, false);
    }
    await expect.poll(async () => (await getState(page)).player.ammo).toBe(19);
    await expect.poll(async () => (await getState(page)).enemies.e1!.mind.mode).toBe('fight');
    await expect(page.getByTestId('ammo')).toContainText('19/20');
  });

  test('reloading fills the magazine (GDD §4.3)', async ({ page, isMobile }) => {
    await startGame(page, '?mission=range&seed=2');
    await tapEnemy(page, isMobile);
    await expect(page.getByTestId('shot-snap')).toBeVisible();
    if (isMobile) {
      await page.getByTestId('fire').tap();
    } else {
      await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
      await tapEnemy(page, false);
    }
    await expect.poll(async () => (await getState(page)).player.ammo).toBe(19);
    if (isMobile) await page.getByTestId('reload').tap();
    else await page.keyboard.press('r');
    await expect.poll(async () => (await getState(page)).player.ammo, { timeout: 8000 }).toBe(20);
    expect((await getState(page)).player.spareMags).toBe(2);
  });
});

test.describe('mission (GDD §4c)', () => {
  test('the HUD shows the objective, health and ammo', async ({ page }) => {
    await startGame(page);
    await expect(page.getByTestId('objective')).toContainText('intel');
    await expect(page.getByTestId('hp')).toHaveAttribute('data-value', '40');
    await expect(page.getByTestId('ammo')).toContainText('20/20');
    const s = await getState(page);
    expect(s.mission.name).toBe('yard');
    expect(s.enemyOrder.length).toBe(3);
  });

  test('a checkpoint is saved at the start and resumes after a reload', async ({ page }) => {
    await startGame(page);
    await page.getByTestId('crouch').click();
    await expect.poll(async () => (await getState(page)).player.stance).toBe('crouch');
    // The start checkpoint was saved before crouching, so a reload resumes standing.
    await startGame(page);
    await expect(page.getByTestId('toast')).toContainText('checkpoint');
    expect((await getState(page)).player.stance).toBe('stand');
  });
});
