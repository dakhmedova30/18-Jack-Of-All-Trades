import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as discountsApi from '../../api/discounts';
import type { Discount } from '../../types';
import { DiscountsPage } from './DiscountsPage';

vi.mock('../../api/discounts', () => ({
  bulkDeleteDiscounts: vi.fn(),
  createDiscount: vi.fn(),
  deleteDiscount: vi.fn(),
  listDiscounts: vi.fn(),
  updateDiscount: vi.fn(),
}));

const discounts: Discount[] = [
  {
    id: 1,
    name: 'Spring special',
    appliesTo: 'seasonal',
    kind: 'PRESET',
    isCharge: false,
    valueType: 'PERCENT',
    value: 10,
    buyCount: 2,
    getCount: 1,
    tiers: [],
    currency: 'CAD',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 2,
    name: 'Handling fee',
    appliesTo: null,
    kind: 'SOLID',
    isCharge: true,
    valueType: 'AMOUNT',
    value: 2.5,
    buyCount: null,
    getCount: null,
    tiers: [],
    currency: 'CAD',
    createdAt: '',
    updatedAt: '',
  },
];

describe('DiscountsPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(discountsApi.listDiscounts).mockResolvedValue(discounts);
  });

  it('filters discounts and charges from the toolbar search', async () => {
    const user = userEvent.setup();
    render(<DiscountsPage />);

    const search = screen.getByRole('searchbox', {
      name: 'Search discounts by name, type, tag or details',
    });
    expect(await screen.findByRole('row', { name: 'Edit Spring special' })).toBeInTheDocument();

    await user.type(search, 'charge');
    expect(screen.getByRole('row', { name: 'Edit Handling fee' })).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: 'Edit Spring special' })).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'no matching discount');
    expect(screen.getByText('No discounts match your search.')).toBeInTheDocument();

    await user.clear(search);
    expect(screen.getByRole('row', { name: 'Edit Spring special' })).toBeInTheDocument();
  });
});
