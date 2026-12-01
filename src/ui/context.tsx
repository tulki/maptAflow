/** The app instance for every screen. */
import { createContext, useContext, type JSX } from 'solid-js';
import type { App } from '../app';
import { localDateAt } from '../core/time';

const AppContext = createContext<App>();

export function AppProvider(props: { app: App; children: JSX.Element }) {
  // The app object is created once and never replaced.
  // eslint-disable-next-line solid/reactivity
  return <AppContext.Provider value={props.app}>{props.children}</AppContext.Provider>;
}

export function useApp(): App {
  const app = useContext(AppContext);
  if (!app) throw new Error('useApp outside AppProvider');
  return app;
}

/** Today's local date on this device. */
export function today(): string {
  const now = Date.now();
  return localDateAt(now, -new Date(now).getTimezoneOffset());
}
