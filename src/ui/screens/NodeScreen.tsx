import {
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  Show,
  Switch,
  untrack,
} from 'solid-js';
import { nodeTimeline, type TimelineItem } from '../../core/moments';
import type { ClosedStatus, GoalNode, Id, Node, NodeType, Weekday } from '../../core/model';
import { allowedStatuses, canSetType, needsCountConfirmation } from '../../core/rules';
import { allInsideDone, effectiveState } from '../../core/state';
import { weeklyRule } from '../../core/todo';
import { children, pathTo } from '../../core/tree';
import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { Field, SelectField } from '../components/Field';
import { Notice } from '../components/Notice';
import { NodeRow } from '../components/NodeRow';
import { today, useApp } from '../context';
import { nodeMeta, scheduleDays, titleOf } from '../describe';
import { shortDate } from '../format';
import { hrefOf } from '../router';
import { strings } from '../strings';
import { CloseSheet } from '../sheets/CloseSheet';
import { CountSheet } from '../sheets/CountSheet';

/** Depth of the tree window before branches fold into "+N" (TZ §7.4). */
const WINDOW_DEPTH = 2;
const EDITABLE_TYPES: Array<Exclude<NodeType, 'goal' | 'link'>> = [
  'task',
  'leading',
  'repeat',
  'note',
];
const WEEK: Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** A node: its window (tree as an indented list) and its panel (TZ §7.4–7.5). */
export function NodeScreen(props: { id: Id; hint?: 'firstLeading' }) {
  // Keyed by ID: moving to another node starts its panel afresh.
  return (
    <Show when={props.id} keyed>
      {(id) => <NodeView id={id} hint={props.hint} />}
    </Show>
  );
}

function NodeView(props: { id: Id; hint?: 'firstLeading' }) {
  const app = useApp();
  const node = () => app.store.snapshot().byId[props.id];
  return (
    <Show
      when={node()}
      fallback={
        <main class="screen stack">
          <p>{strings.common.notFound}</p>
          <a href={hrefOf({ name: 'goals' })}>{strings.common.toGoals}</a>
        </main>
      }
    >
      {(n) => (
        <main class="screen node-screen">
          <TreeWindow node={n()} />
          <NodePanel node={n()} hint={props.hint} />
        </main>
      )}
    </Show>
  );
}

// ---------------------------------------------------------------------------
// Tree window
// ---------------------------------------------------------------------------

function TreeWindow(props: { node: Node }) {
  const app = useApp();
  const s = () => app.store.snapshot();
  const crumbs = () => pathTo(s(), props.node.id).slice(0, -1);

  const rows = createMemo(() => {
    const snapshot = s();
    const result: Array<{ node: Node; depth: number; folded: number }> = [];
    const count = (id: Id): number =>
      children(snapshot, id)
        .filter((c) => !c.removed)
        .reduce((sum, c) => sum + 1 + count(c.id), 0);
    const visit = (node: Node, depth: number) => {
      const kids = children(snapshot, node.id).filter((c) => !c.removed);
      const folded = depth === WINDOW_DEPTH ? count(node.id) : 0;
      result.push({ node, depth, folded });
      if (depth < WINDOW_DEPTH) for (const kid of kids) visit(kid, depth + 1);
    };
    visit(props.node, 0);
    return result;
  });

  return (
    <section class="tree-window stack" aria-labelledby="tree-title">
      <h2 id="tree-title" class="label">
        {strings.node.tree}
      </h2>
      <Show when={crumbs().length > 0}>
        <nav class="crumbs" aria-label={strings.node.path}>
          <For each={crumbs()}>
            {(c) => (
              <>
                <a href={hrefOf({ name: 'node', id: c.id })}>{c.title}</a>
                <span aria-hidden="true"> › </span>
              </>
            )}
          </For>
        </nav>
      </Show>
      <ul class="tree">
        <For each={rows()}>
          {(row) => (
            <NodeRow
              node={row.node}
              state={effectiveState(s(), row.node.id)}
              depth={row.depth}
              meta={nodeMeta(row.node)}
              href={hrefOf({ name: 'node', id: row.node.id })}
              current={row.node.id === props.node.id}
            >
              <Show when={row.folded > 0}>
                <a class="node-row__fold" href={hrefOf({ name: 'node', id: row.node.id })}>
                  {strings.node.collapsed(row.folded)}
                </a>
              </Show>
            </NodeRow>
          )}
        </For>
      </ul>
      <Show
        when={props.node.type !== 'repeat' && props.node.type !== 'link' && !props.node.removed}
      >
        <AddChild parent={props.node} />
      </Show>
    </section>
  );
}

