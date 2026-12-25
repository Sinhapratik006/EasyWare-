'use client';

import { useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';

// The page's script in app/layout.jsx sets the "dark" class before the first paint.
const listeners = new Set();
const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const isDark = () => document.documentElement.classList.contains('dark');

export default function ThemeButton() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';

  const toggle = () => {
    document.documentElement.classList.toggle('dark', !dark);
    try {
      localStorage.setItem('darkMode', String(!dark));
    } catch { /* storage is off: the choice lasts until the page is reloaded */ }
    listeners.forEach(listener => listener());
  };

  return <button onClick={toggle} className="btn btn-text" aria-label={label} title={label}>{dark ? <Sun size={17} /> : <Moon size={17} />}</button>;
}
