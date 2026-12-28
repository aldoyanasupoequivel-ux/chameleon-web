import { useEffect, useState } from 'react';
import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { ChameleonMascot } from '../assets/ChameleonMascot.tsx';
import { HistoryView } from '../modules/history/history.view.tsx';
import { InspectorView } from '../modules/inspector/inspector.view.tsx';
import { LandingView } from '../modules/landing/landing.view.tsx';
import { SettingsView } from '../modules/settings/settings.view.tsx';
import type { AdaptiveSkin } from '../modules/ui-composer/ui-schema.service.ts';

const NAV_ITEMS = [
  { to: '/', label: 'Home' },
  { to: '/history', label: 'History' },
  { to: '/settings', label: 'Settings' },
  { to: '/inspector', label: 'Inspector' },
];

export function AppRouterView() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [skin, setSkin] = useState<AdaptiveSkin>('neutral');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-skin', skin);
  }, [skin]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  return (
    <BrowserRouter>
      <div className="flex min-h-screen flex-col">
        <header
          className="sticky top-0 z-30 border-b backdrop-blur"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-app) 88%, transparent)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
            <NavLink to="/" className="flex min-h-[44px] items-center gap-2 font-display text-sm font-bold">
              <ChameleonMascot state={skin === 'emergency' ? 'emergency' : 'idle'} size={28} />
              <span className="hidden sm:inline">Chameleon Web</span>
            </NavLink>

            <nav aria-label="Primary navigation" className="flex items-center gap-1">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex min-h-[44px] items-center rounded-xl px-2.5 text-xs font-medium transition-colors sm:px-3 sm:text-sm ${
                      isActive ? 'font-semibold' : 'opacity-80 hover:opacity-100'
                    }`
                  }
                  style={({ isActive }) => ({
                    backgroundColor: isActive ? 'var(--brand-soft)' : 'transparent',
                    color: isActive ? 'var(--brand-primary)' : 'var(--text-main)',
                  })}
                >
                  {item.label}
                </NavLink>
              ))}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'light' ? 'Enable dark theme' : 'Enable light theme'}
                className="ml-1 flex h-11 w-11 items-center justify-center rounded-xl border"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-main)' }}
              >
                {theme === 'light' ? (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </nav>
          </div>
        </header>

        <main className="flex-1">
          <Routes>
            <Route path="/" element={<LandingView onSkinChange={setSkin} />} />
            <Route path="/history" element={<HistoryView />} />
            <Route path="/settings" element={<SettingsView theme={theme} onToggleTheme={toggleTheme} />} />
            <Route path="/inspector" element={<InspectorView />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
