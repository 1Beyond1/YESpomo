import { create } from 'zustand';
import type { UserProfile, UserSettings } from '@yespomo/shared';

const STORAGE_KEY = 'yespomo-auth';

interface StoredAuth {
  token: string | null;
  user: UserProfile | null;
}

function loadStoredAuth(): StoredAuth {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { token: null, user: null };
    const parsed = JSON.parse(raw) as StoredAuth;
    if (typeof parsed.token === 'string' && parsed.token) {
      return { token: parsed.token, user: parsed.user ?? null };
    }
  } catch {
    // ignore
  }
  return { token: null, user: null };
}

function persistAuth(token: string | null, user: UserProfile | null) {
  try {
    if (!token) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token, user }));
    }
  } catch {
    // ignore
  }
}

interface AuthState {
  token: string | null;
  user: UserProfile | null;
  setAuth: (token: string, user: UserProfile) => void;
  setUser: (user: UserProfile) => void;
  patchUser: (partial: Partial<UserProfile>) => void;
  patchSettings: (partial: Partial<UserSettings>) => void;
  logout: () => void;
}

const initial = loadStoredAuth();

export const useAuthStore = create<AuthState>((set) => ({
  token: initial.token,
  user: initial.user,
  setAuth: (token, user) => {
    persistAuth(token, user);
    set({ token, user });
  },
  setUser: (user) =>
    set((state) => {
      persistAuth(state.token, user);
      return { user };
    }),
  patchUser: (partial) =>
    set((state) => {
      if (!state.user) return state;
      const next = { ...state.user, ...partial };
      persistAuth(state.token, next);
      return { user: next };
    }),
  patchSettings: (partial) =>
    set((state) => {
      if (!state.user) return state;
      const next: UserProfile = {
        ...state.user,
        settings: { ...state.user.settings, ...partial },
      };
      persistAuth(state.token, next);
      return { user: next };
    }),
  logout: () => {
    persistAuth(null, null);
    set({ token: null, user: null });
  },
}));
