/**
 * Hash routes, so the app works from any path on GitHub Pages and offline.
 * `#/` home, `#/goal/<id>` a goal with nothing selected (the panel closed),
 * `#/node/<id>` a node selected in its goal (the panel open; the goal itself
 * too), `#/map/<id>` a goal opened on its map, `#/data`.
 * Older links (`#/today`, `#/goals`) open the home.
 */
import { createSignal } from 'solid-js';
import type { Id } from '../core/model';

export type Route =
  | { name: 'home' }
  | { name: 'goal'; id: Id }
  | { name: 'node'; id: Id }
  | { name: 'map'; id: Id }
  | { name: 'data' };

export function parseRoute(hash: string): Route {
  const [path = ''] = hash.replace(/^#/, '').split('?');
  const parts = path.split('/').filter(Boolean);
  if (parts[0] === 'goal' && parts[1]) return { name: 'goal', id: parts[1] };
  if (parts[0] === 'node' && parts[1]) return { name: 'node', id: parts[1] };
  if (parts[0] === 'map' && parts[1]) return { name: 'map', id: parts[1] };
  if (parts[0] === 'data') return { name: 'data' };
  return { name: 'home' };
}

export function hrefOf(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'goal':
      return `#/goal/${route.id}`;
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
