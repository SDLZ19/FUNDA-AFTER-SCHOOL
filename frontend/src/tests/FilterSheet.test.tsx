import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import FilterSheet from '../components/ui/FilterSheet';

describe('FilterSheet', () => {
  it('shows active filter count and applies or resets the filters', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    const onReset = vi.fn();
    render(
      <FilterSheet activeCount={2} onApply={onApply} onReset={onReset}>
        <label>
          Status
          <select aria-label="Status"><option>All</option></select>
        </label>
      </FilterSheet>,
    );

    await user.click(screen.getByRole('button', { name: 'Filters 2' }));
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onReset).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onApply).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
