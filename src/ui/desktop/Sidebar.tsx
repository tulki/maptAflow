import { For, Match, Show, Switch } from 'solid-js';
import type { GoalNode, Id } from '../../core/model';
import { useApp } from '../context';
import { hrefOf, route } from '../router';
import { strings } from '../strings';
import { goalBadge } from '../today/logic';

/**
 * Left column (docs/design/v2 §5): "maptA", goals (the open one is a white
 * card with its counter), "+ Новая цель", "Сегодня" and "Данные и копии".
 */
export function Sidebar(props: { currentGoal?: Id; onNewGoal: () => void }) {
  const app = useApp();
  const open = () => app.store.goals().filter((g) => g.status === 'active');
  const passed = () => app.store.goals().filter((g) => g.status !== 'active');
  return (
    <aside class="sidebar-v2" aria-label={strings.sidebar.label}>
      <p class="sidebar-v2__brand">{strings.appName}</p>
      <nav aria-label={strings.sidebar.label}>
        <ul class="sidebar-v2__goals">
          <For each={open()}>
            {(goal) => <GoalLink goal={goal} current={goal.id === props.currentGoal} />}
          </For>
        </ul>
        <Show when={open().length === 0}>
          <p class="sidebar-v2__empty">{strings.sidebar.empty}</p>
        </Show>
        <button type="button" class="sidebar-v2__new" onClick={() => props.onNewGoal()}>
          {strings.sidebar.newGoal}
        </button>
        <Show when={passed().length > 0}>
          <details class="sidebar-v2__passed">
            <summary>{strings.sidebar.passed(passed().length)}</summary>
            <ul class="sidebar-v2__goals">
              <For each={passed()}>
                {(goal) => <GoalLink goal={goal} current={goal.id === props.currentGoal} />}
              </For>
            </ul>
          </details>
        </Show>
      </nav>
      <div class="sidebar-v2__foot">
        <a
          href={hrefOf({ name: 'today' })}
          aria-current={route().name === 'today' ? 'page' : undefined}
        >
          {strings.sidebar.today}
        </a>
        <a
          href={hrefOf({ name: 'data' })}
          aria-current={route().name === 'data' ? 'page' : undefined}
        >
          {strings.sidebar.data}
        </a>
      </div>
    </aside>
  );
}

function GoalLink(props: { goal: GoalNode; current: boolean }) {
  const app = useApp();
  const points = () => app.store.progress(props.goal.id);
  const badge = () => goalBadge(props.goal.target, points());
  return (
    <li>
      <a
        class="goal-link"
        classList={{ 'goal-link--current': props.current }}
        href={hrefOf({ name: 'node', id: props.goal.id })}
        aria-current={props.current ? 'page' : undefined}
      >
        <span class="goal-link__title">{props.goal.title}</span>
        <Switch>
          <Match when={badge().kind === 'binary'}>
            <span class="goal-link__meta">{strings.sidebar.onTheWay}</span>
          </Match>
          <Match when={props.current && badge().kind === 'counter'}>
            <span class="goal-link__counter">
              <span class="bar" aria-hidden="true">
                <span
                  class="bar__fill"
                  style={{ width: `${Math.round((badge() as { ratio: number }).ratio * 100)}%` }}
                />
              </span>
              {strings.sidebar.counter(points(), props.goal.target)}
            </span>
          </Match>
          <Match when={badge().kind === 'counter'}>
            <span class="goal-link__meta">{strings.sidebar.of(points(), props.goal.target)}</span>
          </Match>
        </Switch>
      </a>
    </li>
  );
}
