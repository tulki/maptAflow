import { createEffect, createSignal, For, Match, Show, Switch } from 'solid-js';
import type { ClosedStatus, GoalNode, Id, Node, Weekday } from '../../core/model';
import { allowedStatuses, needsCountConfirmation } from '../../core/rules';
import { weeklyRule } from '../../core/todo';
import { goalOf } from '../../core/tree';
import { withUndo } from '../actions';
import { today, useApp } from '../context';
import { scheduleDays } from '../describe';
import { goalBadge } from '../goal/badge';
import { branchDays } from '../goal/tree';
import { stepTarget } from '../goal/newGoal';
import { Docs } from '../panel/Docs';
import { doneAction, stepWeight, typeOptions, type EditableType } from '../panel/logic';
import { Timeline } from '../panel/Timeline';
import { navigate } from '../router';
import { CloseSheet } from '../sheets/CloseSheet';
import { CountSheet } from '../sheets/CountSheet';
import { strings } from '../strings';
import { pushToast } from '../toasts';
import { liveMark } from '../today/logic';
import { MarkSheet } from '../today/MarkSheet';

const WEEK: Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

type Open = 'notes' | 'docs' | 'path' | null;
type Sheet =
  | { kind: 'mark' }
  | { kind: 'close'; initial?: ClosedStatus }
  | { kind: 'count'; type: EditableType };

/**
 * Right column (docs/design/v2 §5): the selected item, or the goal itself.
 * The same as the item sheet on the phone.
 */
export function ItemPanel(props: { id: Id }) {
  const app = useApp();
  const node = () => app.store.snapshot().byId[props.id] as Node | undefined;
  const [open, setOpen] = createSignal<Open>(null);
  const [sheet, setSheet] = createSignal<Sheet | null>(null);
  const toggle = (what: Exclude<Open, null>) => setOpen(open() === what ? null : what);

  return (
    <Show when={node()}>
      {(n) => (
        <aside class="item-panel" aria-label={strings.panel.label(n().title)}>
          <div>
            <p class="cap">{n().type === 'goal' ? strings.panel.goal : strings.panel.item}</p>
            <TitleInput node={n()} />
            <Show
              when={
                n().type !== 'link' &&
                n().type !== 'goal' &&
                (n() as { status: string }).status !== 'active'
              }
            >
              <p class="item-panel__status">
                {strings.panel.status(
                  strings.status[(n() as { status: 'done' | 'failed' | 'dropped' }).status],
                  (n() as { reason?: string }).reason,
                )}
              </p>
            </Show>
            {/* A goal says what the map, the header and the sidebar say (ui/goal/badge.ts). */}
            <Show when={n().type === 'goal' && goalBadge(app.store.snapshot(), n().id).text}>
              {(text) => (
                <p class="item-panel__status">
                  {strings.panel.status(text(), (n() as { reason?: string }).reason)}
                </p>
              )}
            </Show>
          </div>

          <Show
            when={n().type === 'goal'}
            fallback={
              <ItemFields
                node={n()}
                onCount={(type) => setSheet({ kind: 'count', type })}
                onMark={() => setSheet({ kind: 'mark' })}
              />
            }
          >
            <GoalFields goal={n() as GoalNode} />
          </Show>

          <div class="card card--list item-panel__list">
            <button
              type="button"
              class="list-row"
              aria-expanded={open() === 'notes'}
              onClick={() => toggle('notes')}
            >
              {strings.panel.notes}
              <span class="list-row__value list-row__value--clip">
                {n().notes?.split('\n')[0] || strings.panel.notesEmpty}
              </span>
            </button>
            <Show when={open() === 'notes'}>
              <NotesField node={n()} />
            </Show>
            <button
              type="button"
              class="list-row"
              aria-expanded={open() === 'docs'}
              onClick={() => toggle('docs')}
            >
              {strings.panel.docs}
              <span class="list-row__value">
                {Object.values(app.store.snapshot().docs).filter((d) => d.node === n().id).length}
              </span>
            </button>
            <Show when={open() === 'docs'}>
              <Docs node={n()} />
            </Show>
            <button
              type="button"
              class="list-row"
              aria-expanded={open() === 'path'}
              onClick={() => toggle('path')}
            >
              {strings.panel.path}
              <span class="list-row__value">
                {strings.panel.pathDays(branchDays(app.store.snapshot(), n().id))}
              </span>
            </button>
            <Show when={open() === 'path'}>
              <Timeline node={n()} />
            </Show>
          </div>

          <Footer node={n()} onSheet={(initial) => setSheet({ kind: 'close', initial })} />

          <Switch>
            <Match when={sheet()?.kind === 'mark'}>
              <MarkSheet
                nodeId={n().id}
                date={today()}
                onClose={() => setSheet(null)}
                onCloseItem={() => setSheet({ kind: 'close' })}
              />
            </Match>
            <Match when={sheet()?.kind === 'close' && (sheet() as { initial?: ClosedStatus })}>
              {(s) => (
                <CloseSheet
                  nodeId={n().id}
                  initial={s().initial}
                  onCancel={() => setSheet(null)}
                  onDone={() => setSheet(null)}
                />
              )}
            </Match>
            <Match when={sheet()?.kind === 'count' && (sheet() as { type: EditableType })}>
              {(s) => (
                <CountSheet
                  nodeId={n().id}
                  onConfirm={() => {
                    void app.commands.setType(n().id, s().type).then(report);
                    setSheet(null);
                  }}
                  onClose={() => setSheet(null)}
                />
              )}
            </Match>
          </Switch>
        </aside>
      )}
    </Show>
  );
}

