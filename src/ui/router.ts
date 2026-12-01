/**
 * Hash routes, so the app works from any path on GitHub Pages and offline.
 * `#/today`, `#/goals`, `#/goals/new`, `#/goal/<id>`, `#/node/<id>`, `#/data`.
 */
import { createSignal } from 'solid-js';
import type { Id } from '../core/model';

export type Route =
  | { name: 'today' }
  | { name: 'goals' }
  | { name: 'newGoal' }
  | { name: 'goal'; id: Id }
  | { name: 'node'; id: Id; hint?: 'firstLeading' }
  | { name: 'data' };

export function parseRoute(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?');
  const parts = path.split('/').filter(Boolean);
  if (parts[0] === 'goals' && parts[1] === 'new') return { name: 'newGoal' };
  if (parts[0] === 'goals') return { name: 'goals' };
  if (parts[0] === 'goal' && parts[1]) return { name: 'goal', id: parts[1] };
  if (parts[0] === 'node' && parts[1]) {
    return query === 'hint=firstLeading'
      ? { name: 'node', id: parts[1], hint: 'firstLeading' }
      : { name: 'node', id: parts[1] };
  }
  if (parts[0] === 'data') return { name: 'data' };
  return { name: 'today' };
}

export function hrefOf(route: Route): string {
  switch (route.name) {
    case 'today':
      return '#/today';
    case 'goals':
      return '#/goals';
    case 'newGoal':
      return '#/goals/new';
    case 'goal':
      return `#/goal/${route.id}`;
    case 'node':
      return `#/node/${route.id}${route.hint ? `?hint=${route.hint}` : ''}`;
    case 'data':
      return '#/data';
  }
}

const hasWindow = typeof window !== 'undefined';
const [route, setRoute] = createSignal<Route>(parseRoute(hasWindow ? window.location.hash : ''));
if (hasWindow)
  window.addEventListener('hashchange', () => setRoute(parseRoute(window.location.hash)));

export { route };

export function navigate(to: Route): void {
  window.location.hash = hrefOf(to);
}
