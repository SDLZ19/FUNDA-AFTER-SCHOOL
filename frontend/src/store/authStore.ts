import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AuthUser, AuthSession, Onboarding, Permission } from '../types';

interface AuthState {
  user: AuthUser | null;
  token: string | null;
  permissions: Permission[];
  onboarding: Onboarding | null;
  isReady: boolean;
  can: (permission: Permission) => boolean;
  setAuth: (user: AuthUser, token: string) => void;
  setSession: (session: AuthSession) => void;
  updateAuthUser: (user: AuthUser) => void;
  setReady: () => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      permissions: [],
      onboarding: null,
      isReady: false,
      can: (permission) => get().permissions.includes(permission),
      setAuth: (user, token) => {
        localStorage.setItem('funda_token', token);
        set({ user, token, permissions: [], onboarding: null, isReady: true });
      },
      setSession: (session) => set((state) => ({
        user: {
          id: session.id,
          fullName: session.name,
          email: session.email,
          role: session.role,
          accountType: session.accountType,
        },
        permissions: session.permissions,
        onboarding: session.onboarding,
        isReady: true,
      })),
      updateAuthUser: (user) => set({ user }),
      setReady: () => set({ isReady: true }),
      clearAuth: () => {
        localStorage.removeItem('funda_token');
        set({ user: null, token: null, permissions: [], onboarding: null, isReady: true });
      },
    }),
    {
      name: 'funda_auth',
      version: 3,
      migrate: (persistedState) => {
        const state = persistedState as Partial<AuthState>;
        return {
          user: state.user ?? null,
          token: state.token ?? null,
          permissions: [],
          onboarding: null,
          isReady: false,
        };
      },
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        permissions: state.permissions,
        onboarding: state.onboarding,
      }),
    },
  ),
);
