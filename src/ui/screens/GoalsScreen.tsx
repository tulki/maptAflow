import { createSignal, For, Show } from 'solid-js';
import type { GoalNode } from '../../core/model';
import { Button, LinkButton } from '../components/Button';
import { useApp, today } from '../context';
import { pickAndLoadCopy, saveCopy } from '../copyActions';
import { lastMarkDate } from '../describe';
import { relativeDate } from '../format';
import { hrefOf } from '../router';
import { settings } from '../settings';
import { strings } from '../strings';

/** Start / Goals (TZ §7.1). */
export function GoalsScreen() {
  const app = useApp();
  const [error, setError] = createSignal<string>();
  const open = () => app.store.goals().filter((g) => g.status === 'active');
  const passed = () => app.store.goals().filter((g) => g.status !== 'active');

  return (
    <main class="screen stack">
      <h1>{strings.goals.title}</h1>
      <div class="row row--wrap">
        <LinkButton variant="primary" href={hrefOf({ name: 'newGoal' })}>
          {strings.goals.newGoal}
        </LinkButton>
        <Button onClick={() => void pickAndLoadCopy(app).then(setError)}>
          {strings.goals.loadCopy}
        </Button>
        <Button onClick={() => void saveCopy(app)}>{strings.goals.saveCopy}</Button>
      </div>
      <Show when={error()}>
        <p class="field__error" role="alert">
          {error()}
        </p>
      </Show>

      <Show when={open().length > 0} fallback={<p class="hint">{strings.goals.empty}</p>}>
        <ul class="tiles">
          <For each={open()}>{(goal) => <GoalTile goal={goal} />}</For>
        </ul>
      </Show>

      <Show when={passed().length > 0}>
        <details class="shelf">
          <summary>{strings.goals.passed(passed().length)}</summary>
          <ul class="tiles">
            <For each={passed()}>{(goal) => <GoalTile goal={goal} />}</For>
          </ul>
        </details>
      </Show>

      <p class="storage-line">
        <a href={hrefOf({ name: 'data' })}>{strings.goals.storedInBrowser}</a>
      </p>
    </main>
  );
}

function GoalTile(props: { goal: GoalNode }) {
  const app = useApp();
  const last = () => lastMarkDate(app.store.snapshot(), props.goal.id);
  const href = () =>
    settings().showGoalEntry
      ? hrefOf({ name: 'goal', id: props.goal.id })
      : hrefOf({ name: 'node', id: props.goal.id });
  return (
    <li class={`tile tile--${props.goal.status}`}>
      <a class="tile__link" href={href()}>
        <span class="tile__head">
          <span class="tile__title">{props.goal.title}</span>
          <span class="tile__counter">
            {strings.goals.counter(app.store.progress(props.goal.id), props.goal.target)}
          </span>
        </span>
        <Show when={props.goal.why}>
          <span class="tile__why">{props.goal.why?.split('\n')[0]}</span>
        </Show>
        <span class="tile__meta">
          <Show when={props.goal.status !== 'active'}>
            {strings.icons[props.goal.status]} {strings.status[props.goal.status]} ·{' '}
          </Show>
          {last() ? strings.goals.lastMark(relativeDate(last()!, today())) : strings.goals.noMarks}
        </span>
      </a>
    </li>
  );
}
