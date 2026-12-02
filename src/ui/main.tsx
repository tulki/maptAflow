import '@fontsource-variable/literata/opsz.css';
import '@fontsource-variable/literata/opsz-italic.css';
import '@fontsource-variable/golos-text';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './tokens.css';
import './styles.css';
import { createRoot } from 'solid-js';
import { render } from 'solid-js/web';
import { registerSW } from 'virtual:pwa-register';
import { createApp } from '../app';
import { IndexedDbStorage } from '../storage/indexeddb';
import { App } from './App';
import { AppProvider } from './context';

const app = createRoot(() => createApp({ storage: new IndexedDbStorage() }));

// Browser checks only (dev server): the app, to fill it with sample data.
if (import.meta.env.DEV) (globalThis as { __mapta_app?: unknown }).__mapta_app = app;

const root = document.getElementById('root');
if (root) {
  render(
    () => (
      <AppProvider app={app}>
        <App />
      </AppProvider>
    ),
    root,
  );
}

// Offline after the first load (TZ §9). Updates apply on the next start.
registerSW({ immediate: true });
