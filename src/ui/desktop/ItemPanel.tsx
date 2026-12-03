import { createEffect, createMemo, createSignal, For, Match, Show, Switch } from 'solid-js';
import type { GoalNode, Id, MaptaEvent, Node } from '../../core/model';
import { goalOf } from '../../core/tree';
import { markOnShownDay, withUndo } from '../actions';
import { useApp } from '../context';
import {
  dayEntries,
  dayRowText,
  dayRows,
  daysOf,
  lineText,
  takeBackOf,
  type DayLine,
  type TakeBack,
} from '../days/days';
import { dayWord, isToday, showDay, shownDay } from '../days/dayView';
import { shortDate, weekdayDate } from '../format';
import { goalBadge } from '../goal/badge';
import { hasCounter, kindOf } from '../goal/look';
import { stepTarget } from '../goal/newGoal';
import { Docs } from '../panel/Docs';
import {
  closeActions,
  countsToggle,
  kindOptions,
  stepWeight,
  type KindOption,
} from '../panel/logic';
import { navigate } from '../router';
import { ConfirmSheet } from '../sheets/ConfirmSheet';
import { ReasonSheet } from '../sheets/ReasonSheet';
import { refusalText, strings } from '../strings';
import { pushToast } from '../toasts';

type Open = 'goal' | 'notes' | 'docs' | 'more' | null;
type Sheet =
  | { kind: 'reason'; mode: 'missed' | 'dropped' }
  | { kind: 'confirm'; take: TakeBack & { text: string } };

/** The entry just made with «Отметить»: its line is asked for at once. */
interface Fresh {
  mark: Id;
  entry: Id;
}

/**
 * The right column: the selected goal, result or пункт. Closed until
 * something is selected; ✕ and Esc close it. The main action is «Отметить»,
 * and the node's days are listed under it.
 */
