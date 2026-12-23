'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { THEME_KEY } from '@/components/providers/theme-script';
import { cn } from '@/lib/utils';

export type ThemeChoice = 'system' | 'light' | 'dark';

export function applyTheme(choice: ThemeChoice) {
  const el = document.documentElement;
  try {
    if (choice === 'system') {
      el.removeAttribute('data-theme');
      localStorage.removeItem(THEME_KEY);
    } else {
      el.setAttribute('data-theme', choice);
      localStorage.setItem(THEME_KEY, choice);
    }
  } catch {
    /* ignore */
  }
}

export function useTheme(): [ThemeChoice, (c: ThemeChoice) => void] {
  const [choice, setChoice] = useState<ThemeChoice>('system');
  useEffect(() => {
    const attr = document.documentElement.getAttribute('data-theme');
    setChoice(attr === 'light' || attr === 'dark' ? attr : 'system');
  }, []);
  return [
    choice,
    (c) => {
      applyTheme(c);
      setChoice(c);
    },
  ];
}

const opts: { value: ThemeChoice; label: string; Icon: typeof Sun }[] = [
  { value: 'system', label: 'System', Icon: Monitor },
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
];

/** System / Light / Dark segmented radio group. */
export function ThemeToggle({ className }: { className?: string }) {
  const [choice, set] = useTheme();
  const name = useId();
  return (
    <fieldset className={cn('inline-flex rounded-pill border border-line bg-surface p-0.5', className)}>
      <legend className="sr-only">Theme</legend>
      {opts.map(({ value, label, Icon }) => (
        <label
          key={value}
          className={cn(
            'relative inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-pill px-3 text-xs font-medium text-fg-muted has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
            choice === value && 'bg-primary-subtle text-primary-subtle-fg',
          )}
        >
          <input type="radio" name={name} value={value} checked={choice === value} onChange={() => set(value)} className="sr-only" />
          <Icon className="size-4" aria-hidden="true" />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
