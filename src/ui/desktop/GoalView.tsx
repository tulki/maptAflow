import { createMemo, For, Show, createSignal, lazy } from 'solid-js';
import type { GoalNode, Id } from '../../core/model';
import { planImport, previewLines } from '../ai/aiImport';
import { goalText } from '../ai/aiText';
import { addFromAnswer } from '../actions';
import { today, useApp } from '../context';
import { dayMark } from '../days/days';
import { shownDay } from '../days/dayView';
import { navigate } from '../router';
import { strings } from '../strings';
import { goalBadge } from '../goal/badge';
import { metaOf } from '../goal/look';
import { pushToast } from '../toasts';
import { DayBar } from './DayBar';
/** The map and PixiJS load only when a map is opened. */
const MapView = lazy(() => import('../map/MapView').then((m) => ({ default: m.MapView })));
import { TreeList } from './TreeList';

export type GoalViewName = 'list' | 'map' | 'ai';
const VIEWS: GoalViewName[] = ['list', 'map', 'ai'];

/** Chosen view; the same for every goal during the visit. */
const [view, setView] = createSignal<GoalViewName>('list');

/** Open a view from outside, e.g. a `#/map/<id>` link. */
export { setView as showGoalView };

const select = (id: Id) => navigate({ name: 'node', id }, { replace: true });
const deselect = (goalId: Id) => navigate({ name: 'goal', id: goalId }, { replace: true });

/** "Список · Карта · Для ИИ". */
function Tabs() {
  return (
    <div class="tabs" role="tablist" aria-label={strings.goal.views}>
      <For each={VIEWS}>
        {(name) => (
          <button
            type="button"
            role="tab"
            id={`tab-${name}`}
            class="tabs__tab"
            aria-selected={view() === name}
            aria-controls="goal-view-panel"
            onClick={() => setView(name)}
          >
            {strings.goal.viewNames[name]}
          </button>
        )}
      </For>
    </div>
  );
}

/**
 * The middle column: goal title (a click selects the goal), "зачем" and
 * criterion, the view switch, the counter when the goal counts, the date of
 * day view, then the chosen view.
 */
export function GoalView(props: { goal: GoalNode; selected?: Id }) {
  return (
    <Show
      when={view() !== 'map'}
      fallback={<MapLayoutView goal={props.goal} selected={props.selected} />}
    >
      <PageView goal={props.goal} selected={props.selected} />
    </Show>
  );
}

function PageView(props: { goal: GoalNode; selected?: Id }) {
  const app = useApp();
  const counter = () => {
    const b = goalBadge(app.store.snapshot(), props.goal.id, app.store.progress(props.goal.id));
    return b.kind === 'counter' ? b : undefined;
  };
  const subtitle = () =>
    strings.goal.subtitle(props.goal.why?.split('\n')[0], props.goal.criterion);
  const mark = () => dayMark(app.store.snapshot(), props.goal.id, shownDay());
  const day = () => {
    const m = mark();
    return m ? metaOf(app.store.snapshot(), props.goal.id, m) : undefined;
  };
  return (
    <main class="goal-view">
      <header class="goal-view__head">
        <div>
          <div class="goal-view__title-row">
            <h1 class="goal-view__title">
              <button
                type="button"
                class="goal-view__title-button"
                classList={{
                  'goal-view__title-button--selected': props.selected === props.goal.id,
                  'goal-view__title-button--day': mark() !== undefined,
                }}
                aria-label={strings.goal.select(props.goal.title)}
                aria-current={props.selected === props.goal.id ? 'true' : undefined}
                onClick={() => select(props.goal.id)}
              >
                {props.goal.title}
              </button>
            </h1>
            {/* The same as a click on the title: the goal's panel with its actions. */}
            <button
              type="button"
              class="icon-button goal-view__actions"
              aria-label={strings.goal.actions(props.goal.title)}
              aria-expanded={props.selected === props.goal.id}
              onClick={() => select(props.goal.id)}
            >
              <span aria-hidden="true">⋯</span>
            </button>
          </div>
          <Show when={day()}>{(m) => <p class="goal-view__day">{m().text}</p>}</Show>
          <Show when={subtitle()}>
            <p class="goal-view__sub">{subtitle()}</p>
          </Show>
        </div>
        <Tabs />
      </header>

      <ClosedGoal goal={props.goal} />

      <Show when={view() === 'list' && counter()}>
        {(b) => (
          <div class="goal-view__progress">
            <span class="goal-view__count">
              {strings.goal.counter(b().points)}
              <span class="goal-view__of">{strings.goal.of(b().target)}</span>
            </span>
            <span class="bar bar--wide" aria-hidden="true">
              <span class="bar__fill" style={{ width: `${Math.round(b().ratio * 100)}%` }} />
            </span>
          </div>
        )}
      </Show>

      <section id="goal-view-panel" role="tabpanel" aria-labelledby={`tab-${view()}`}>
        <Show when={view() === 'list'} fallback={<AiView goal={props.goal} />}>
          <DayBar />
          <TreeList goalId={props.goal.id} selected={props.selected} onSelect={select} />
        </Show>
      </section>
    </main>
  );
}

