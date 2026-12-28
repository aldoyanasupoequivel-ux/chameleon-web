import { useEffect, useState } from 'react';
import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { ChameleonMascot } from '../assets/ChameleonMascot.tsx';
import {
  getStoredThemePreference,
  resolveTheme,
  saveThemePreference,
  type ResolvedTheme,
  type ThemePreference,
} from '../core/theme.service.ts';
import { HistoryView } from '../modules/history/history.view.tsx';
import { InspectorView } from '../modules/inspector/inspector.view.tsx';
import { LandingView } from '../modules/landing/landing.view.tsx';
import { SettingsView } from '../modules/settings/settings.view.tsx';
import type { AdaptiveSkin } from '../modules/ui-composer/ui-schema.service.ts';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/history', label: 'History' },
  { to: '/inspector', label: 'WWAW Inspector' },
];

export function AppRouterView() {
  const [themePref, setThemePref] = useState<ThemePreference>(() => getStoredThemePreference());
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() => resolveTheme(themePref));
  const [skin, setSkin] = useState<AdaptiveSkin>('neutral');

  useEffect(() => {
    saveThemePreference(themePref);
    setResolvedTheme(resolveTheme(themePref));

    if (themePref !== 'system' || typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setResolvedTheme(media.matches ? 'dark' : 'light');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [themePref]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-skin', skin);
  }, [skin]);

  const toggleTheme = () => {
    setThemePref(resolvedTheme === 'light' ? 'dark' : 'light');
  };

  return (
    <BrowserRouter>
      <div className="flex min-h-screen flex-col">
        <header
          className="sticky top-0 z-30 backdrop-blur-md"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-app) 90%, transparent)',
          }}
        >
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
            <div className="flex items-center gap-7">
              <NavLink
                to="/"
                className="flex min-h-[44px] items-center gap-2.5 font-display text-base font-bold"
                style={{ color: 'var(--text-main)' }}
              >
                <ChameleonMascot state={skin === 'emergency' ? 'emergency' : 'idle'} size={30} />
                <span>Chameleon</span>
              </NavLink>

              <nav aria-label="Primary navigation" className="hidden items-center gap-1 sm:flex">
                {NAV_LINKS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      `flex min-h-[40px] items-center rounded-full px-3.5 text-sm font-medium transition-opacity ${
                        isActive ? 'opacity-100' : 'opacity-65 hover:opacity-100'
                      }`
                    }
                    style={{ color: 'var(--text-main)' }}
                  >
                    {item.label}
                  </NavLink>
                ))}
              </nav>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={resolvedTheme === 'light' ? 'Enable dark theme' : 'Enable light theme'}
                className="flex h-11 w-11 items-center justify-center rounded-full transition-opacity hover:opacity-80"
                style={{
                  backgroundColor: 'var(--surface-elevated)',
                  color: 'var(--text-main)',
                }}
              >
                {resolvedTheme === 'light' ? (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              <NavLink
                to="/settings"
                className="flex min-h-[44px] items-center rounded-full px-5 text-sm font-semibold transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-on-primary)',
                }}
              >
                Connect API
              </NavLink>
            </div>
          </div>
        </header>

        <main className="flex-1">
          <Routes>
            <Route path="/" element={<LandingView onSkinChange={setSkin} />} />
            <Route path="/history" element={<HistoryView />} />
            <Route
              path="/settings"
              element={
                <SettingsView
                  themePreference={themePref}
                  onThemePreferenceChange={setThemePref}
                />
              }
            />
            <Route path="/inspector" element={<InspectorView />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