export function ItemPanel(props: { id: Id; onClose: () => void }) {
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
            <div class="item-panel__top">
              {/* In a goal with a counter the checkbox says what it is. */}
              <Show when={!countsToggle(app.store.snapshot(), n().id)} fallback={<span />}>
                <p class="cap">{strings.panel[kindOf(n())]}</p>
              </Show>
              <button
                type="button"
                class="item-panel__close"
                aria-label={strings.panel.close}
                onClick={() => props.onClose()}
              >
                ✕
              </button>
            </div>
            <TitleInput node={n()} />
            <StatusLine node={n()} />
          </div>

          <Show
            when={countsToggle(app.store.snapshot(), n().id)}
            fallback={
              <Show when={kindOptions(app.store.snapshot(), n().id).length > 0}>
                <KindSwitch node={n()} />
              </Show>
            }
          >
            {(toggle) => (
              <CountsBox node={n()} checked={toggle().checked} reason={toggle().reason} />
            )}
          </Show>
          <MarkBox
            node={n()}
            onMissed={() => setSheet({ kind: 'reason', mode: 'missed' })}
            onConfirm={(take) => setSheet({ kind: 'confirm', take })}
          />
          <DaysList node={n()} />

          <div class="card card--list item-panel__list">
            <Show when={n().type === 'goal' && (n() as GoalNode)}>
              {(goal) => (
                <>
                  <button
                    type="button"
                    class="list-row"
                    aria-expanded={open() === 'goal'}
                    onClick={() => toggle('goal')}
                  >
                    {strings.panel.aboutGoal}
                    <span class="list-row__value list-row__value--clip">{goal().criterion}</span>
                  </button>
                  <Show when={open() === 'goal'}>
                    <GoalFields goal={goal()} />
                  </Show>
                </>
              )}
            </Show>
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
            <Show when={n().type === 'leading'}>
              <button
                type="button"
                class="list-row"
                aria-expanded={open() === 'more'}
                onClick={() => toggle('more')}
              >
                {strings.panel.more}
              </button>
              <Show when={open() === 'more'}>
                <Show when={hasCounter(app.store.snapshot(), n().id)}>
                  <WeightLine node={n()} />
                </Show>
                {/* For good: no more going towards it. «Не вышло» of a day is under the main button. */}
                <Show when={closeActions(app.store.snapshot(), n().id).kind === 'result'}>
                  <button
                    type="button"
                    class="quiet-link panel-sub"
                    onClick={() => setSheet({ kind: 'reason', mode: 'dropped' })}
                  >
                    {strings.panel.letGo}
                  </button>
                </Show>
              </Show>
            </Show>
          </div>

          <Footer node={n()} onLetGo={() => setSheet({ kind: 'reason', mode: 'dropped' })} />

          <Switch>
            <Match when={sheet()?.kind === 'reason' && (sheet() as { mode: 'missed' | 'dropped' })}>
              {(s) => (
                <ReasonSheet
                  nodeId={n().id}
                  kind={s().mode}
                  date={shownDay()}
                  dayText={dayWord()}
                  onClose={() => setSheet(null)}
                />
              )}
            </Match>
            <Match
              when={
                sheet()?.kind === 'confirm' && (sheet() as { take: TakeBack & { text: string } })
              }
            >
              {(s) => (
                <ConfirmSheet
                  title={strings.panel.takeBackAsk(s().take.text)}
                  action={strings.panel.takeBackYes}
                  onConfirm={() => void takeBack(app, n(), s().take)}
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
function report(result: { ok: boolean; error?: { code: string; message: string } }) {
  if (!result.ok && result.error) {
    pushToast({ text: refusalText(result.error as Parameters<typeof refusalText>[0]) });
  }
}

/** A closed result or goal says how it ended; a пункт never shows a status. */
function StatusLine(props: { node: Node }) {
  const app = useApp();
  const text = (): string | undefined => {
    const n = props.node;
    if (n.type === 'goal') {
      const badge = goalBadge(app.store.snapshot(), n.id);
      return badge.kind === 'closed' ? strings.panel.status(badge.text, n.reason) : undefined;
    }
    // An old «Готово» is simply counted: nothing more to say.
    if (n.type !== 'leading' || n.status === 'active' || n.status === 'done') return undefined;
    // Let go for good; an older «Не вышло» for good reads the same.
    return strings.panel.status(strings.panel.released, n.reason);
  };
  return (
    <Show when={text()}>
      <p class="item-panel__status">{text()}</p>
    </Show>
  );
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

/**
 * "Пункт / Результат". No question: a new result counts only what happens
 * from now on; the marks before stay effort (SPEC 9).
 */
function KindSwitch(props: { node: Node }) {
  const app = useApp();
  const options = () => kindOptions(app.store.snapshot(), props.node.id);
  const choose = (option: KindOption) => {
    if (option.selected) return;
    void app.commands.setType(props.node.id, option.type).then(report);
  };
  return (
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
            onClick={() => choose(option)}
          >
            {option.label}
            <Show when={option.reason}>
              <span class="visually-hidden">. {option.reason}</span>
            </Show>
          </button>
        )}
      </For>
    </div>
  );
}

/**
 * «Засчитывается в цель»: a пункт or a result in a goal with a counter. No
 * question: a new result counts only what happens from now on (SPEC 9).
 */
function CountsBox(props: { node: Node; checked: boolean; reason: string | undefined }) {
  const app = useApp();
  return (
    <label class="radio counts-box" title={props.reason}>
      <input
        type="checkbox"
        checked={props.checked}
        disabled={props.reason !== undefined}
        onChange={(e) => {
          const box = e.currentTarget;
          void app.commands.setType(props.node.id, box.checked ? 'leading' : 'task').then((r) => {
            report(r);
            if (!r.ok) box.checked = props.checked;
          });
        }}
      />
      {strings.panel.countsToggle}
      <Show when={props.reason}>
        <span class="visually-hidden">. {props.reason}</span>
      </Show>
    </label>
  );
}

/** The share of a result in the goal's counter: «+N». */
function WeightLine(props: { node: Node }) {
  const app = useApp();
  const weight = () => (props.node.type === 'leading' ? (props.node.weight ?? 1) : 1);
  const set = (delta: number) =>
    void app.commands.setWeight(props.node.id, stepWeight(weight(), delta)).then(report);
  return (
    <div class="panel-line">
      <span>{strings.panel.counts}</span>
      <span class="stepper">
        <button
          type="button"
          aria-label={strings.panel.lessWeight}
          disabled={weight() <= 1}
          onClick={() => set(-1)}
        >
          −
        </button>
        <b>+{weight()}</b>
        <button type="button" aria-label={strings.panel.moreWeight} onClick={() => set(1)}>
          +
        </button>
      </span>
    </div>
  );
}

/** «−1»: take back an approach of the day shown, with «Отменить». */
async function takeBack(app: ReturnType<typeof useApp>, node: Node, take: TakeBack) {
  await withUndo(app, strings.toast.takenBack(node.title), [
    () => app.commands.takeBack(take.mark, take.entry),
  ]);
}

/**
 * The panel acts on the day shown (← date →, today by default). «Засчитать
 * сегодня» / «Отметить 2 дек» — filled for today, outlined for another day;
 * then at once the line «что запомнилось» (optional). «×N −1» for that day;
 * under a result «Не вышло сегодня…».
 */
function MarkBox(props: {
  node: Node;
  onMissed: () => void;
  onConfirm: (take: TakeBack & { text: string }) => void;
}) {
  const app = useApp();
  const [fresh, setFresh] = createSignal<Fresh | null>(null);
  // Another node selected: the question was about the old one.
  createEffect(() => {
    void props.node.id;
    setFresh(null);
  });
  const mark = async () => {
    const result = await markOnShownDay(app, props.node.id);
    if (!result.ok) return;
    const added = result.events.find((e: MaptaEvent) => e.type === 'mark.entry.added');
    if (added && added.type === 'mark.entry.added') {
      setFresh({ mark: added.target, entry: added.data.entry.id });
    }
  };
  const save = (value: string) => {
    const f = fresh();
    setFresh(null);
    if (!f || value.trim() === '') return;
    void app.commands.editEntry(f.mark, f.entry, { note: value }).then(report);
  };
  const result = () => props.node.type === 'leading';
  // «×N» counts the tries that happened; a day with only «Не вышло» says so in words.
  const entries = () => dayEntries(app.store.snapshot(), props.node.id, shownDay())?.entries ?? [];
  const count = () => entries().filter((e) => !e.failed).length;
  const minus = () => {
    const take = takeBackOf(app.store.snapshot(), props.node.id, shownDay());
    if (!take) return;
    if (take.text !== undefined) props.onConfirm({ ...take, text: take.text });
    else void takeBack(app, props.node, take);
  };
  return (
    <div class="mark-box">
      <button
        type="button"
        class="pill pill--panel"
        classList={{ 'pill--accent': isToday(), 'pill--outline': !isToday() }}
        onClick={() => void mark()}
      >
        {result() ? strings.panel.countOn(dayWord()) : strings.panel.markOn(dayWord())}
      </button>
      <Show when={entries().length > 0}>
        <p class="mark-box__day">
          <Show
            when={count() > 0}
            fallback={<span class="mark-box__missed-day">{strings.look.missedDay}</span>}
          >
            <span class="mark-box__times">{strings.look.times(count())}</span>
          </Show>
          <button
            type="button"
            class="quiet-link mark-box__minus"
            aria-label={strings.panel.takeBackLabel(dayWord())}
            onClick={minus}
          >
            −1
          </button>
        </p>
      </Show>
      <Show when={fresh()}>
        <NoteInput
          label={strings.panel.note}
          placeholder={strings.panel.notePlaceholder}
          value=""
          onDone={save}
        />
      </Show>
      <Show when={result()}>
        <button type="button" class="quiet-link mark-box__missed" onClick={() => props.onMissed()}>
          {strings.panel.missedOn(dayWord())}
        </button>
      </Show>
    </div>
  );
}

/** One line of text: Enter or leaving the field saves, Esc drops the change. */
function NoteInput(props: {
  label: string;
  placeholder?: string;
  value: string;
  onDone: (value: string) => void;
}) {
  let done = false;
  const finish = (value: string) => {
    if (done) return;
    done = true;
    props.onDone(value);
  };
  return (
    <input
      ref={(el) => queueMicrotask(() => el.focus())}
      class="text-input text-input--plain mark-box__note"
      aria-label={props.label}
      placeholder={props.placeholder}
      value={props.value}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          finish(e.currentTarget.value);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          finish(props.value);
        }
      }}
      onBlur={(e) => finish(e.currentTarget.value)}
    />
  );
}

