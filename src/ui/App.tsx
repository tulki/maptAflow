import { For, Match, Show, Switch } from 'solid-js';
import { BottomNav } from './components/BottomNav';
import { NoticeList } from './components/NoticeList';
import { useApp } from './context';
import { hrefOf, route, type Route } from './router';
import { DataScreen } from './screens/DataScreen';
import { GoalEntryScreen } from './screens/GoalEntryScreen';
import { GoalsScreen } from './screens/GoalsScreen';
import { NewGoalScreen } from './screens/NewGoalScreen';
import { NodeScreen } from './screens/NodeScreen';
import { TodoScreen } from './screens/TodoScreen';
import { strings } from './strings';

/** The current route if it has this name, for `<Match>`. */
function routeOf<N extends Route['name']>(name: N): Extract<Route, { name: N }> | undefined {
  const current = route();
  return current.name === name ? (current as Extract<Route, { name: N }>) : undefined;
}

/** Layout (TZ §7.12): bottom navigation on the phone, goals on the left on a computer. */
export function App() {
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
              <TodoScreen />
            </Match>
          </Switch>
        </Show>
      </div>
    </div>
  );
}
