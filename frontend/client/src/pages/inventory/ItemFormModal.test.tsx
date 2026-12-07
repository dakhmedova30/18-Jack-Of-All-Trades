import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../api/auth';
import * as itemApi from '../../api/items';
import { testItem } from '../../test/fixtures';
import { PageProviders } from '../../test/providers';
import type { ItemInput } from '../../types';
import { resizeToFit } from '../../utils/resizeImage';
import { ItemFormModal, type PhotoChange } from './ItemFormModal';

// Required fields' labels end in a "*" that screen readers skip, and the price label also has
// a range hint, so fields are found by their accessible name rather than the label's full text.
const nameField = () => screen.getByRole('textbox', { name: 'Name' });
const qtyField = () => screen.getByRole('textbox', { name: 'Qty' });
const priceField = () => screen.getByRole('textbox', { name: /^Unit price \(CAD\)/ });

// The form shows prices in the account's currency, read through the login provider.
vi.mock('../../api/auth', () => ({
  getCurrentBusiness: vi.fn(),
}));

vi.mock('../../api/items', () => ({
  listItemTags: vi.fn(),
}));

// jsdom can't decode or draw images, so the resize is faked.
vi.mock('../../utils/resizeImage', () => ({
  resizeToFit: vi.fn(),
}));

describe('ItemFormModal', () => {
  beforeEach(() => {
    vi.mocked(authApi.getCurrentBusiness).mockResolvedValue(undefined);
    vi.mocked(itemApi.listItemTags).mockResolvedValue([{ name: 'Drinks', itemCount: 1 }]);
    // jsdom has no object URLs.
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.mocked(resizeToFit).mockReset();
  });

  it('shows validation errors and does not submit invalid input', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(_input: ItemInput) => Promise<void>>();
    render(<ItemFormModal onCancel={vi.fn()} onSubmit={onSubmit} />, { wrapper: PageProviders });

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByText('Name is required')).toBeInTheDocument();
    expect(screen.getByText('Enter a whole number, 0 or more')).toBeInTheDocument();
    expect(screen.getByText('Enter a price like 5 or 5.99')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejects a negative price with the allowed range', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(_input: ItemInput) => Promise<void>>();
    render(<ItemFormModal onCancel={vi.fn()} onSubmit={onSubmit} />, { wrapper: PageProviders });

    await user.type(nameField(), 'Tea');
    await user.type(qtyField(), '1');
    await user.type(priceField(), '-2');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByText(/^Price must be between 0\.00 and/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejects a tag with a character outside the allowed set', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(_input: ItemInput) => Promise<void>>();
    render(<ItemFormModal onCancel={vi.fn()} onSubmit={onSubmit} />, { wrapper: PageProviders });

    await user.type(nameField(), 'Tea');
    await user.type(qtyField(), '1');
    await user.type(priceField(), '2');
    await screen.findByRole('option', { name: 'Drinks' });
    await user.click(screen.getByRole('button', { name: /New tag/ }));
    await user.type(screen.getByLabelText('Tags'), 'hot;cold');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByText(/^Tags can only use letters, numbers, spaces/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits trimmed item details, cents, and distinct tags', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(_input: ItemInput) => Promise<void>>().mockResolvedValue();
    render(<ItemFormModal onCancel={vi.fn()} onSubmit={onSubmit} />, { wrapper: PageProviders });

    await user.type(nameField(), '  Tea  ');
    await user.type(qtyField(), '12');
    await user.type(priceField(), '4.5');
    await screen.findByRole('option', { name: 'Drinks' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Tags' }), 'Drinks');
    await user.click(screen.getByRole('button', { name: /New tag/ }));
    await user.type(screen.getByLabelText('Tags'), 'Tea');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.type(screen.getByLabelText('Note'), '  Loose leaf  ');
    await user.click(screen.getByRole('checkbox', { name: /Show on my public profile/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSubmit).toHaveBeenCalledWith(
      {
        name: 'Tea',
        quantity: 12,
        unitPriceCents: 450,
        currency: 'CAD',
        width: null,
        height: null,
        sizeUnit: null,
        amountSold: 0,
        tags: ['Drinks', 'Tea'],
        note: 'Loose leaf',
        isPublic: true,
        isActive: true,
      },
      { kind: 'keep' },
    );
  });

  it('previews a picked photo and submits it shrunk to a JPEG', async () => {
    const user = userEvent.setup();
    const resized = new Blob(['jpeg'], { type: 'image/jpeg' });
    vi.mocked(resizeToFit).mockResolvedValue(resized);
    const onSubmit = vi
      .fn<(_input: ItemInput, _photo: PhotoChange) => Promise<void>>()
      .mockResolvedValue();
    render(<ItemFormModal onCancel={vi.fn()} onSubmit={onSubmit} />, { wrapper: PageProviders });

    expect(screen.getByText('No photo')).toBeInTheDocument();
    await user.type(nameField(), 'Tea');
    await user.type(qtyField(), '1');
    await user.type(priceField(), '2');
    const picked = new File(['big photo'], 'tea.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText('Choose a photo'), picked);

    expect(await screen.findByRole('img', { name: 'Photo of Tea' })).toHaveAttribute(
      'src',
      'blob:preview',
    );
    expect(resizeToFit).toHaveBeenCalledWith(picked, 1000, 1000, 'image/jpeg');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Tea' }), {
      kind: 'set',
      image: resized,
      previewUrl: 'blob:preview',
    });
  });

  it("shows an item's saved photo and can remove it", async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn<(_input: ItemInput, _photo: PhotoChange) => Promise<void>>()
      .mockResolvedValue();
    const item = { ...testItem, name: 'Mug', photoUrl: '/api/items/1/photo?v=1' };
    render(<ItemFormModal item={item} onCancel={vi.fn()} onSubmit={onSubmit} />, {
      wrapper: PageProviders,
    });

    expect(screen.getByRole('img', { name: 'Photo of Mug' })).toHaveAttribute(
      'src',
      '/api/items/1/photo?v=1',
    );
    await user.click(screen.getByRole('button', { name: 'Remove photo' }));
    expect(screen.queryByRole('img', { name: 'Photo of Mug' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload photo' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Mug' }), {
      kind: 'remove',
    });
  });
});
