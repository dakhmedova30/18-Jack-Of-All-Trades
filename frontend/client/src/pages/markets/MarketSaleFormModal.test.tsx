import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as channelApi from '../../api/channels';
import * as discountApi from '../../api/discounts';
import * as itemApi from '../../api/items';
import type { Discount, Item, Sale, SaleInput } from '../../types';
import { formatCents } from '../../utils/money';
import { MarketSaleFormModal } from './MarketSaleFormModal';

vi.mock('../../api/channels', () => ({ listChannels: vi.fn() }));
vi.mock('../../api/discounts', () => ({ listDiscounts: vi.fn() }));
vi.mock('../../api/items', () => ({ listItems: vi.fn(), listItemTags: vi.fn() }));

const item: Item = {
  id: 1,
  name: 'Print',
  quantity: 3,
  unitPriceCents: 500,
  currency: 'CAD',
  originalPrice: 5,
  originalCurrency: 'CAD',
  tags: [],
  note: '',
  isPublic: false,
  width: null,
  height: null,
  sizeUnit: null,
  amountSold: 0,
  isActive: true,
  photoUrl: null,
  createdAt: '2026-10-18T00:00:00.000Z',
  updatedAt: '2026-10-18T00:00:00.000Z',
};

const discount: Discount = {
  id: 2,
  name: 'Dollar discount',
  appliesTo: null,
  kind: 'SOLID',
  isCharge: false,
  valueType: 'AMOUNT',
  value: 1,
  buyCount: null,
  getCount: null,
  tiers: [],
  currency: 'CAD',
  createdAt: '2026-10-18T00:00:00.000Z',
  updatedAt: '2026-10-18T00:00:00.000Z',
};

/** A sale of 2 Prints whose 3.00 "Friends" discount was since deleted from the library. */
const saleWithDeletedDiscount: Sale = {
  id: 9,
  soldAt: '2026-10-18T12:00:00.000Z',
  channel: { id: 1, name: 'Misc' },
  description: 'Print x 2',
  tags: [],
  totalCents: 700,
  currency: 'CAD',
  originalAmount: 7,
  originalCurrency: 'CAD',
  items: [
    {
      id: 11,
      itemId: 1,
      itemName: 'Print',
      quantity: 2,
      unitPriceCents: 500,
      totalCents: 1000,
      kind: 'ITEM',
      isFree: false,
      isTrade: false,
      discountId: null,
    },
    {
      id: 12,
      itemId: null,
      itemName: 'Friends',
      quantity: 1,
      unitPriceCents: -300,
      totalCents: -300,
      kind: 'DISCOUNT',
      isFree: false,
      isTrade: false,
      discountId: null,
    },
  ],
  marketId: null,
  commissionId: null,
  miscId: 7,
  createdAt: '2026-10-18T12:00:00.000Z',
  updatedAt: '2026-10-18T12:00:00.000Z',
};

const miscTarget = {
  marketId: null,
  commissionId: null,
  miscId: 7,
  channelName: 'Misc',
  title: 'Edit sale',
  currency: 'CAD' as const,
  defaultDate: '2026-10-18',
};

