import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import CopyButton from '../components/ui/CopyButton';

describe('CopyButton', () => {
  it('copies a value and reports visible feedback', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const user = userEvent.setup();
    render(<CopyButton value="FUNDA-123" label="payment reference" />);

    await user.click(screen.getByRole('button', { name: 'Copy payment reference' }));

    expect(screen.getByText('Copied')).toBeInTheDocument();
  });
});
