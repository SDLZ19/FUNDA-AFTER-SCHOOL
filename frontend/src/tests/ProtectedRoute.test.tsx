import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import ProtectedRoute from '../components/layout/ProtectedRoute';
import { useAuthStore } from '../store/authStore';

describe('ProtectedRoute', () => {
  beforeEach(() => {
    useAuthStore.getState().clearAuth();
  });

  it('redirects unauthenticated users to login', () => {
    render(
      <MemoryRouter initialEntries={['/my-learners']}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/my-learners" element={<div>Protected content</div>} />
          </Route>
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Login page')).toBeInTheDocument();
  });

  it('renders protected content for authenticated users', () => {
    useAuthStore.setState({
      user: {
        id: 'learner-1',
        fullName: 'Test Learner',
        email: 'learner@example.com',
        role: 'LEARNER',
        accountType: 'LEARNER',
      },
    });

    render(
      <MemoryRouter initialEntries={['/my-learners']}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/my-learners" element={<div>Protected content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Protected content')).toBeInTheDocument();
  });
});