/**
 * The node's days, newest first: one row a day — «3 дек · ×N» for its own
 * approaches (×N only when N > 1) and the names of the пункты below whose
 * approaches say nothing, «Растяжка ×2, Длинные по субботам». Under it every
 * own approach, one line each — an empty one pale «без записи…» — and of the
 * пункты below only the lines that say something. A click on a date shows
 * that day; a click on a line edits that very approach (never a new one).
 */
function DaysList(props: { node: Node }) {
  const app = useApp();
  const days = createMemo(() =>
    dayRows(daysOf(app.store.snapshot(), props.node.id, app.store.events())),
  );
  const [editing, setEditing] = createSignal<string | null>(null);
  const save = (line: DayLine, value: string) => {
    setEditing(null);
    if (!line.mark || !line.entry || (line.text ?? '') === value.trim()) return;
    // «Не вышло» keeps a reason.
    if (line.kind === 'missed' && value.trim() === '') return;
    void app.commands.editEntry(line.mark, line.entry, { note: value }).then(report);
  };
  return (
    <section class="days" aria-labelledby="panel-days">
      <h3 id="panel-days" class="cap">
        {strings.panel.days}
      </h3>
      <Show when={days().length > 0} fallback={<p class="hint">{strings.panel.noDays}</p>}>
        <ol class="days__list">
          <For each={days()}>
            {(day) => (
              <li class="days__day">
                <button
                  type="button"
                  class="days__date"
                  aria-label={strings.panel.dayLabel(weekdayDate(day.date))}
                  onClick={() => showDay(day.date)}
                >
                  {shortDate(day.date)}
                  {dayRowText(day)}
                </button>
                <Show when={day.lines.length > 0}>
                  <ul class="days__lines">
                    <For each={day.lines}>
                      {(line) => (
                        <li class="days__line" classList={{ [`days__line--${line.kind}`]: true }}>
                          <Show
                            when={line.kind !== 'released'}
                            fallback={
                              <p class="days__line-body">
                                <LineContent line={line} />
                              </p>
                            }
                          >
                            <Show
                              when={line.entry !== undefined && editing() === line.entry}
                              fallback={
                                <button
                                  type="button"
                                  class="days__line-body days__line-button"
                                  onClick={() => setEditing(line.entry ?? null)}
                                >
                                  <LineContent line={line} />
                                  <span class="visually-hidden">{strings.panel.lineEdit}</span>
                                </button>
                              }
                            >
                              <NoteInput
                                label={strings.panel.note}
                                placeholder={strings.panel.notePlaceholder}
                                value={line.text ?? ''}
                                onDone={(value) => save(line, value)}
                              />
                            </Show>
                          </Show>
                        </li>
                      )}
                    </For>
                  </ul>
                </Show>
              </li>
            )}
          </For>
        </ol>
      </Show>
    </section>
  );
}

