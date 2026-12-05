import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Toolbar } from './Toolbar';

describe('Toolbar', () => {
  it('only shows bulk delete actions when rows are selected', () => {
    const toolbar = { onAdd: () => {}, onDelete: () => {}, selectedCount: 0 };
    const { rerender } = render(<Toolbar {...toolbar} />);

    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();

    rerender(<Toolbar onAdd={toolbar.onAdd} onDelete={toolbar.onDelete} selectedCount={2} />);

    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('supports custom actions and add labels without requiring filters or transfers', () => {
    render(
      <Toolbar
        onAdd={() => {}}
        addLabel="Add Sale"
        addDisabled
        actionItems={<button type="button">Change currency</button>}
        selectedCount={0}
      />,
    );

    expect(screen.getByRole('button', { name: 'Add Sale' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Change currency' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Filters' })).not.toBeInTheDocument();
    expect(screen.queryByText('Import / Export')).not.toBeInTheDocument();
  });

  it('toggles the filter panel and reports its expanded state', () => {
    render(
      <Toolbar
        search={<input aria-label="Search" />}
        onAdd={() => {}}
        transfer={<span>CSV actions</span>}
        selectedCount={0}
        filters={<div>Channel filters</div>}
        activeFilterCount={2}
      />,
    );

    const filters = screen.getByRole('button', { name: 'Filters, 2 active' });
    const panelId = filters.getAttribute('aria-controls');
    const panel = document.getElementById(panelId ?? '');

    expect(filters).toHaveAttribute('aria-expanded', 'false');
    expect(panel).toHaveAttribute('aria-hidden', 'true');
    expect(panel).toHaveAttribute('inert');

    fireEvent.click(filters);

    expect(filters).toHaveAttribute('aria-expanded', 'true');
    expect(panel).toHaveAttribute('aria-hidden', 'false');
    expect(panel).not.toHaveAttribute('inert');

    fireEvent.click(filters);
    expect(filters).toHaveAttribute('aria-expanded', 'false');
  });

  it('anchors CSV actions to the shared trigger and closes after an action or Escape', async () => {
    const user = userEvent.setup();
    render(<Toolbar transfer={<button type="button">Export CSV</button>} selectedCount={0} />);

    const trigger = screen.getByRole('button', { name: 'Import or export CSV' });
    await user.click(trigger);
    expect(screen.getByRole('group', { name: 'Import or export CSV' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(screen.queryByRole('group', { name: 'Import or export CSV' })).not.toBeInTheDocument();

    await user.click(trigger);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: 'Import or export CSV' })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
