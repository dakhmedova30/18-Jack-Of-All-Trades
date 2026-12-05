import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../api/auth';
import * as channelsApi from '../../api/channels';
import * as salesApi from '../../api/sales';
import { PageProviders } from '../../test/providers';
import type { Sale } from '../../types';
import { SalesPage } from './SalesPage';

vi.mock('../../api/auth', () => ({
  getCurrentBusiness: vi.fn(),
}));

vi.mock('../../api/channels', () => ({
  listChannels: vi.fn(),
}));

vi.mock('../../api/sales', () => ({
  bulkDeleteSales: vi.fn(),
  createSale: vi.fn(),
  deleteSale: vi.fn(),
  listSales: vi.fn(),
  updateSale: vi.fn(),
}));

function RoutedPageProviders({ children }: { children: React.ReactNode }) {
  return (
    <MemoryRouter>
      <PageProviders>{children}</PageProviders>
    </MemoryRouter>
  );
}

function makeSale(id: number, totalCents: number): Sale {
  return {
    id,
    soldAt: '2026-11-11T00:00:00.000Z',
    channel: null,
    description: `Sale ${id}`,
    tags: [],
    totalCents,
    currency: 'CAD',
    originalAmount: totalCents / 100,
    originalCurrency: 'CAD',
    items: [],
    marketId: null,
    commissionId: null,
    miscId: null,
    createdAt: '2026-11-11T00:00:00.000Z',
    updatedAt: '2026-11-11T00:00:00.000Z',
  };
}

describe('SalesPage totals', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(authApi.getCurrentBusiness).mockResolvedValue(undefined);
    vi.mocked(channelsApi.listChannels).mockResolvedValue([]);
    vi.mocked(salesApi.listSales).mockResolvedValue({
      data: [makeSale(1, 500), makeSale(2, 900)],
      page: 1,
      pageSize: 15,
      total: 2,
      totalPages: 1,
    });
  });

  it('shows the current page sales count and total', async () => {
    render(<SalesPage />, { wrapper: RoutedPageProviders });

    expect(await screen.findByRole('row', { name: 'Edit sale 1' })).toBeInTheDocument();
    expect(screen.getByText('Totals (this page) · 2 sales')).toBeInTheDocument();
    expect(screen.getByText('14.00 CAD')).toBeInTheDocument();
  });
});
