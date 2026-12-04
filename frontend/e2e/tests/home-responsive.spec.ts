import { expect, test } from '@playwright/test';
import { addItem, addSale, registerNewBusiness } from './helpers';

test.use({ viewport: { width: 950, height: 900 } });

test('Home card layouts follow available content width when the sidebar toggles', async ({
  page,
}) => {
  await registerNewBusiness(page);
  const itemName = 'Botanical Pressed Flower Garden Bookmark Collection';
  await addItem(page, { name: itemName, qty: 4, unitPrice: '5.00' });
  await addSale(page, { item: itemName, qty: 1 });
  await page.goto('/');

  const cards = page.locator('.home-cards');
  const columnCount = (selector: string) =>
    page.locator(selector).evaluate((element) => {
      const tracks = getComputedStyle(element).gridTemplateColumns.trim();
      return tracks ? tracks.split(/\s+/).length : 0;
    });

  // At this viewport, the expanded sidebar leaves room for one 24rem card, not two.
  await expect.poll(() => columnCount('.home-cards')).toBe(1);

  const sales = page
    .locator('.home-card')
    .filter({ has: page.getByRole('heading', { name: 'Sales', exact: true }) });
  const salesRow = sales.locator('.home-activity__row').first();
  await expect(salesRow.locator('.home-activity__label')).toContainText(itemName);
  await expect(salesRow.locator('.home-activity__date')).toBeVisible();
  await expect(salesRow.locator('.home-activity__amount')).toBeVisible();
  await expect.poll(() => columnCount('.home-activity__row')).toBe(3);

  const analytics = page
    .locator('.home-card')
    .filter({ has: page.getByRole('heading', { name: 'Analytics', exact: true }) });
  const chart = analytics.locator('.home-chart');
  await expect(chart.locator('.viz')).toBeVisible();
  await expect.poll(() => columnCount('.home-chart')).toBe(3);
  await expect(chart.locator('.home-chart__legend')).toHaveCSS('flex-direction', 'column');

  await page.getByRole('button', { name: 'Hide sidebar' }).click();
  await expect.poll(() => columnCount('.home-cards')).toBe(2);

  // The card itself is now narrow enough to stack the activity details and chart legend.
  await expect.poll(() => columnCount('.home-activity__row')).toBe(2);
  await expect.poll(() => columnCount('.home-chart')).toBe(1);
  await expect(chart.locator('.home-chart__legend')).toHaveCSS('flex-direction', 'row');
  await expect(chart.locator('.home-chart__x-title')).toBeHidden();
  await expect(chart.locator('.home-chart__y-title')).toHaveCSS('writing-mode', 'horizontal-tb');
  await expect(salesRow.locator('.home-activity__label')).toContainText(itemName);

  const amountFits = await salesRow.locator('.home-activity__amount').evaluate((amount) => {
    const row = amount.closest('.home-activity__row')!;
    const amountBox = amount.getBoundingClientRect();
    const rowBox = row.getBoundingClientRect();
    return amount.scrollWidth <= amount.clientWidth && amountBox.right <= rowBox.right;
  });
  expect(amountFits).toBe(true);

  const sellerName = page.locator('.home-seller__name').first();
  await expect(sellerName).toHaveText(itemName);
  expect(
    await sellerName.evaluate((element) =>
      getComputedStyle(element).getPropertyValue('-webkit-line-clamp'),
    ),
  ).toBe('2');
  expect(
    await sellerName.evaluate((element) =>
      getComputedStyle(element).getPropertyValue('-webkit-box-orient'),
    ),
  ).toBe('vertical');
});