/** The пункт (when it is not the node itself) and what the line says. */
function LineContent(props: { line: DayLine }) {
  return (
    <>
      <Show when={!props.line.own}>
        <span class="days__item">
          {props.line.removed ? strings.panel.removed(props.line.title) : props.line.title}
        </span>
      </Show>
      <Show
        when={lineText(props.line)}
        fallback={<span class="days__text days__text--empty">{strings.panel.noLine}</span>}
      >
        {(text) => <span class="days__text">{text()}</span>}
      </Show>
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

function Footer(props: { node: Node; onLetGo: () => void }) {
  const app = useApp();
  const actions = () => closeActions(app.store.snapshot(), props.node.id);
  const closeDone = () => {
    const { id, title } = props.node;
    void withUndo(app, strings.toast.closed(title), [() => app.commands.close(id, 'done')]).then(
      () => {
        app.notices.dismissKind('closedAlong');
      },
    );
  };
  const reopen = () => {
    const { id, title } = props.node;
    void app.commands.reopen(id).then((r) => {
      if (r.ok) pushToast({ text: strings.toast.reopened(title) });
      else report(r);
    });
  };
  const remove = () => {
    const { id, parent } = props.node;
    const goal = goalOf(app.store.snapshot(), id);
    void app.commands.remove(id).then((r) => {
      if (!r.ok) return report(r);
      app.notices.push({ kind: 'removed', node: id });
      navigate(goal ? { name: 'goal', id: goal.id } : { name: 'node', id: parent ?? id }, {
        replace: true,
      });
    });
  };
  const notReached = () => {
    const goal = props.node as GoalNode;
    return hasCounter(app.store.snapshot(), goal.id)
      ? strings.panel.notReached(app.store.progress(goal.id), goal.target)
      : strings.panel.notReachedNoCounter;
  };
  return (
    <div class="item-panel__foot">
      <Switch>
        <Match when={actions().kind === 'goal' && (actions() as { blocked: boolean })}>
          {(a) => (
            <>
              <button
                type="button"
                class="pill pill--outline pill--panel"
                disabled={a().blocked}
                aria-describedby={a().blocked ? 'panel-not-reached' : undefined}
                onClick={closeDone}
              >
                {strings.panel.goalDone}
              </button>
              <Show when={a().blocked}>
                <p id="panel-not-reached" class="item-panel__status">
                  {notReached()}
                </p>
              </Show>
              <button type="button" class="quiet-link" onClick={() => props.onLetGo()}>
                {strings.panel.goalLetGo}
              </button>
            </>
          )}
        </Match>
        <Match when={actions().kind === 'reopen'}>
          <button type="button" class="pill pill--outline pill--panel" onClick={reopen}>
            {strings.panel.reopen}
          </button>
        </Match>
      </Switch>
      <Show when={props.node.type !== 'goal' && !props.node.removed}>
        <div class="item-panel__quiet">
          <button type="button" class="quiet-link" onClick={remove}>
            {strings.panel.remove}
          </button>
        </div>
      </Show>
    </div>
  );
}
