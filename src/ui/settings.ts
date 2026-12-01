/** View settings of this browser (TZ §7.11). Not data: kept in localStorage. */
import { createSignal } from 'solid-js';

export interface Settings {
  orbitDays: 7 | 30;
  showGoalEntry: boolean;
}

const KEY = 'mapta.settings';
const DEFAULTS: Settings = { orbitDays: 7, showGoalEntry: true };

function read(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

const [settings, setSettingsSignal] = createSignal<Settings>(read());

export { settings };

export function updateSettings(change: Partial<Settings>): void {
  const next = { ...settings(), ...change };
  setSettingsSignal(next);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode or blocked storage: the setting lasts for this visit.
  }
}