/** «Карта»: a slim bar over a canvas filling the column. */
function MapLayoutView(props: { goal: GoalNode; selected?: Id }) {
  let crumbs!: HTMLDivElement;
  return (
    <main class="goal-view goal-view--map">
      <header class="map-bar">
        <h1 class="visually-hidden">{props.goal.title}</h1>
        {/* The map puts its breadcrumbs here. */}
        <div ref={crumbs} class="map-bar__crumbs" />
        <DayBar />
        <Tabs />
      </header>
      <Show when={props.goal.status !== 'active'}>
        <div class="map-bar__closed">
          <ClosedGoal goal={props.goal} />
        </div>
      </Show>
      <section
        id="goal-view-panel"
        class="map-bar__panel"
        role="tabpanel"
        aria-labelledby="tab-map"
      >
        <MapView
          crumbsHost={crumbs}
          goalId={props.goal.id}
          selected={props.selected}
          onSelect={select}
          onDeselect={() => deselect(props.goal.id)}
        />
      </section>
    </main>
  );
}

/**
 * «Для ИИ»: the goal as text and «Скопировать»; «Вставить ответ» takes an
 * AI's answer back — a field, the preview of what will be added, «Добавить».
 * An open goal only: adding into a closed one would reopen it.
 */
function AiView(props: { goal: GoalNode }) {
  const app = useApp();
  const text = createMemo(() => goalText(app.store.snapshot(), props.goal.id, today()));
  const [answer, setAnswer] = createSignal<string | null>(null);
  const plan = createMemo(() => {
    const a = answer();
    return a === null || a.trim() === ''
      ? undefined
      : planImport(app.store.snapshot(), props.goal.id, a);
  });
  const copy = () => {
    const done = () => pushToast({ text: strings.toast.copied });
    const failed = () => pushToast({ text: strings.toast.copyFailed });
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text()).then(done, failed);
  };
  const add = () => {
    const p = plan();
    if (!p || p.add.length === 0) return;
    setAnswer(null);
    void addFromAnswer(app, p);
  };
  return (
    <div class="ai-view">
      <div class="ai-view__head">
        <p class="ai-view__hint">{strings.ai.hint}</p>
        <Show when={answer() === null}>
          <div class="ai-view__actions">
            <button type="button" class="pill pill--accent" onClick={copy}>
              {strings.ai.copy}
            </button>
            <Show when={props.goal.status === 'active'}>
              <button type="button" class="pill pill--outline" onClick={() => setAnswer('')}>
                {strings.ai.paste}
              </button>
            </Show>
          </div>
        </Show>
      </div>
      <Show
        when={answer() !== null}
        fallback={
          <pre class="ai-view__text" tabindex="0" aria-label={strings.ai.title}>
            {text()}
          </pre>
        }
      >
        <label class="field-v2">
          <span class="panel-label">{strings.ai.answer}</span>
          <textarea
            ref={(el) => queueMicrotask(() => el.focus())}
            class="text-input ai-view__answer"
            rows={10}
            placeholder={strings.ai.answerHint}
            value={answer() ?? ''}
            onInput={(e) => setAnswer(e.currentTarget.value)}
          />
        </label>
        <Show when={plan()}>
          {(p) => (
            <ul class="ai-view__preview" role="status">
              <For each={previewLines(app.store.snapshot(), p())}>{(line) => <li>{line}</li>}</For>
            </ul>
          )}
        </Show>
        <div class="ai-view__actions">
          <button
            type="button"
            class="pill pill--accent"
            disabled={(plan()?.add.length ?? 0) === 0}
            onClick={add}
          >
            {strings.ai.add}
          </button>
          <button type="button" class="pill pill--outline" onClick={() => setAnswer(null)}>
            {strings.ai.cancel}
          </button>
        </div>
      </Show>
    </div>
  );
}

/** A closed goal: its tree as usual, above it "Пройдено · 1 декабря" with "Открыть снова". */
function ClosedGoal(props: { goal: GoalNode }) {
  const app = useApp();
  const badge = () => goalBadge(app.store.snapshot(), props.goal.id);
  const reopen = () => {
    const { id, title } = props.goal;
    void app.commands.reopen(id).then((r) => {
      pushToast({ text: r.ok ? strings.toast.reopened(title) : r.error.message });
    });
  };
  return (
    <Show when={badge().kind === 'closed' && badge()}>
      {(b) => (
        <p class="goal-closed" role="status">
          <span>{b().text}</span>
          <button type="button" class="goal-closed__reopen" onClick={reopen}>
            {strings.goal.reopen}
          </button>
        </p>
      )}
    </Show>
  );
}
