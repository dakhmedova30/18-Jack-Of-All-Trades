import { expect, test, type Locator, type Page } from '@playwright/test';
import { registerNewBusiness } from './helpers';

/*
 * A closed popup (the account menu, the notification panel, the table menus) stays in the page
 * with the `hidden` attribute, so only the stylesheet decides whether it disappears. When a popup's
 * own `display: flex` overrode `hidden`, menus stayed on screen after closing. The unit tests can't
 * see that (jsdom doesn't apply the stylesheet), so these check it in a real browser.
 */

/**
 * The popups with this role and name that are on screen. A plain role query skips elements with
 * `hidden`, so it would find nothing, and pass, even while a closed popup still showed. So this
 * includes hidden ones, then keeps those actually visible.
 */
function shown(page: Page, role: 'menu' | 'dialog', name: string): Locator {
  return page.getByRole(role, { name, includeHidden: true }).filter({ visible: true });
}

/** Clicks outside any popup, on something that does nothing when clicked: the page heading. */
async function clickOutside(page: Page): Promise<void> {
  await page.getByRole('heading', { level: 1 }).click();
}

test('the account menu closes when you click outside it or press Escape', async ({ page }) => {
  const { name } = await registerNewBusiness(page);
  const avatar = page.getByRole('button', { name: `Account menu for ${name}` });

  await avatar.click();
  await expect(shown(page, 'menu', 'Account')).toHaveCount(1);
  await clickOutside(page);
  await expect(shown(page, 'menu', 'Account')).toHaveCount(0);

  await avatar.click();
  await expect(shown(page, 'menu', 'Account')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(shown(page, 'menu', 'Account')).toHaveCount(0);
});

test('the account menu closes after you pick Settings or Help and Support', async ({ page }) => {
  const { name } = await registerNewBusiness(page);
  const avatar = page.getByRole('button', { name: `Account menu for ${name}` });

  await avatar.click();
  await page.getByRole('menuitem', { name: 'Settings' }).click();
  await expect(page).toHaveURL(/\/settings/);
  await expect(shown(page, 'menu', 'Account')).toHaveCount(0);

  await avatar.click();
  await page.getByRole('menuitem', { name: 'Help and Support' }).click();
  await expect(page).toHaveURL('/help');
  await expect(shown(page, 'menu', 'Account')).toHaveCount(0);
});

test('the notification panel closes when you click outside it', async ({ page }) => {
  await registerNewBusiness(page);

  await page
    .getByRole('button', { name: /^Notifications/ })
    .filter({ visible: true })
    .click();
  await expect(shown(page, 'dialog', 'Notifications')).toHaveCount(1);
  await clickOutside(page);
  await expect(shown(page, 'dialog', 'Notifications')).toHaveCount(0);
});
