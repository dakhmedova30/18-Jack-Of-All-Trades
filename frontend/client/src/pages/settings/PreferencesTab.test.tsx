import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../api/auth';
import * as channelApi from '../../api/channels';
import * as discountApi from '../../api/discounts';
import * as expenseTagApi from '../../api/expenseTags';
import * as itemApi from '../../api/items';
import { testBusiness } from '../../test/fixtures';
import { PageProviders } from '../../test/providers';
import type { Discount } from '../../types';
import { PreferencesTab } from './PreferencesTab';

vi.mock('../../api/auth', () => ({ getCurrentBusiness: vi.fn(), updateBusiness: vi.fn() }));
vi.mock('../../api/channels', () => ({
  createChannel: vi.fn(),
  deleteChannel: vi.fn(),
  designateOnlineChannel: vi.fn(),
  listChannels: vi.fn(),
  renameChannel: vi.fn(),
}));
vi.mock('../../api/discounts', () => ({ listDiscounts: vi.fn() }));
vi.mock('../../api/expenseTags', () => ({
  createExpenseTag: vi.fn(),
  deleteExpenseTag: vi.fn(),
  listExpenseTags: vi.fn(),
  renameExpenseTag: vi.fn(),
}));
vi.mock('../../api/items', () => ({
  deleteItemTag: vi.fn(),
  listItemTags: vi.fn(),
  renameItemTag: vi.fn(),
}));

function discount(id: number, appliesTo: string | null): Discount {
  return {
    id,
    name: `Discount ${id}`,
    appliesTo,
    kind: 'SOLID',
    isCharge: false,
    valueType: 'PERCENT',
    value: 10,
    buyCount: null,
    getCount: null,
    tiers: [],
    currency: 'CAD',
    createdAt: '2026-10-18T00:00:00.000Z',
    updatedAt: '2026-10-18T00:00:00.000Z',
  };
}

/** Opens the delete confirmation for one inventory tag and returns its text. */
async function confirmDelete(tag: string) {
  const user = userEvent.setup();
  const row = (await screen.findByText(tag)).closest('li')!;
  await user.click(within(row).getByRole('button', { name: 'Delete' }));
  return row.textContent;
}

describe('PreferencesTab inventory tags', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(authApi.getCurrentBusiness).mockResolvedValue(testBusiness);
    vi.mocked(channelApi.listChannels).mockResolvedValue([]);
    vi.mocked(expenseTagApi.listExpenseTags).mockResolvedValue([]);
    vi.mocked(itemApi.listItemTags).mockResolvedValue([
      { name: 'home', itemCount: 2 },
      { name: 'gift', itemCount: 1 },
    ]);
    vi.mocked(discountApi.listDiscounts).mockResolvedValue([
      discount(1, 'home'),
      discount(2, 'home'),
      discount(3, null),
    ]);
  });

  it('warns that deleting a tag stops its discounts applying', async () => {
    render(<PreferencesTab />, { wrapper: PageProviders });

    expect(await confirmDelete('home')).toContain(
      "Removes it from 2 items. The items stay. 2 discounts or charges use it and won't apply " +
        'until an item has the tag again.',
    );
  });

  it("doesn't mention discounts when none use the tag", async () => {
    render(<PreferencesTab />, { wrapper: PageProviders });

    const text = await confirmDelete('gift');
    expect(text).toContain('Removes it from 1 item. The items stay.');
    expect(text).not.toContain('discount');
  });
});