/** Refusals of the rules go to a plashka. */
function report(result: { ok: boolean; error?: { message: string } }) {
  if (!result.ok && result.error) pushToast({ text: result.error.message });
}

/**
 * The title of the panel. At rest: at most three lines, then "…", the full
 * title in the tooltip. A click (or Enter on it) turns it into a field that
 * grows with the text; Enter saves, Esc puts it back.
 */
function TitleInput(props: { node: Node }) {
  const app = useApp();
  const [editing, setEditing] = createSignal(false);
  const save = (value: string) => {
    if (value.trim() !== '' && value.trim() !== props.node.title) {
      void app.commands.rename(props.node.id, value).then(report);
    }
  };
  let field: HTMLTextAreaElement | undefined;
  const grow = () => {
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  };
  createEffect(() => {
    if (!editing() || !field) return;
    field.value = props.node.title;
    grow();
    field.focus();
    field.select();
  });
  return (
    <Show
      when={editing()}
      fallback={
        <button
          type="button"
          class="item-panel__title item-panel__title--view"
          title={props.node.title}
          aria-label={strings.panel.rename(props.node.title)}
          onClick={() => setEditing(true)}
        >
          <span class="item-panel__title-text">{props.node.title}</span>
        </button>
      }
    >
      <textarea
        ref={field}
        class="item-panel__title"
        rows={1}
        aria-label={strings.panel.title}
        onInput={grow}
        onKeyDown={(e) => {
          // One line of text: Enter saves.
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          }
          if (e.key === 'Escape') {
            e.currentTarget.value = props.node.title;
            e.currentTarget.blur();
          }
        }}
        onBlur={(e) => {
          save(e.currentTarget.value.replace(/\s*\n\s*/g, ' '));
          setEditing(false);
        }}
      />
    </Show>
  );
}

