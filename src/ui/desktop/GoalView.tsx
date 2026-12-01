import { For, Show, createSignal, lazy } from 'solid-js';
import type { GoalNode, Id } from '../../core/model';
import { nextStep } from '../../core/todo';
import { today, useApp } from '../context';
import { navigate } from '../router';
import { strings } from '../strings';
import { goalBadge } from '../goal/badge';
import { pushToast } from '../toasts';
/** The map and PixiJS load only when a map is opened. */
const MapView = lazy(() => import('../map/MapView').then((m) => ({ default: m.MapView })));
import { TreeList } from './TreeList';

export type GoalViewName = 'list' | 'map' | 'history' | 'ai';
const VIEWS: GoalViewName[] = ['list', 'map', 'history', 'ai'];

/** Chosen view; the same for every goal during the visit. */
const [view, setView] = createSignal<GoalViewName>('list');

/** Open a view from outside, e.g. the phone menu's "Открыть карту". */
export { setView as showGoalView };

/** "Список · Карта · История · Для ИИ". */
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
 * The middle column (docs/design/v2 §5): goal title, "зачем" and criterion,
 * the view switch, the counter and "Дальше: …", then the chosen view.
 */
export function GoalView(props: { goal: GoalNode; selected: Id }) {
  const app = useApp();
  const counter = () => {
    const b = goalBadge(app.store.snapshot(), props.goal.id, app.store.progress(props.goal.id));
    return b.kind === 'counter' ? b : undefined;
  };
  const next = () => nextStep(app.store.snapshot(), props.goal.id, today());
  const subtitle = () =>
    strings.goal.subtitle(props.goal.why?.split('\n')[0], props.goal.criterion);

  return (
    <Show
      when={view() !== 'map'}
      fallback={<MapLayoutView goal={props.goal} selected={props.selected} />}
    >
      <main class="goal-view">
        <header class="goal-view__head">
          <div>
            <h1 class="goal-view__title">{props.goal.title}</h1>
            <Show when={subtitle()}>
              <p class="goal-view__sub">{subtitle()}</p>
            </Show>
          </div>
          <Tabs />
        </header>

        <ClosedGoal goal={props.goal} />

        <div class="goal-view__progress">
          <Show when={counter()}>
            {(b) => (
              <>
                <span class="goal-view__count">
                  {strings.goal.counter(b().points)}
                  <span class="goal-view__of">{strings.goal.of(b().target)}</span>
                </span>
                <span class="bar bar--wide" aria-hidden="true">
                  <span class="bar__fill" style={{ width: `${Math.round(b().ratio * 100)}%` }} />
                </span>
              </>
            )}
          </Show>
          <Show when={next()} fallback={<span class="goal-view__next">{strings.goal.noNext}</span>}>
            {(id) => (
              <span class="goal-view__next">
                {strings.goal.next}{' '}
                <button
                  type="button"
                  class="goal-view__next-link"
                  onClick={() => navigate({ name: 'node', id: id() }, { replace: true })}
                >
                  {app.store.snapshot().byId[id()]?.title}
                </button>
              </span>
            )}
          </Show>
        </div>

        <section id="goal-view-panel" role="tabpanel" aria-labelledby={`tab-${view()}`}>
          <Show
            when={view() === 'list'}
            fallback={
              <p class="goal-view__soon">{strings.goal.soon(strings.goal.viewNames[view()])}</p>
            }
          >
            <TreeList
              goalId={props.goal.id}
              selected={props.selected}
              onSelect={(id) => navigate({ name: 'node', id }, { replace: true })}
            />
          </Show>
        </section>
      </main>
    </Show>
  );
}

/** «Карта»: a slim bar over a canvas filling the column (docs/design/v2 screens/desktop-map.png). */
function MapLayoutView(props: { goal: GoalNode; selected: Id }) {
  const app = useApp();
  const counter = () => {
    const b = goalBadge(app.store.snapshot(), props.goal.id, app.store.progress(props.goal.id));
    return b.kind === 'counter' ? b : undefined;
  };
  let crumbs!: HTMLDivElement;
  return (
    <main class="goal-view goal-view--map">
      <header class="map-bar">
        <h1 class="visually-hidden">{props.goal.title}</h1>
        {/* The map puts its breadcrumbs here. */}
        <div ref={crumbs} class="map-bar__crumbs" />
        <Show when={counter()}>{(b) => <span class="map-bar__count">{b().text}</span>}</Show>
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
          onSelect={(id) => navigate({ name: 'node', id }, { replace: true })}
        />
      </section>
    </main>
  );
}

/**
 * A closed goal (docs/design/v2.1): its tree is drawn as usual; above it a quiet
 * plaque "Пройдено · 1 декабря" with "Открыть снова".
 */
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
