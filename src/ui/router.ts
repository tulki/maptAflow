/**
 * Hash routes, so the app works from any path on GitHub Pages and offline.
 * `#/today`, `#/node/<id>` (a goal, or an item selected in its goal), `#/map/<id>`
 * (the same on the map), `#/data`.
 * Older links (`#/goals`, `#/goal/<id>`) still open.
 */
import { createSignal } from 'solid-js';
import type { Id } from '../core/model';

export type Route =
  { name: 'today' } | { name: 'node'; id: Id } | { name: 'map'; id: Id } | { name: 'data' };

export function parseRoute(hash: string): Route {
  const [path = ''] = hash.replace(/^#/, '').split('?');
  const parts = path.split('/').filter(Boolean);
  if ((parts[0] === 'node' || parts[0] === 'goal') && parts[1])
    return { name: 'node', id: parts[1] };
  if (parts[0] === 'map' && parts[1]) return { name: 'map', id: parts[1] };
  if (parts[0] === 'data') return { name: 'data' };
  return { name: 'today' };
}

export function hrefOf(route: Route): string {
  switch (route.name) {
    case 'today':
      return '#/today';
    case 'node':
      return `#/node/${route.id}`;
    case 'map':
      return `#/map/${route.id}`;
    case 'data':
      return '#/data';
  }
}

const hasWindow = typeof window !== 'undefined';
const [route, setRoute] = createSignal<Route>(parseRoute(hasWindow ? window.location.hash : ''));
if (hasWindow)
  window.addEventListener('hashchange', () => setRoute(parseRoute(window.location.hash)));

export { route };

/** Go to a route; `replace` keeps the history clean when only the selection changes. */
export function navigate(to: Route, options: { replace?: boolean } = {}): void {
  if (options.replace) {
    window.history.replaceState(null, '', hrefOf(to));
    setRoute(to);
  } else {
    window.location.hash = hrefOf(to);
  }
}