function ItemFields(props: {
  node: Node;
  onCount: (type: EditableType) => void;
  onMark: () => void;
}) {
  const app = useApp();
  const options = () => typeOptions(app.store.snapshot(), props.node.id);
  const choose = (type: EditableType) => {
    if (type === props.node.type) return;
    if (needsCountConfirmation(app.store.snapshot(), props.node.id, type)) props.onCount(type);
    else void app.commands.setType(props.node.id, type).then(report);
  };
  const planned = () => liveMark(app.store.snapshot(), props.node.id, today()) !== undefined;
  const plan = () => {
    const { id, title } = props.node;
    void withUndo(app, strings.toast.planned(title), [() => app.commands.planToday(id)]);
  };
  return (
    <>
      <div class="segmented segmented--panel" role="radiogroup" aria-label={strings.panel.kind}>
        <For each={options()}>
          {(option) => (
            <button
              type="button"
              role="radio"
              class="segmented__item"
              aria-checked={option.selected}
              disabled={option.reason !== undefined}
              title={option.reason}
              onClick={() => choose(option.type)}
            >
              {option.label}
              <Show when={option.reason}>
                <span class="visually-hidden">. {option.reason}</span>
              </Show>
            </button>
          )}
        </For>
      </div>

      <Switch>
        <Match when={props.node.type === 'leading' && (props.node as { weight?: number })}>
          {(n) => (
            <div class="panel-line">
              <span>{strings.panel.counts}</span>
              <span class="stepper">
                <button
                  type="button"
                  aria-label={strings.panel.lessWeight}
                  disabled={(n().weight ?? 1) <= 1}
                  onClick={() =>
                    void app.commands
                      .setWeight(props.node.id, stepWeight(n().weight, -1))
                      .then(report)
                  }
                >
                  −
                </button>
                <b>+{n().weight ?? 1}</b>
                <button
                  type="button"
                  aria-label={strings.panel.moreWeight}
                  onClick={() =>
                    void app.commands
                      .setWeight(props.node.id, stepWeight(n().weight, 1))
                      .then(report)
                  }
                >
                  +
                </button>
              </span>
            </div>
          )}
        </Match>
        <Match when={props.node.type === 'repeat' && (props.node as { repeat?: string })}>
          {(n) => {
            const days = () => scheduleDays(n().repeat);
            const setDays = (next: Weekday[]) =>
              void app.commands
                .setRepeat(
                  props.node.id,
                  next.length === 0 ? null : next.length === 7 ? 'FREQ=DAILY' : weeklyRule(next),
                )
                .then(report);
            return (
              <fieldset class="day-chips">
                <legend class="panel-label">{strings.panel.days}</legend>
                <For each={WEEK}>
                  {(day) => (
                    <button
                      type="button"
                      class="day-chip"
                      aria-pressed={days().includes(day)}
                      onClick={() =>
                        setDays(
                          days().includes(day) ? days().filter((d) => d !== day) : [...days(), day],
                        )
                      }
                    >
                      {strings.weekdays[day]}
                    </button>
                  )}
                </For>
              </fieldset>
            );
          }}
        </Match>
        <Match when={props.node.type === 'task' && (props.node as { due?: string })}>
          {(n) => (
            <label class="panel-line">
              <span>{strings.panel.due}</span>
              <span class="panel-line__end">
                <input
                  type="date"
                  class="date-input"
                  value={n().due ?? ''}
                  onChange={(e) =>
                    void app.commands
                      .setDue(props.node.id, e.currentTarget.value || null)
                      .then(report)
                  }
                />
              </span>
            </label>
          )}
        </Match>
      </Switch>

      <div class="panel-actions">
        <button type="button" class="soft-button" disabled={planned()} onClick={plan}>
          {planned() ? strings.panel.planned : strings.panel.today}
        </button>
        <button type="button" class="soft-button" onClick={() => props.onMark()}>
          {strings.panel.markDay}
        </button>
      </div>
    </>
  );
}

