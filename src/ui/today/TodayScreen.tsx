import { createMemo, createSignal, For, Match, onCleanup, Show, Switch } from 'solid-js';
import type { GoalNode, Id, Node } from '../../core/model';
import { todoFor, type TodoItem } from '../../core/todo';
import { buzz, withUndo } from '../actions';
import { CheckIcon, DotsIcon, PlusIcon, RepeatIcon, StarIcon } from '../components/Icons';
import { today, useApp } from '../context';
import { titleOf } from '../describe';
import { weekdayDate } from '../format';
import { openNewGoal } from '../dialogs';
import { navigate } from '../router';
import { CloseSheet } from '../sheets/CloseSheet';
import { strings } from '../strings';
import { runUndo } from '../undo';
import { AddSheet } from './AddSheet';
import { checkState, goalBadge, rowCaption, tapAction, untickSteps } from './logic';
import { MarkSheet } from './MarkSheet';

type SheetState =
  { kind: 'add' } | { kind: 'mark'; node: Id } | { kind: 'close'; node: Id; back: boolean };

/** «Сегодня» (docs/design/v2 §4): the phone's only screen; on a computer, by the link on the left. */
export function TodayScreen() {
  const app = useApp();
  const date = today();
  const groups = createMemo(() => todoFor(app.store.snapshot(), date));
  const activeGoals = () => app.store.goals().filter((g) => g.status === 'active');
  const [sheet, setSheet] = createSignal<SheetState | null>(null);

  return (
    <main class="today">
      <header class="today__head">
        <div>
          <p class="cap">{weekdayDate(date)}</p>
          <h1 class="today__title">{strings.today.title}</h1>
        </div>
        <HeaderMenu firstGoal={activeGoals()[0]?.id} />
      </header>

      <Show when={activeGoals().length > 0}>
        <ul class="goal-strip" aria-label={strings.today.goalsLabel}>
          <For each={activeGoals()}>{(goal) => <GoalCard goal={goal} />}</For>
        </ul>
      </Show>

      <Show
        when={activeGoals().length > 0}
        fallback={
          <div class="today__empty">
            <p>{strings.today.noGoals}</p>
            <button type="button" class="pill pill--quiet" onClick={openNewGoal}>
              {strings.today.newGoal}
            </button>
          </div>
        }
      >
        <Show
          when={groups().length > 0}
          fallback={<p class="today__empty">{strings.today.empty}</p>}
        >
          <For each={groups()}>
            {(group) => (
              <section class="today-group" aria-labelledby={`today-${group.goal}`}>
                <h2 id={`today-${group.goal}`} class="cap today-group__title">
                  {titleOf(app.store.snapshot(), group.goal)}
                </h2>
                <ul class="card today-list">
                  <For each={group.items}>
                    {(item) => (
                      <TodayRow
                        item={item}
                        date={date}
                        onOpen={() => setSheet({ kind: 'mark', node: item.node })}
                      />
                    )}
                  </For>
                </ul>
              </section>
            )}
          </For>
        </Show>
      </Show>

      <div class="today__footer">
        <Show when={activeGoals().length > 0}>
          <button
            type="button"
            class="pill pill--accent pill--raised"
            onClick={() => setSheet({ kind: 'add' })}
          >
            <PlusIcon />
            {strings.today.add}
          </button>
        </Show>
      </div>

      <Switch>
        <Match when={sheet()?.kind === 'add'}>
          <AddSheet date={date} onClose={() => setSheet(null)} />
        </Match>
        <Match when={sheet()?.kind === 'mark' && (sheet() as { node: Id }).node}>
          {(node) => (
            <MarkSheet
              nodeId={node()}
              date={date}
              onClose={() => setSheet(null)}
              onCloseItem={() => setSheet({ kind: 'close', node: node(), back: true })}
            />
          )}
        </Match>
        <Match when={sheet()?.kind === 'close' && (sheet() as { node: Id; back: boolean })}>
          {(state) => (
            <CloseSheet
              nodeId={state().node}
              onCancel={() => setSheet(state().back ? { kind: 'mark', node: state().node } : null)}
              onDone={() => setSheet(null)}
            />
          )}
        </Match>
      </Switch>
    </main>
  );
}

