import { create } from 'zustand';
import { persist } from 'zustand/middleware';
type Preferences = {
  projectId: string;
  projectName: string;
  currency: string;
  timezone: string;
  theme: 'light' | 'dark' | 'system';
  language: 'en' | 'ur' | 'ar';
  collapsed: boolean;
  setLanguage: (language: Preferences['language']) => void;
  setProject: (id: string, name: string, currency?: string, timezone?: string) => void;
  setTheme: (theme: Preferences['theme']) => void;
  toggleSidebar: () => void;
};
const persistedKeys = ['projectId', 'projectName', 'currency', 'timezone', 'theme', 'language', 'collapsed'] as const;
function persistedPreferences(value: unknown): Partial<Preferences> {
  const state = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return Object.fromEntries(persistedKeys.filter((key) => state[key] !== undefined).map((key) => [key, state[key]])) as Partial<Preferences>;
}
export const usePreferences = create<Preferences>()(
  persist(
    (set) => ({
      projectId: '',
      projectName: '',
      currency: 'PKR',
      timezone: 'Asia/Karachi',
      theme: 'light',
      language: 'en',
      collapsed: false,
      setLanguage: (language) => set({ language }),
      setProject: (projectId, projectName, currency = 'PKR', timezone = 'Asia/Karachi') =>
        set({ projectId, projectName, currency, timezone }),
      setTheme: (theme) => set({ theme }),
      toggleSidebar: () => set((state) => ({ collapsed: !state.collapsed })),
    }),
    {
      name: 'estate-preferences-v1',
      version: 1,
      migrate: (state) => persistedPreferences(state),
      merge: (state, current) => ({ ...current, ...persistedPreferences(state) }),
      partialize: (state) => persistedPreferences(state),
    },
  ),
);
