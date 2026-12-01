import { createMemo, createSignal, For, Show } from 'solid-js';
import { markId } from '../../core/ids';
import type { Id, Node } from '../../core/model';
import { effectiveState } from '../../core/state';
import { todoFor, type TodoItem } from '../../core/todo';
import { goalOf, treeOf } from '../../core/tree';
import { Button } from '../components/Button';
import { Field, SelectField } from '../components/Field';
import { today, useApp } from '../context';
import { nodeMeta, titleOf } from '../describe';
import { longDate, shortDate, timeOf } from '../format';
import { hrefOf } from '../router';
import { strings } from '../strings';

const LONG_PRESS_MS = 500;

/** The to-do list (TZ §7.7): main screen on the phone. */
export function TodoScreen() {
  const app = useApp();
  const date = today();
  const groups = createMemo(() => todoFor(app.store.snapshot(), date));
  const [searching, setSearching] = createSignal(false);

  return (
    <main class="screen stack">
      <h1>{longDate(date)}</h1>
      <Show
        when={groups().length > 0}
        fallback={
          <div class="stack empty">
            <p>{strings.todo.empty}</p>
            <Show when={!searching()}>
              <Button variant="primary" onClick={() => setSearching(true)}>
                {strings.todo.choose}
              </Button>
            </Show>
          </div>
        }
      >
        <p class="hint">{strings.todo.tapHint}</p>
        <For each={groups()}>
          {(group) => (
            <section class="todo-group" aria-labelledby={`goal-${group.goal}`}>
              <h2 id={`goal-${group.goal}`} class="todo-group__title">
                {titleOf(app.store.snapshot(), group.goal)}
              </h2>
              <ul class="todo-list">
                <For each={group.items}>{(item) => <TodoRow item={item} date={date} />}</For>
              </ul>
            </section>
          )}
        </For>
        <Show when={!searching()}>
          <Button onClick={() => setSearching(true)}>{strings.todo.addToday}</Button>
        </Show>
      </Show>
      <Show when={searching()}>
        <PlanSearch date={date} onDone={() => setSearching(false)} />
      </Show>
    </main>
  );
}

function TodoRow(props: { item: TodoItem; date: string }) {
  const app = useApp();
  const node = () => app.store.snapshot().byId[props.item.node] as Node;
  const [menu, setMenu] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let longPressed = false;

  const startPress = () => {
    longPressed = false;
    timer = setTimeout(() => {
      longPressed = true;
      setMenu(true);
    }, LONG_PRESS_MS);
  };
  const endPress = () => clearTimeout(timer);
  const tap = () => {
    if (longPressed) return;
    void app.commands.markDone(props.item.node, { fromTodo: true });
  };

  const done = () => props.item.entries.length > 0;

  return (
    <li class="todo-item" classList={{ 'todo-item--done': done() }}>
      <div class="todo-item__row">
        <button
          type="button"
          class="todo-item__main"
          onPointerDown={startPress}
          onPointerUp={endPress}
          onPointerLeave={endPress}
          onPointerCancel={endPress}
          onContextMenu={(e) => {
            e.preventDefault();
            setMenu(true);
          }}
          onClick={tap}
        >
          <span class="todo-item__check" aria-hidden="true">
            {done() ? strings.icons.done : strings.icons.active}
          </span>
          <span class="todo-item__title">{node().title}</span>
          <span class="todo-item__meta">
            {strings.types[node().type]}
            <Show when={nodeMeta(node())}> · {nodeMeta(node())}</Show>
          </span>
          <Show when={done()}>
            <span class="todo-item__times">
              {strings.todo.entries(props.item.entries.map((e) => timeOf(e.at)))}
            </span>
          </Show>
        </button>
        <button
          type="button"
          class="button button--quiet todo-item__more"
          aria-expanded={menu()}
          aria-label={strings.todo.menu(node().title)}
          onClick={() => setMenu(!menu())}
        >
          ⋯
        </button>
      </div>
      <Show when={props.item.overdue}>
        {(due) => <DueLine nodeId={props.item.node} due={due()} />}
      </Show>
      <Show when={menu()}>
        <TodoMenu item={props.item} date={props.date} onClose={() => setMenu(false)} />
      </Show>
    </li>
  );
}

/** "Срок был 28 ноя · Сдвинуть · Убрать срок" — never in red (T10). */
function DueLine(props: { nodeId: Id; due: string }) {
  const app = useApp();
  const [moving, setMoving] = createSignal(false);
  const [date, setDate] = createSignal(today());
  return (
    <div class="todo-item__due">
      <span>{strings.todo.dueWas(shortDate(props.due))}</span>
      <Button variant="quiet" onClick={() => setMoving(!moving())}>
        {strings.todo.moveDue}
      </Button>
      <Button variant="quiet" onClick={() => void app.commands.setDue(props.nodeId, null)}>
        {strings.todo.clearDue}
      </Button>
      <Show when={moving()}>
        <div class="row">
          <Field
            label={strings.todo.newDue}
            type="date"
            value={date()}
            onInput={(e) => setDate(e.currentTarget.value)}
          />
          <Button
            onClick={() =>
              void app.commands.setDue(props.nodeId, date()).then(() => setMoving(false))
            }
          >
            {strings.common.save}
          </Button>
        </div>
      </Show>
    </div>
  );
}