/** "⋯" in the header: data and copies; the map (stage C). */
function HeaderMenu(props: { firstGoal?: Id }) {
  const [open, setOpen] = createSignal(false);
  let root!: HTMLDivElement;
  const onDocument = (e: PointerEvent) => {
    if (!root.contains(e.target as globalThis.Node)) setOpen(false);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') setOpen(false);
  };
  document.addEventListener('pointerdown', onDocument);
  document.addEventListener('keydown', onKey);
  onCleanup(() => {
    document.removeEventListener('pointerdown', onDocument);
    document.removeEventListener('keydown', onKey);
  });
  return (
    <div class="menu" ref={root}>
      <button
        type="button"
        class="round-button"
        aria-label={strings.today.menu}
        aria-haspopup="menu"
        aria-expanded={open()}
        onClick={() => setOpen(!open())}
      >
        <DotsIcon />
      </button>
      <Show when={open()}>
        <div class="menu__list" role="menu">
          <button
            type="button"
            role="menuitem"
            class="menu__item"
            onClick={() => {
              setOpen(false);
              navigate({ name: 'data' });
            }}
          >
            {strings.today.menuData}
          </button>
          <button
            type="button"
            role="menuitem"
            class="menu__item"
            disabled={!props.firstGoal}
            onClick={() => {
              setOpen(false);
              if (props.firstGoal) navigate({ name: 'map', id: props.firstGoal });
            }}
          >
            {strings.today.menuMap}
          </button>
        </div>
      </Show>
    </div>
  );
}

/** A card of the goal strip: name and counter. Only to look at. */
function GoalCard(props: { goal: GoalNode }) {
  const app = useApp();
  const badge = () => goalBadge(props.goal.target, app.store.progress(props.goal.id));
  return (
    <li class="goal-card">
      <p class="goal-card__title">{props.goal.title}</p>
      <Switch>
        <Match when={badge().kind === 'counter' && (badge() as { ratio: number })}>
          {(b) => (
            <div class="goal-card__counter">
              <span class="bar" aria-hidden="true">
                <span class="bar__fill" style={{ width: `${Math.round(b().ratio * 100)}%` }} />
              </span>
              <span
                aria-label={strings.today.progressLabel(
                  props.goal.title,
                  app.store.progress(props.goal.id),
                  props.goal.target,
                )}
              >
                {strings.today.counter(app.store.progress(props.goal.id), props.goal.target)}
              </span>
            </div>
          )}
        </Match>
        <Match when={badge().kind === 'binary'}>
          <p class="goal-card__binary">
            <span class="dot" aria-hidden="true" />
            {strings.today.onTheWay}
          </p>
        </Match>
      </Switch>
    </li>
  );
}

function TodayRow(props: { item: TodoItem; date: string; onOpen: () => void }) {
  const app = useApp();
  const node = () => app.store.snapshot().byId[props.item.node] as Node;
  const state = () => checkState(app.store.snapshot(), props.item);
  const caption = () => rowCaption(app.store.snapshot(), props.item, props.date);
  const [busy, setBusy] = createSignal(false);

  const tap = async () => {
    if (busy()) return;
    const snapshot = app.store.snapshot();
    const action = tapAction(snapshot, props.item);
    if (action === 'none') return;
    setBusy(true);
    try {
      if (action === 'untick') {
        await runUndo(app.commands, untickSteps(snapshot, props.item));
        return;
      }
      const { id, title } = node();
      const result = await withUndo(app, strings.toast.done(title), [
        () => app.commands.markDone(id, { fromTodo: true }),
      ]);
      if (result.ok) buzz();
    } finally {
      setBusy(false);
    }
  };

  const label = () => {
    const title = node().title;
    switch (state()) {
      case 'done':
        return strings.today.unmark(title);
      case 'marked':
        return strings.today.markedToday(title);
      default:
        return strings.today.mark(title);
    }
  };

  return (
    <li class="today-row" classList={{ 'today-row--done': state() === 'done' }}>
      <Show when={state() !== 'none'} fallback={<span class="check-spacer" aria-hidden="true" />}>
        <button
          type="button"
          class={`check check--${state()}`}
          aria-label={label()}
          aria-pressed={state() !== 'open'}
          onClick={() => void tap()}
        >
          <span class="check__circle">
            <Show when={state() === 'done' || state() === 'marked'}>
              <CheckIcon />
            </Show>
          </span>
        </button>
      </Show>
      <button type="button" class="today-row__body" onClick={() => props.onOpen()}>
        <span class="today-row__title">{node().title}</span>
        <Show when={caption().text}>
          <span class="today-row__caption">
            <Show when={caption().icon === 'repeat'}>
              <RepeatIcon />
            </Show>
            <Show when={caption().icon === 'leading'}>
              <StarIcon />
            </Show>
            {caption().text}
          </span>
        </Show>
      </button>
      <button
        type="button"
        class="icon-button"
        aria-label={strings.today.details(node().title)}
        onClick={() => props.onOpen()}
      >
        <DotsIcon />
      </button>
    </li>
  );
}