describe('MarketSaleFormModal', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(channelApi.listChannels).mockResolvedValue([{ id: 1, name: 'Misc' }]);
    vi.mocked(discountApi.listDiscounts).mockResolvedValue([discount]);
    vi.mocked(itemApi.listItems).mockResolvedValue({
      data: [item],
      page: 1,
      pageSize: 100,
      total: 1,
      totalPages: 1,
    });
    vi.mocked(itemApi.listItemTags).mockResolvedValue([]);
  });

  it('flags a discount whose tag no item has any more', async () => {
    vi.mocked(discountApi.listDiscounts).mockResolvedValue([
      discount,
      { ...discount, id: 3, name: 'Home sale', appliesTo: 'home' },
      { ...discount, id: 4, name: 'Gift sale', appliesTo: 'gift' },
    ]);
    vi.mocked(itemApi.listItemTags).mockResolvedValue([{ name: 'gift', itemCount: 2 }]);
    render(
      <MarketSaleFormModal
        target={{
          marketId: null,
          commissionId: null,
          miscId: 7,
          channelName: 'Misc',
          title: 'Add sale',
          currency: 'CAD',
          defaultDate: '2026-10-18',
        }}
        onCancel={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );

    expect(
      await screen.findByText("(won't apply: no item has the tag “home”)", { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Gift sale')).toBeInTheDocument();
    expect(screen.getByLabelText('Dollar discount')).toBeInTheDocument();
    expect(screen.getAllByText(/won't apply/)).toHaveLength(1);
  });

  it('updates the total for discounts, free items, tips, and one-time items', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <MarketSaleFormModal
        target={{
          marketId: null,
          commissionId: null,
          miscId: 7,
          channelName: 'Misc',
          title: 'Add sale',
          currency: 'CAD',
          defaultDate: '2026-10-18',
        }}
        onCancel={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    await user.selectOptions(await screen.findByRole('combobox', { name: /^Item 1\b/ }), '1');
    await user.click(screen.getByLabelText('Dollar discount'));
    await user.type(screen.getByLabelText('Tip (CAD)'), '1');
    await waitFor(() => expect(screen.getByText(formatCents(500, 'CAD'))).toBeInTheDocument());

    await user.click(screen.getByRole('checkbox', { name: 'Item 1 Free?' }));
    await waitFor(() => expect(screen.getByText(formatCents(100, 'CAD'))).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: /Add item/ }));
    await user.selectOptions(await screen.findByRole('combobox', { name: /^Item 2\b/ }), 'custom');
    await user.type(screen.getByLabelText('Item 2 name'), 'Bookmark');
    await user.type(screen.getByLabelText('Item 2 change price'), '2.50');
    await waitFor(() => expect(screen.getByText(formatCents(250, 'CAD'))).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        miscId: 7,
        tipCents: 100,
        items: [
          expect.objectContaining({ itemId: 1, isFree: true }),
          expect.objectContaining({
            itemId: null,
            itemName: 'Bookmark',
            quantity: 1,
            unitPriceCents: 250,
          }),
        ],
      }),
    );
  });

  function renderEdit(
    onSubmit: (input: SaleInput) => Promise<void>,
    sale = saleWithDeletedDiscount,
  ) {
    render(
      <MarketSaleFormModal
        target={miscTarget}
        sale={sale}
        onCancel={vi.fn()}
        onSubmit={onSubmit}
      />,
    );
    return screen.findByLabelText(/^Friends \(.*, deleted from your library\)$/);
  }

  it('keeps a discount deleted from the library at its saved amount', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    expect(await renderEdit(onSubmit)).toBeChecked();
    await waitFor(() => expect(screen.getByText(formatCents(700, 'CAD'))).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ discountIds: [], keptAdjustmentIds: [12] }),
      ),
    );
  });

  it('drops a deleted discount once it is unticked', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    await user.click(await renderEdit(onSubmit));
    await waitFor(() => expect(screen.getByText(formatCents(1000, 'CAD'))).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ keptAdjustmentIds: [] })),
    );
  });

  it('shows the full amount of a capped discount and caps the estimate like the server', async () => {
    const [itemLine, discountLine] = saleWithDeletedDiscount.items;
    const capped: Sale = {
      ...saleWithDeletedDiscount,
      totalCents: 0,
      items: [itemLine, { ...discountLine, unitPriceCents: -3000, totalCents: -1000 }],
    };
    const checkbox = await renderEdit(vi.fn(), capped);

    expect(checkbox).toHaveAccessibleName(
      `Friends (${formatCents(-3000, 'CAD')}, deleted from your library)`,
    );
    await waitFor(() => expect(screen.getByText(formatCents(0, 'CAD'))).toBeInTheDocument());
    expect(screen.queryByText(formatCents(-2000, 'CAD'))).not.toBeInTheDocument();
  });
});
