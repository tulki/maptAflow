import { For } from 'solid-js';
import { hrefOf, route, type Route } from '../router';
import { strings } from '../strings';

const ITEMS: Array<{ label: string; to: Route; match: Route['name'][] }> = [
  { label: strings.nav.today, to: { name: 'today' }, match: ['today'] },
  { label: strings.nav.goals, to: { name: 'goals' }, match: ['goals', 'newGoal', 'goal', 'node'] },
  { label: strings.nav.data, to: { name: 'data' }, match: ['data'] },
];

/** Bottom navigation on the phone, a side list on wide screens (TZ §7.12). */
export function BottomNav() {
  return (
    <nav class="nav" aria-label={strings.nav.label}>
      <For each={ITEMS}>
        {(item) => (
          <a
            class="nav__item"
            href={hrefOf(item.to)}
            aria-current={item.match.includes(route().name) ? 'page' : undefined}
          >
            {item.label}
          </a>
        )}
      </For>
    </nav>
  );
}