function AddChild(props: { parent: Node }) {
  const app = useApp();
  const [title, setTitle] = createSignal('');
  // Initial choice only: a goal usually gets leading branches first.
  const initialType = untrack(() => (props.parent.type === 'goal' ? 'leading' : 'task'));
  const [type, setType] = createSignal<Exclude<NodeType, 'goal' | 'link'>>(initialType);
  const [error, setError] = createSignal<string>();
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const result = await app.commands.createNode({
      parent: props.parent.id,
      type: type(),
      title: title(),
    });
    if (!result.ok) return setError(result.error.message);
    setTitle('');
    setError(undefined);
  };
  return (
    <form class="stack add-child" onSubmit={(e) => void submit(e)}>
      <Field
        label={strings.node.childTitle}
        value={title()}
        onInput={(e) => setTitle(e.currentTarget.value)}
      />
      <SelectField
        label={strings.node.childType}
        value={type()}
        onChange={(e) => setType(e.currentTarget.value as Exclude<NodeType, 'goal' | 'link'>)}
      >
        <For each={EDITABLE_TYPES}>{(t) => <option value={t}>{strings.types[t]}</option>}</For>
      </SelectField>
      <Show when={error()}>
        <p class="field__error" role="alert">
          {error()}
        </p>
      </Show>
      <Button type="submit">{strings.node.addChild}</Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------

function NodePanel(props: { node: Node; hint?: 'firstLeading' }) {
  const app = useApp();
  const s = () => app.store.snapshot();
  const state = () => effectiveState(s(), props.node.id);
  const own = () => (props.node.type === 'link' ? undefined : props.node.status);
  const [closing, setClosing] = createSignal<ClosedStatus>();
  const [error, setError] = createSignal<string>();
  const report = (result: { ok: boolean; error?: { message: string } }) =>
    setError(result.ok ? undefined : result.error?.message);

  const parent = () => (props.node.parent ? s().byId[props.node.parent] : undefined);

  return (
    <section class="panel stack" aria-labelledby="panel-title">
      <Show
        when={
          props.hint === 'firstLeading' &&
          props.node.type === 'goal' &&
          children(s(), props.node.id).length === 0
        }
      >
        <Notice>{strings.newGoal.firstLeading}</Notice>
      </Show>

      <TitleEditor node={props.node} onResult={report} />
      <Show when={parent()}>
        {(p) => (
          <p class="hint">
            <a href={hrefOf({ name: 'node', id: p().id })}>{strings.node.in(p().title)}</a>
          </p>
        )}
      </Show>
      <p class="status-line">
        <span aria-hidden="true">{strings.icons[state()]}</span> {strings.types[props.node.type]} ·{' '}
        {strings.status[state()]}
        <Show when={own() && own() !== 'active' && (props.node as { reason?: string }).reason}>
          {(reason) => <>: «{reason()}»</>}
        </Show>
      </p>

      <Show when={props.node.removed}>
        <Notice
          actions={[
            {
              label: strings.node.restore,
              onClick: () => void app.commands.restore(props.node.id),
            },
          ]}
        >
          {strings.node.hidden}
        </Notice>
      </Show>

      <Show when={own() === 'active' && state() === 'active' && allInsideDone(s(), props.node.id)}>
        <Notice actions={[{ label: strings.node.statusClose, onClick: () => setClosing('done') }]}>
          {strings.node.allInsideDone}
        </Notice>
      </Show>

      <Switch>
        <Match when={props.node.type === 'goal' && (props.node as GoalNode)}>
          {(goal) => <GoalFields goal={goal()} onResult={report} />}
        </Match>
        <Match when={props.node.type !== 'link'}>
          <TypeSwitcher node={props.node} onResult={report} />
          <TypeFields node={props.node} onResult={report} />
        </Match>
      </Switch>

      <Show when={error()}>
        <p class="field__error" role="alert">
          {error()}
        </p>
      </Show>

      <StatusButtons node={props.node} onClose={setClosing} onResult={report} />
      <Show when={props.node.type !== 'goal' && !props.node.removed}>
        <MarkActions node={props.node} onResult={report} />
      </Show>
      <NotesEditor node={props.node} />
      <Docs node={props.node} />
      <Timeline node={props.node} />

      <Show when={!props.node.removed}>
        <Button
          variant="quiet"
          onClick={() =>
            void app.commands.remove(props.node.id).then((r) => {
              report(r);
              if (r.ok) app.notices.push({ kind: 'removed', node: props.node.id });
            })
          }
        >
          {strings.node.remove}
        </Button>
      </Show>

      <Show when={closing()}>
        {(status) => (
          <CloseSheet
            nodeId={props.node.id}
            initial={status()}
            onCancel={() => setClosing(undefined)}
            onDone={() => setClosing(undefined)}
          />
        )}
      </Show>
    </section>
  );
}

type Report = (result: { ok: boolean; error?: { message: string } }) => void;

function TitleEditor(props: { node: Node; onResult: Report }) {
  const app = useApp();
  // eslint-disable-next-line solid/reactivity -- synced by the effect below
  const [title, setTitle] = createSignal(props.node.title);
  createEffect(() => setTitle(props.node.title));
  const save = () => {
    if (title() !== props.node.title)
      void app.commands.rename(props.node.id, title()).then(props.onResult);
  };
  return (
    <div class="title-editor">
      <label class="visually-hidden" for="node-title">
        {strings.node.rename}
      </label>
      <input
        id="node-title"
        class="title-editor__input"
        value={title()}
        onInput={(e) => setTitle(e.currentTarget.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </div>
  );
}

function GoalFields(props: { goal: GoalNode; onResult: Report }) {
  const app = useApp();
  // eslint-disable-next-line solid/reactivity -- a suggestion to start editing from
  const [continueTarget, setContinueTarget] = createSignal(String(props.goal.target + 1));
  const edit = (change: { target?: number; criterion?: string; why?: string }) =>
    void app.commands.editGoal(props.goal.id, change).then(props.onResult);
  return (
    <div class="stack">
      <p class="goal-progress">
        {strings.node.progress(app.store.progress(props.goal.id), props.goal.target)}
      </p>
      <Field
        label={strings.node.criterion}
        value={props.goal.criterion}
        onChange={(e) => edit({ criterion: e.currentTarget.value })}
      />
      <Field
        label={strings.node.target}
        type="number"
        min="1"
        step="1"
        value={String(props.goal.target)}
        onChange={(e) => edit({ target: Number(e.currentTarget.value) })}
      />
      <Field
        multiline
        rows={3}
        label={strings.node.why}
        value={props.goal.why ?? ''}
        onChange={(e) => edit({ why: e.currentTarget.value })}
      />
      <Show when={props.goal.status !== 'active'}>
        <div class="row row--end">
          <Field
            label={strings.node.continueTarget}
            type="number"
            min="1"
            value={continueTarget()}
            onInput={(e) => setContinueTarget(e.currentTarget.value)}
          />
          <Button
            onClick={() =>
              void app.commands
                .continueGoal(props.goal.id, Number(continueTarget()))
                .then(props.onResult)
            }
          >
            {strings.node.continueGoal}
          </Button>
        </div>
      </Show>
    </div>
  );
}

/** "Шаг / Ведущая / Повторяемая / Папка" with disabled options and their reasons (TZ §7.5). */
function TypeSwitcher(props: { node: Node; onResult: Report }) {
  const app = useApp();
  /** A done item about to become a result: «Засчитать?» first (K3). */
  const [counting, setCounting] = createSignal<Exclude<NodeType, 'goal' | 'link'>>();
  const apply = (type: Exclude<NodeType, 'goal' | 'link'>) =>
    void app.commands.setType(props.node.id, type).then(props.onResult);
  const choose = (type: Exclude<NodeType, 'goal' | 'link'>) => {
    if (needsCountConfirmation(app.store.snapshot(), props.node.id, type)) setCounting(type);
    else apply(type);
  };
  return (
    <fieldset class="chips">
      <legend>{strings.node.type}</legend>
      <For each={EDITABLE_TYPES}>
        {(type) => {
          const check = () => canSetType(app.store.snapshot(), props.node.id, type);
          return (
            <Chip
              label={strings.types[type]}
              pressed={props.node.type === type}
              disabled={!check().ok}
              reason={
                check().ok ? undefined : (check() as { error: { message: string } }).error.message
              }
              onToggle={() => props.node.type !== type && choose(type)}
            />
          );
        }}
      </For>
      <Show when={counting()}>
        {(type) => (
          <CountSheet
            nodeId={props.node.id}
            onConfirm={() => {
              apply(type());
              setCounting(undefined);
            }}
            onClose={() => setCounting(undefined)}
          />
        )}
      </Show>
    </fieldset>
  );
}

function TypeFields(props: { node: Node; onResult: Report }) {
  const app = useApp();
  return (
    <Switch>
      <Match when={props.node.type === 'leading' && props.node}>
        {(n) => (
          <Field
            label={strings.node.weight}
            hint={strings.node.weightHint}
            type="number"
            min="1"
            step="1"
            value={String((n() as { weight?: number }).weight ?? 1)}
            onChange={(e) =>
              void app.commands
                .setWeight(n().id, Number(e.currentTarget.value))
                .then(props.onResult)
            }
          />
        )}
      </Match>
      <Match when={props.node.type === 'repeat' && props.node}>
        {(n) => {
          const days = () => scheduleDays((n() as { repeat?: string }).repeat);
          const setDays = (next: Weekday[]) =>
            void app.commands
              .setRepeat(
                n().id,
                next.length === 0 ? null : next.length === 7 ? 'FREQ=DAILY' : weeklyRule(next),
              )
              .then(props.onResult);
          return (
            <fieldset class="chips">
              <legend>{strings.node.days}</legend>
              <For each={WEEK}>
                {(day) => (
                  <Chip
                    label={strings.weekdays[day]}
                    pressed={days().includes(day)}
                    onToggle={() =>
                      setDays(
                        days().includes(day) ? days().filter((d) => d !== day) : [...days(), day],
                      )
                    }
                  />
                )}
              </For>
              <Chip
                label={strings.node.everyDay}
                pressed={days().length === 7}
                onToggle={() => setDays(days().length === 7 ? [] : WEEK)}
              />
            </fieldset>
          );
        }}
      </Match>
      <Match when={props.node.type === 'task' && props.node}>
        {(n) => (
          <div class="row row--end">
            <Field
              label={strings.node.due}
              type="date"
              value={(n() as { due?: string }).due ?? ''}
              onChange={(e) =>
                void app.commands.setDue(n().id, e.currentTarget.value || null).then(props.onResult)
              }
            />
            <Show when={(n() as { due?: string }).due}>
              <Button
                variant="quiet"
                onClick={() => void app.commands.setDue(n().id, null).then(props.onResult)}
              >
                {strings.node.clearDue}
              </Button>
            </Show>
          </div>
        )}
      </Match>
    </Switch>
  );
}

/** Status buttons by type (model C11); "Открыть снова" for closed nodes. */
function StatusButtons(props: {
  node: Node;
  onClose: (s: ClosedStatus) => void;
  onResult: Report;
}) {
  const app = useApp();
  const own = () => (props.node.type === 'link' ? undefined : props.node.status);
  const label = (status: ClosedStatus) => {
    if (status === 'failed') return strings.node.statusFailed;
    if (status === 'dropped') return strings.node.statusDropped;
    return props.node.type === 'note' || props.node.type === 'repeat'
      ? strings.node.statusClose
      : strings.node.statusDone;
  };
  return (
    <Show when={own() && !props.node.removed}>
      <div class="row row--wrap">
        <Show
          when={own() === 'active'}
          fallback={
            <Button onClick={() => void app.commands.reopen(props.node.id).then(props.onResult)}>
              {strings.node.reopen}
            </Button>
          }
        >
          <For each={allowedStatuses(props.node.type)}>
            {(status) => (
              <Button
                variant={status === 'done' ? 'primary' : 'secondary'}
                onClick={() => props.onClose(status)}
              >
                {label(status)}
              </Button>
            )}
          </For>
        </Show>
      </div>
    </Show>
  );
}

function MarkActions(props: { node: Node; onResult: Report }) {
  const app = useApp();
  const [date, setDate] = createSignal(today());
  return (
    <div class="stack">
      <div class="row row--wrap">
        <Button onClick={() => void app.commands.planToday(props.node.id).then(props.onResult)}>
          {strings.node.today}
        </Button>
      </div>
      <div class="row row--end">
        <Field
          label={strings.node.otherDayLabel}
          type="date"
          value={date()}
          onInput={(e) => setDate(e.currentTarget.value)}
        />
        <Button
          onClick={() =>
            void app.commands.markDone(props.node.id, { date: date() }).then(props.onResult)
          }
        >
          {strings.node.otherDay}
        </Button>
      </div>
    </div>
  );
}

function NotesEditor(props: { node: Node }) {
  const app = useApp();
  return (
    <Field
      multiline
      rows={3}
      label={strings.node.notes}
      value={props.node.notes ?? ''}
      onChange={(e) => void app.commands.editNotes(props.node.id, e.currentTarget.value)}
    />
  );
}

function Docs(props: { node: Node }) {
  const app = useApp();
  const docs = () =>
    Object.values(app.store.snapshot().docs).filter((d) => d.node === props.node.id);
  const [editing, setEditing] = createSignal<Id | 'new'>();
  return (
    <section class="stack" aria-labelledby="docs-title">
      <h2 id="docs-title" class="label">
        {strings.node.docs}
      </h2>
      <Show when={docs().length > 0} fallback={<p class="hint">{strings.node.noDocs}</p>}>
        <ul class="plain-list">
          <For each={docs()}>
            {(doc) => (
              <li>
                <button type="button" class="link-button" onClick={() => setEditing(doc.id)}>
                  {doc.title ?? strings.node.untitled}
                </button>{' '}
                <span class="hint">· {strings.node.docKinds[doc.kind] ?? doc.kind}</span>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Show
        when={editing()}
        fallback={<Button onClick={() => setEditing('new')}>{strings.node.newDoc}</Button>}
      >
        {(id) => (
          <DocEditor nodeId={props.node.id} docId={id()} onDone={() => setEditing(undefined)} />
        )}
      </Show>
    </section>
  );
}

function DocEditor(props: { nodeId: Id; docId: Id | 'new'; onDone: () => void }) {
  const app = useApp();
  const existing = () =>
    props.docId === 'new' ? undefined : app.store.snapshot().docs[props.docId];
  const [title, setTitle] = createSignal(existing()?.title ?? '');
  const [kind, setKind] = createSignal<string>(existing()?.kind ?? 'reference');
  const [body, setBody] = createSignal(
    existing() ? (app.store.snapshot().texts[existing()!.hash] ?? '') : '',
  );
  const save = async (event: SubmitEvent) => {
    event.preventDefault();
    const doc = existing();
    if (doc) await app.commands.editDoc(doc.id, { title: title(), body: body() });
    else
      await app.commands.createDoc(props.nodeId, {
        kind: kind() as 'reference',
        title: title(),
        body: body(),
      });
    props.onDone();
  };
  return (
    <form class="stack doc-editor" onSubmit={(e) => void save(e)}>
      <Field
        label={strings.node.docTitle}
        value={title()}
        onInput={(e) => setTitle(e.currentTarget.value)}
      />
      <Show when={!existing()}>
        <SelectField
          label={strings.node.docKind}
          value={kind()}
          onChange={(e) => setKind(e.currentTarget.value)}
        >
          <For each={Object.entries(strings.node.docKinds)}>
            {([value, label]) => <option value={value}>{label}</option>}
          </For>
        </SelectField>
      </Show>
      <Field
        multiline
        rows={8}
        label={strings.node.docBody}
        value={body()}
        onInput={(e) => setBody(e.currentTarget.value)}
      />
      <div class="row">
        <Button type="submit" variant="primary">
          {strings.common.save}
        </Button>
        <Button variant="quiet" onClick={() => props.onDone()}>
          {strings.common.cancel}
        </Button>
      </div>
    </form>
  );
}

/** The node's path: marks and events by date, newest first (TZ §7.5). */
function Timeline(props: { node: Node }) {
  const app = useApp();
  const items = createMemo(() =>
    nodeTimeline(app.store.snapshot(), app.store.events(), props.node.id),
  );
  const title = (id: Id | null | undefined) => titleOf(app.store.snapshot(), id);
  const text = (item: TimelineItem): string => {
    switch (item.kind) {
      case 'created':
        return strings.timeline.created;
      case 'status':
        return item.to === 'active'
          ? strings.timeline.reopened
          : strings.timeline.status(strings.status[item.to], item.reason);
      case 'renamed':
        return strings.timeline.renamed(item.to);
      case 'moved':
        return item.to ? strings.timeline.moved(title(item.to)) : strings.timeline.movedLoose;
      case 'type':
        return strings.timeline.type(strings.types[item.to as NodeType] ?? item.to);
      case 'removed':
        return strings.timeline.removed;
      case 'restored':
        return strings.timeline.restored;
      case 'mark':
        if (item.from) return strings.timeline.markFrom(title(item.from));
        return item.toward
          ? strings.timeline.markToward(item.entries, title(item.toward))
          : strings.timeline.mark(item.entries);
    }
  };
  return (
    <section class="stack" aria-labelledby="timeline-title">
      <h2 id="timeline-title" class="label">
        {strings.node.path}
      </h2>
      <Show when={items().length > 0} fallback={<p class="hint">{strings.node.noPath}</p>}>
        <ol class="timeline">
          <For each={items()}>
            {(item) => (
              <li>
                <span class="timeline__date">{shortDate(item.date)}</span> {text(item)}
              </li>
            )}
          </For>
        </ol>
      </Show>
    </section>
  );
}
