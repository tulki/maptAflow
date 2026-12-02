import { createEffect, Match, onCleanup, onMount, Show, Switch } from 'solid-js';
import type { GoalNode, Id } from '../core/model';
import { goalOf } from '../core/tree';
import { Toasts } from './components/Toasts';
import { useApp } from './context';
import { GoalView, showGoalView } from './desktop/GoalView';
import { ItemPanel } from './desktop/ItemPanel';
import { NewGoalWindow } from './desktop/NewGoalWindow';
import { Sidebar } from './desktop/Sidebar';
import { closeNewGoal, newGoalOpen, openNewGoal } from './dialogs';
import { navigate, route } from './router';
import { DataScreen } from './screens/DataScreen';
import { strings } from './strings';

/**
 * One layout for every screen (simplified UI, item 15): goals on the left,
 * the goal in the middle, the panel on the right — only while something is
 * selected.
 */
export function App() {
  const app = useApp();
  /** The node of the route: a goal, or the node selected in it. */
  const routeId = (): Id | undefined => {
    const r = route();
    return r.name === 'node' || r.name === 'map' || r.name === 'goal' ? r.id : undefined;
  };
  /** Selected (the panel is open) only on `#/node/<id>`. */
  const selected = (): Id | undefined => {
    const r = route();
    return r.name === 'node' ? r.id : undefined;
  };
  // "#/map/<id>" opens the goal on its map.
  createEffect(() => {
    const r = route();
    if (r.name === 'map') {
      showGoalView('map');
      navigate({ name: 'goal', id: r.id }, { replace: true });
    }
  });
  const goal = (): GoalNode | undefined => {
    const id = routeId();
    const g = id ? goalOf(app.store.snapshot(), id) : null;
    return g && !g.removed ? g : undefined;
  };
  // The home opens the first open goal, if there is one.
  createEffect(() => {
    if (!app.store.ready() || route().name !== 'home') return;
    const first = app.store.goals().find((g) => g.status === 'active') ?? app.store.goals()[0];
    if (first) navigate({ name: 'goal', id: first.id }, { replace: true });
  });
  const deselect = () => {
    const g = goal();
    if (g && selected() !== undefined) navigate({ name: 'goal', id: g.id }, { replace: true });
  };
  // Esc closes the panel (the map handles its own keys; fields and windows keep theirs).
  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, dialog, .map')) return;
      if (document.querySelector('dialog[open]')) return;
      deselect();
    };
    document.addEventListener('keydown', onKey);
    onCleanup(() => document.removeEventListener('keydown', onKey));
  });

  return (
    <>
      <div class="desktop" classList={{ 'desktop--panel': goal() !== undefined && !!selected() }}>
        <Sidebar currentGoal={goal()?.id} onNewGoal={openNewGoal} />
        <Show when={app.store.ready()} fallback={<p class="screen">{strings.common.loading}</p>}>
          <Switch fallback={<Home onNewGoal={openNewGoal} />}>
            <Match when={route().name === 'data'}>
              <div class="desktop__center">
                <DataScreen />
              </div>
            </Match>
            <Match when={routeId() !== undefined}>
              <Show
                when={goal()}
                fallback={<p class="desktop__center goal-view__soon">{strings.goal.notFound}</p>}
              >
                {(g) => (
                  <>
                    <GoalView goal={g()} selected={selected()} />
                    <Show when={selected()}>
                      {(id) => <ItemPanel id={id()} onClose={deselect} />}
                    </Show>
                  </>
                )}
              </Show>
            </Match>
          </Switch>
        </Show>
        <Toasts notices />
      </div>
      <Show when={newGoalOpen()}>
        <NewGoalWindow onClose={closeNewGoal} />
      </Show>
    </>
  );
}

/** No goal yet. */
function Home(props: { onNewGoal: () => void }) {
  return (
    <main class="desktop__center home">
      <h1 class="home__title">{strings.home.title}</h1>
      <p class="home__text">{strings.home.text}</p>
      <p class="home__text">{strings.home.noGoals}</p>
      <button type="button" class="pill pill--accent" onClick={() => props.onNewGoal()}>
        {strings.home.newGoal}
      </button>
    </main>
  );
}
