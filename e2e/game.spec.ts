import { expect, test } from '@playwright/test';
import { collectPageErrors, expectTouchTarget, getState, holdTouch, startGame } from './helpers';

test.describe('M0: first-person grey box', () => {
  test('loads without errors and shows the HUD', async ({ page }) => {
    const errors = collectPageErrors(page);
    await startGame(page);
    await expect(page.getByTestId('focus')).toBeVisible();
    await expect(page.getByTestId('hint')).toBeVisible();
    await expectTouchTarget(page, 'focus');
    await expectTouchTarget(page, 'crouch');
    expect(errors).toEqual([]);
  });

  test('moving walks the soldier forward (GDD §4.1, §4.2)', async ({ page, isMobile }) => {
    await startGame(page);
    const before = (await getState(page)).player.pos;
    if (isMobile) {
      const vp = page.viewportSize()!;
      const from = { x: vp.width * 0.25, y: vp.height * 0.7 };
      const release = await holdTouch(page, from, { x: from.x, y: from.y - 40 });
      await expect(page.getByTestId('move-stick')).toBeVisible();
      await page.waitForTimeout(500);
      await release();
    } else {
      await page.keyboard.down('w');
      await page.waitForTimeout(500);
      await page.keyboard.up('w');
    }
    const after = (await getState(page)).player.pos;
    expect(after.z).toBeLessThan(before.z - 0.3); // heading 0 looks towards −z
    expect(Math.abs(after.x - before.x)).toBeLessThan(0.05);
  });

  test('dragging on the right side looks around (touch, GDD §4.2)', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch look; the mouse needs pointer lock, which headless tests lack');
    await startGame(page);
    const vp = page.viewportSize()!;
    const from = { x: vp.width * 0.75, y: vp.height * 0.5 };
    const release = await holdTouch(page, from, { x: from.x + 60, y: from.y });
    await release();
    expect((await getState(page)).player.yaw).toBeLessThan(-0.1); // dragging right turns right
  });

  test('focus mode freezes the world while the soldier stands still (GDD §3.2)', async ({
    page,
  }) => {
    await startGame(page);
    await page.getByTestId('focus').click();
    await expect(page.getByTestId('focus')).toHaveAttribute('aria-pressed', 'true');
    const t0 = (await getState(page)).clock.worldTime;
    await page.waitForTimeout(400);
    const s = await getState(page);
    expect(s.clock.worldTime).toBe(t0);
    expect(s.clock.focus.meter).toBeLessThan(100);

    await page.getByTestId('focus').click();
    await expect(page.getByTestId('focus')).toHaveAttribute('aria-pressed', 'false');
    await page.waitForTimeout(200);
    expect((await getState(page)).clock.worldTime).toBeGreaterThan(t0);
  });

  test('the crouch button lowers the stance', async ({ page }) => {
    await startGame(page);
    await page.getByTestId('crouch').click();
    await expect(page.getByTestId('crouch')).toHaveText('Stand');
    expect((await getState(page)).player.stance).toBe('crouch');
  });
});
