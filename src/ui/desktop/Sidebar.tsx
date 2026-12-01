import { For, Match, Show, Switch } from 'solid-js';
import type { GoalNode, Id } from '../../core/model';
import { useApp } from '../context';
import { hrefOf, route } from '../router';
import { strings } from '../strings';
import { goalBadge } from '../goal/badge';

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
  const badge = () =>
    goalBadge(app.store.snapshot(), props.goal.id, app.store.progress(props.goal.id));
  const counter = () => {
    const b = badge();
    return b.kind === 'counter' ? b : undefined;
  };
  return (
    <li>
      <a
        class="goal-link"
        classList={{ 'goal-link--current': props.current }}
        href={hrefOf({ name: 'node', id: props.goal.id })}
        aria-current={props.current ? 'page' : undefined}
      >
        <span class="goal-link__title" title={props.goal.title}>
          {props.goal.title}
        </span>
        <Switch>
          <Match when={props.current && counter()}>
            {(b) => (
              <span class="goal-link__counter">
                <span class="bar" aria-hidden="true">
                  <span class="bar__fill" style={{ width: `${Math.round(b().ratio * 100)}%` }} />
                </span>
                {b().text}
              </span>
            )}
          </Match>
          <Match when={badge().text}>
            {(text) => <span class="goal-link__meta">{text()}</span>}
          </Match>
        </Switch>
      </a>
    </li>
  );
}
