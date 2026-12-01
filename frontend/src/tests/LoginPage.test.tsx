import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import LoginPage from '../pages/auth/LoginPage';

vi.mock('../components/auth/GoogleSignInButton', () => ({
  default: () => null,
}));

vi.mock('../api/auth', () => ({
  login: vi.fn(),
  getAuthSession: vi.fn(),
}));

describe('LoginPage', () => {
  it('shows required validation errors', async () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();
  });

  it('shows invalid email validation', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText(/Email address/i), 'not-an-email');
    await user.type(document.querySelector('#password') as HTMLInputElement, 'Password123!');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
  });
});
