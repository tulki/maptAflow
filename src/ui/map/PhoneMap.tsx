import { For, Show, createSignal, lazy } from 'solid-js';
import type { Id } from '../../core/model';
import { goalOf } from '../../core/tree';
import { Sheet } from '../components/Sheet';
import { useApp } from '../context';
import { ItemPanel } from '../desktop/ItemPanel';
import { hrefOf, navigate } from '../router';
import { strings } from '../strings';
/** The map and PixiJS load only when a map is opened. */
const MapView = lazy(() => import('./MapView').then((m) => ({ default: m.MapView })));

/**
 * The map on a phone (docs/design/v2 §4 menu "Открыть карту"): pan with a
 * finger, pinch to zoom, a tap opens the item sheet.
 */
export function PhoneMap(props: { id: Id }) {
  const app = useApp();
  // Open goals first, then the passed ones: every goal is reachable from the phone's menu.
  const goals = () => [
    ...app.store.goals().filter((g) => g.status === 'active'),
    ...app.store.goals().filter((g) => g.status !== 'active'),
  ];
  const goal = () => goalOf(app.store.snapshot(), props.id) ?? undefined;
  const [sheet, setSheet] = createSignal<Id>();
  const select = (id: Id) => navigate({ name: 'map', id }, { replace: true });

  return (
    <main class="phone-map">
      <header class="phone-map__head">
        <a class="phone-map__back" href={hrefOf({ name: 'today' })}>
          {strings.map.back}
        </a>
        <h1 class="visually-hidden">{strings.map.phoneTitle}</h1>
        <div class="chip-row phone-map__goals" role="radiogroup" aria-label={strings.sidebar.label}>
          <For each={goals()}>
            {(g) => (
              <button
                type="button"
                role="radio"
                class="goal-chip"
                aria-checked={goal()?.id === g.id}
                onClick={() => select(g.id)}
              >
                {g.title}
              </button>
            )}
          </For>
        </div>
      </header>
      <Show when={goal()} keyed>
        {(g) => (
          <MapView
            goalId={g.id}
            selected={props.id}
            touch
            onSelect={select}
            onOpen={(id) => setSheet(id)}
          />
        )}
      </Show>
      <Show when={sheet()}>
        {(id) => (
          <Sheet labelledBy="phone-item" onClose={() => setSheet(undefined)}>
            {() => (
              <div id="phone-item" class="phone-map__item">
                <ItemPanel id={id()} />
              </div>
            )}
          </Sheet>
        )}
      </Show>
    </main>
  );
}