function GoalFields(props: { goal: GoalNode }) {
  const app = useApp();
  const edit = (changes: { criterion?: string; target?: number; why?: string }) =>
    void app.commands.editGoal(props.goal.id, changes).then(report);
  return (
    <div class="goal-fields">
      <label class="field-v2">
        <span class="panel-label">{strings.panel.criterion}</span>
        <input
          class="text-input text-input--plain"
          value={props.goal.criterion}
          onChange={(e) => edit({ criterion: e.currentTarget.value })}
        />
      </label>
      <div class="panel-line">
        <span>{strings.panel.target}</span>
        <span class="stepper">
          <button
            type="button"
            aria-label={strings.newGoal.less}
            disabled={props.goal.target <= 1}
            onClick={() => edit({ target: stepTarget(props.goal.target, -1) })}
          >
            −
          </button>
          <b>{props.goal.target}</b>
          <button
            type="button"
            aria-label={strings.newGoal.more}
            onClick={() => edit({ target: stepTarget(props.goal.target, 1) })}
          >
            +
          </button>
        </span>
      </div>
      <label class="field-v2">
        <span class="panel-label">{strings.panel.why}</span>
        <textarea
          class="text-input text-input--plain"
          rows={3}
          value={props.goal.why ?? ''}
          onChange={(e) => edit({ why: e.currentTarget.value })}
        />
      </label>
    </div>
  );
}

function NotesField(props: { node: Node }) {
  const app = useApp();
  return (
    <textarea
      class="text-input text-input--plain panel-sub"
      rows={4}
      aria-label={strings.panel.notes}
      value={props.node.notes ?? ''}
      onChange={(e) => void app.commands.editNotes(props.node.id, e.currentTarget.value)}
    />
  );
}

function Footer(props: { node: Node; onSheet: (initial?: ClosedStatus) => void }) {
  const app = useApp();
  const action = () => doneAction(app.store.snapshot(), props.node.id);
  const closeNow = () => {
    const { id, title } = props.node;
    void withUndo(app, strings.toast.closed(title), [() => app.commands.close(id, 'done')]);
  };
  const reopen = () => {
    const { id, title } = props.node;
    void app.commands.reopen(id).then((r) => {
      if (r.ok) pushToast({ text: strings.toast.reopened(title) });
      else report(r);
    });
  };
  const hide = () => {
    const { id, parent } = props.node;
    const goal = goalOf(app.store.snapshot(), id);
    void app.commands.remove(id).then((r) => {
      if (!r.ok) return report(r);
      app.notices.push({ kind: 'removed', node: id });
      navigate({ name: 'node', id: parent ?? goal?.id ?? id }, { replace: true });
    });
  };
  return (
    <div class="item-panel__foot">
      <Switch>
        <Match when={action().kind !== 'reopen' && action().kind !== 'none'}>
          <button
            type="button"
            class="pill pill--accent pill--panel"
            disabled={action().kind === 'blocked'}
            aria-describedby={action().kind === 'blocked' ? 'panel-not-reached' : undefined}
            onClick={() => (action().kind === 'close' ? closeNow() : props.onSheet('done'))}
          >
            {(action() as { label: string }).label}
          </button>
          <Show when={action().kind === 'blocked' && (props.node as GoalNode)}>
            {(goal) => (
              <p id="panel-not-reached" class="item-panel__status">
                {strings.panel.notReached(app.store.progress(goal().id), goal().target)}
              </p>
            )}
          </Show>
          <button
            type="button"
            class="quiet-link"
            onClick={() =>
              props.onSheet(
                allowedStatuses(props.node.type).includes('failed') ? 'failed' : 'dropped',
              )
            }
          >
            {props.node.type === 'goal' ? strings.panel.closeGoalOther : strings.panel.closeOther}
          </button>
        </Match>
        <Match when={action().kind === 'reopen'}>
          <button type="button" class="pill pill--outline pill--panel" onClick={reopen}>
            {strings.panel.reopen}
          </button>
        </Match>
      </Switch>
      <Show when={props.node.type !== 'goal' && !props.node.removed}>
        <button type="button" class="quiet-link" onClick={hide}>
          {strings.panel.remove}
        </button>
      </Show>
    </div>
  );
}