/** Long-press menu (TZ §7.7): note, "на что работало", another day, open the node. */
function TodoMenu(props: { item: TodoItem; date: string; onClose: () => void }) {
  const app = useApp();
  const mark = () => app.store.snapshot().marks[markId(props.item.node, props.date)];
  const lastEntry = () => props.item.entries[props.item.entries.length - 1];
  const [note, setNote] = createSignal(lastEntry()?.note ?? '');
  // eslint-disable-next-line solid/reactivity -- a starting value for the date input
  const [otherDay, setOtherDay] = createSignal(props.date);

  /** Nodes of the same tree this work can serve (never the goal, T9). */
  const towardOptions = () => {
    const s = app.store.snapshot();
    const goal = goalOf(s, props.item.node);
    if (!goal) return [];
    return treeOf(s, goal.id)
      .map((id) => s.byId[id]!)
      .filter(
        (n) =>
          n.type !== 'goal' && n.id !== props.item.node && effectiveState(s, n.id) !== 'removed',
      );
  };

  const saveNote = async () => {
    const entry = lastEntry();
    const m = mark();
    if (entry && m) await app.commands.editEntry(m.id, entry.id, { note: note() });
    else await app.commands.markDone(props.item.node, { note: note() });
    props.onClose();
  };

  return (
    <div class="todo-menu stack">
      <Field
        multiline
        label={strings.todo.notePrompt}
        rows={2}
        value={note()}
        onInput={(e) => setNote(e.currentTarget.value)}
      />
      <Button onClick={() => void saveNote()}>{strings.todo.note}</Button>

      <Show when={mark()}>
        {(m) => (
          <SelectField
            label={strings.todo.toward}
            value={m().toward ?? ''}
            onChange={(e) => void app.commands.setToward(m().id, e.currentTarget.value || null)}
          >
            <option value="">{strings.todo.towardNone}</option>
            <For each={towardOptions()}>{(n) => <option value={n.id}>{n.title}</option>}</For>
          </SelectField>
        )}
      </Show>

      <div class="row row--end">
        <Field
          label={strings.todo.otherDayLabel}
          type="date"
          value={otherDay()}
          onInput={(e) => setOtherDay(e.currentTarget.value)}
        />
        <Button
          onClick={() =>
            void app.commands.markDone(props.item.node, { date: otherDay() }).then(props.onClose)
          }
        >
          {strings.todo.otherDay}
        </Button>
      </div>

      <div class="row">
        <a class="button button--quiet" href={hrefOf({ name: 'node', id: props.item.node })}>
          {strings.todo.openNode}
        </a>
        <Button variant="quiet" onClick={() => props.onClose()}>
          {strings.common.close}
        </Button>
      </div>
    </div>
  );
}

/** "+ На сегодня": search nodes of all goals → planToday. */
function PlanSearch(props: { date: string; onDone: () => void }) {
  const app = useApp();
  const [query, setQuery] = createSignal('');
  const results = createMemo(() => {
    const q = query().trim().toLowerCase();
    const s = app.store.snapshot();
    return Object.values(s.byId)
      .filter(
        (n) =>
          n.type !== 'goal' &&
          n.type !== 'link' &&
          goalOf(s, n.id) !== null &&
          effectiveState(s, n.id) === 'active' &&
          (q === '' || n.title.toLowerCase().includes(q)),
      )
      .slice(0, 30);
  });
  const planned = (id: Id) => {
    const m = app.store.snapshot().marks[markId(id, props.date)];
    return m !== undefined && !m.removed;
  };
  return (
    <section class="stack search" aria-label={strings.todo.searchLabel}>
      <Field
        label={strings.todo.searchLabel}
        placeholder={strings.todo.searchPlaceholder}
        value={query()}
        autofocus
        onInput={(e) => setQuery(e.currentTarget.value)}
      />
      <Show when={results().length > 0} fallback={<p class="hint">{strings.todo.nothingFound}</p>}>
        <ul class="plain-list">
          <For each={results()}>
            {(n) => (
              <li class="row row--between">
                <span>
                  {n.title}{' '}
                  <span class="hint">
                    · {titleOf(app.store.snapshot(), goalOf(app.store.snapshot(), n.id)?.id)}
                  </span>
                </span>
                <Show
                  when={!planned(n.id)}
                  fallback={<span class="hint">{strings.todo.alreadyToday}</span>}
                >
                  <Button onClick={() => void app.commands.planToday(n.id)}>
                    {strings.common.add}
                  </Button>
                </Show>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Button variant="quiet" onClick={() => props.onDone()}>
        {strings.common.close}
      </Button>
    </section>
  );
}
