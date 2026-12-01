import { createMemo, createSignal, For, Match, Show, Switch } from 'solid-js';
import { pathMoments, type Moment } from '../../core/moments';
import type { GoalNode, Id } from '../../core/model';
import { nextStep } from '../../core/todo';
import { Button, LinkButton } from '../components/Button';
import { useApp, today } from '../context';
import { nodeMeta, titleOf } from '../describe';
import { dateOfTimestamp, shortDate } from '../format';
import { hrefOf } from '../router';
import { strings } from '../strings';
import { CloseSheet } from '../sheets/CloseSheet';

/** Entering a goal (TZ §7.3): title and counter, why, the path so far, next step. */
export function GoalEntryScreen(props: { id: Id }) {
  const app = useApp();
  const goal = () => {
    const node = app.store.snapshot().byId[props.id];
    return node?.type === 'goal' && !node.removed ? node : undefined;
  };
  return (
    <Show when={goal()} fallback={<NotFound />}>
      {(g) => <GoalEntry goal={g()} />}
    </Show>
  );
}

function NotFound() {
  return (
    <main class="screen stack">
      <p>{strings.common.notFound}</p>
      <a href={hrefOf({ name: 'goals' })}>{strings.common.toGoals}</a>
    </main>
  );
}

function GoalEntry(props: { goal: GoalNode }) {
  const app = useApp();
  const [closing, setClosing] = createSignal<Id>();
  const title = (id: Id) => titleOf(app.store.snapshot(), id);
  const moments = createMemo(() =>
    pathMoments(app.store.snapshot(), app.store.events(), props.goal.id).slice(0, 3),
  );
  const next = () => {
    const id = nextStep(app.store.snapshot(), props.goal.id, today());
    return id ? app.store.snapshot().byId[id] : undefined;
  };

  const done = async () => {
    const step = next();
    if (!step) return;
    // Leading are closed only through the node itself (C7): open the closing window.
    if (step.type === 'leading') return setClosing(step.id);
    if (step.type === 'task') await app.commands.close(step.id, 'done');
    else await app.commands.markDone(step.id);
  };

  const momentText = (moment: Moment) => {
    switch (moment.kind) {
      case 'firstMark':
        return strings.entry.firstMark(shortDate(moment.date), title(moment.node));
      case 'comeback':
        return strings.entry.comeback(
          moment.days,
          shortDate(moment.from),
          shortDate(moment.to),
          title(moment.node),
        );
      case 'lastFailure':
        return strings.entry.lastFailure(
          dateOfTimestamp(moment.at),
          title(moment.node),
          moment.reason,
        );
      case 'lastReopen':
        return strings.entry.lastReopen(dateOfTimestamp(moment.at), title(moment.node));
    }
  };

  return (
    <main class="screen stack entry">
      <header class="entry__head">
        <h1>{props.goal.title}</h1>
        <p class="entry__counter">
          {strings.goals.counter(app.store.progress(props.goal.id), props.goal.target)}
        </p>
      </header>

      <Show when={props.goal.why}>
        <section aria-labelledby="entry-why">
          <h2 id="entry-why" class="label">
            {strings.entry.why}
          </h2>
          <p class="entry__why">{props.goal.why}</p>
        </section>
      </Show>

      <section aria-labelledby="entry-path" class="stack">
        <h2 id="entry-path" class="label">
          {strings.entry.path}
        </h2>
        <Show when={moments().length > 0} fallback={<p class="hint">{strings.entry.noPath}</p>}>
          <ul class="plain-list">
            <For each={moments()}>{(m) => <li>{momentText(m)}</li>}</For>
          </ul>
        </Show>
      </section>

      <section aria-labelledby="entry-next" class="stack">
        <h2 id="entry-next" class="label">
          {strings.entry.next}
        </h2>
        <Switch>
          <Match when={next()}>
            {(step) => (
              <p class="entry__next">
                {step().title}
                <Show when={nodeMeta(step())}>
                  <span class="hint"> · {nodeMeta(step())}</span>
                </Show>
              </p>
            )}
          </Match>
          <Match when={!next()}>
            <p class="hint">{strings.entry.noNext}</p>
          </Match>
        </Switch>
        <div class="row row--wrap">
          <Show when={next()}>
            <Button variant="primary" onClick={() => void done()}>
              {strings.entry.done}
            </Button>
          </Show>
          <LinkButton href={hrefOf({ name: 'node', id: props.goal.id })}>
            {strings.entry.openMap}
          </LinkButton>
        </div>
      </section>

      <Show when={closing()}>
        {(id) => (
          <CloseSheet
            nodeId={id()}
            initial="done"
            onCancel={() => setClosing(undefined)}
            onDone={() => setClosing(undefined)}
          />
        )}
      </Show>
    </main>
  );
}
