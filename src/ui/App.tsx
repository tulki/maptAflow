import { For, Match, Show, Switch } from 'solid-js';
import { BottomNav } from './components/BottomNav';
import { NoticeList } from './components/NoticeList';
import { Toasts } from './components/Toasts';
import { useApp } from './context';
import { isPhone } from './layout';
import { hrefOf, route, type Route } from './router';
import { DataScreen } from './screens/DataScreen';
import { GoalEntryScreen } from './screens/GoalEntryScreen';
import { GoalsScreen } from './screens/GoalsScreen';
import { NewGoalScreen } from './screens/NewGoalScreen';
import { NodeScreen } from './screens/NodeScreen';
import { strings } from './strings';
import { TodayScreen } from './today/TodayScreen';

/** The current route if it has this name, for `<Match>`. */
function routeOf<N extends Route['name']>(name: N): Extract<Route, { name: N }> | undefined {
  const current = route();
  return current.name === name ? (current as Extract<Route, { name: N }>) : undefined;
}

/** One app, two layouts by width (docs/design/v2 §1). */
export function App() {
  return (
    <Show when={isPhone()} fallback={<DesktopLayout />}>
      <PhoneLayout />
    </Show>
  );
}

/**
 * Phone (`< 768px`): one screen, «Сегодня», no bottom panel (§4). "Данные и
 * копии" opens from its menu; a new goal only when there are none yet.
 */
function PhoneLayout() {
  const app = useApp();
  return (
    <div class="phone">
      <Show when={app.store.ready()} fallback={<p class="screen">{strings.common.loading}</p>}>
        <Switch fallback={<TodayScreen />}>
          <Match when={route().name === 'data'}>
            <BackToToday />
            <DataScreen />
          </Match>
          <Match when={route().name === 'newGoal'}>
            <BackToToday />
            <NewGoalScreen />
          </Match>
        </Switch>
      </Show>
      <Toasts notices />
    </div>
  );
}

function BackToToday() {
  return (
    <a class="back-link" href={hrefOf({ name: 'today' })}>
      ‹ {strings.today.back}
    </a>
  );
}

/** Computer (`≥ 768px`): goals on the left. Redone in stage B (§5). */
function DesktopLayout() {
  const app = useApp();
  return (
    <div class="layout">
      <aside class="sidebar">
        <p class="brand">{strings.appName}</p>
        <BottomNav />
        <ul class="sidebar__goals" aria-label={strings.goals.title}>
          <For each={app.store.goals().filter((g) => g.status === 'active')}>
            {(goal) => (
              <li>
                <a href={hrefOf({ name: 'node', id: goal.id })}>{goal.title}</a>
              </li>
            )}
          </For>
        </ul>
      </aside>
      <div class="content">
        <NoticeList />
        <Show when={app.store.ready()} fallback={<p class="screen">{strings.common.loading}</p>}>
          <Switch>
            <Match when={route().name === 'goals'}>
              <GoalsScreen />
            </Match>
            <Match when={route().name === 'newGoal'}>
              <NewGoalScreen />
            </Match>
            <Match when={routeOf('goal')}>{(r) => <GoalEntryScreen id={r().id} />}</Match>
            <Match when={routeOf('node')}>
              {(r) => <NodeScreen id={r().id} hint={r().hint} />}
            </Match>
            <Match when={route().name === 'data'}>
              <DataScreen />
            </Match>
            <Match when={route().name === 'today'}>
              <TodayScreen />
            </Match>
          </Switch>
        </Show>
      </div>
      <Toasts />
    </div>
  );
}
