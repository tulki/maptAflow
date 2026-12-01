import '@fontsource-variable/inter';
import '@fontsource-variable/manrope';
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
