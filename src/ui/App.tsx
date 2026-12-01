import { createEffect, Match, Show, Switch } from 'solid-js';
import type { GoalNode } from '../core/model';
import { goalOf } from '../core/tree';
import { Toasts } from './components/Toasts';
import { useApp } from './context';
import { GoalView, showGoalView } from './desktop/GoalView';
import { ItemPanel } from './desktop/ItemPanel';
import { NewGoalWindow } from './desktop/NewGoalWindow';
import { Sidebar } from './desktop/Sidebar';
import { closeNewGoal, newGoalOpen, openNewGoal } from './dialogs';
import { isPhone } from './layout';
import { PhoneMap } from './map/PhoneMap';
import { hrefOf, navigate, route } from './router';
import { DataScreen } from './screens/DataScreen';
import { strings } from './strings';
import { TodayScreen } from './today/TodayScreen';

/** One app, two layouts by width (docs/design/v2 §1). */
export function App() {
  return (
    <>
      <Show when={isPhone()} fallback={<DesktopLayout />}>
        <PhoneLayout />
      </Show>
      <Show when={newGoalOpen()}>
        <NewGoalWindow onClose={closeNewGoal} />
      </Show>
    </>
  );
}

/** Phone (`< 768px`): one screen, «Сегодня», no bottom panel (§4). */
function PhoneLayout() {
  const app = useApp();
  const phoneMapId = () => {
    const r = route();
    return r.name === 'map' || r.name === 'node' ? r.id : undefined;
  };
  return (
    <div class="phone">
      <Show when={app.store.ready()} fallback={<p class="screen">{strings.common.loading}</p>}>
        <Switch fallback={<TodayScreen />}>
          <Match when={phoneMapId()}>{(id) => <PhoneMap id={id()} />}</Match>
          <Match when={route().name === 'data'}>
            <a class="back-link" href={hrefOf({ name: 'today' })}>
              {strings.today.back}
            </a>
            <DataScreen />
          </Match>
        </Switch>
      </Show>
      <Toasts notices />
    </div>
  );
}

/** Computer (`≥ 768px`): goals on the left, the goal in the middle, the item on the right (§5). */
function DesktopLayout() {
  const app = useApp();
  const selected = () => {
    const r = route();
    return r.name === 'node' || r.name === 'map' ? r.id : undefined;
  };
  // "#/map/<id>" opens the goal on its map.
  createEffect(() => {
    const r = route();
    if (r.name === 'map') {
      showGoalView('map');
      navigate({ name: 'node', id: r.id }, { replace: true });
    }
  });
  const goal = (): GoalNode | undefined => {
    const id = selected();
    const g = id ? goalOf(app.store.snapshot(), id) : null;
    return g && !g.removed ? g : undefined;
  };
  return (
    <div class="desktop" classList={{ 'desktop--panel': goal() !== undefined }}>
      <Sidebar currentGoal={goal()?.id} onNewGoal={openNewGoal} />
      <Show when={app.store.ready()} fallback={<p class="screen">{strings.common.loading}</p>}>
        <Switch fallback={<TodayScreen />}>
          <Match when={route().name === 'data'}>
            <div class="desktop__center">
              <DataScreen />
            </div>
          </Match>
          <Match when={selected() !== undefined}>
            <Show
              when={goal()}
              fallback={<p class="desktop__center goal-view__soon">{strings.goal.notFound}</p>}
            >
              {(g) => (
                <>
                  <GoalView goal={g()} selected={selected() as string} />
                  <ItemPanel id={selected() as string} />
                </>
              )}
            </Show>
          </Match>
        </Switch>
      </Show>
      <Toasts notices />
    </div>
  );
}
