import { createMemo, createSignal, For, Show } from 'solid-js';
import type { Id, LocalDate, MaptaEvent } from '../../core/model';
import { withUndo } from '../actions';
import { SearchIcon } from '../components/Icons';
import { Sheet } from '../components/Sheet';
import { useApp } from '../context';
import { strings } from '../strings';
import { searchItems, suggestions, type Found } from './search';

/**
 * «Добавить на сегодня» (docs/design/v2 §4): search items of every goal and
 * plan one for today, or create a step in the root of a chosen goal.
 */
export function AddSheet(props: { date: LocalDate; onClose: () => void }) {
  const app = useApp();
  const [query, setQuery] = createSignal('');
  const goals = () => app.store.goals().filter((g) => g.status === 'active');
  const [goal, setGoal] = createSignal<Id | undefined>(goals()[0]?.id);
  const typed = () => query().trim();
  const results = createMemo(() =>
    typed() === ''
      ? suggestions(app.store.snapshot(), props.date)
      : searchItems(app.store.snapshot(), typed(), props.date),
  );

  const plan = (item: Found) =>
    void withUndo(app, strings.toast.planned(item.title), [() => app.commands.planToday(item.id)]);

  const create = async (close: () => void) => {
    const parent = goal();
    const title = typed();
    if (!parent || title === '') return;
    const created = (events: MaptaEvent[]) =>
      events.find((e) => e.type === 'node.created')?.target as Id;
    const result = await withUndo(app, strings.toast.created(title), [
      () => app.commands.createNode({ parent, title, type: 'task' }),
      (earlier) => app.commands.planToday(created(earlier)),
    ]);
    if (result.ok) close();
  };

  return (
    <Sheet labelledBy="add-title" onClose={() => props.onClose()}>
      {(close) => (
        <>
          <h2 id="add-title" class="sheet__title">
            {strings.addSheet.title}
          </h2>
          <label class="search-field">
            <SearchIcon />
            <span class="visually-hidden">{strings.addSheet.search}</span>
            <input
              type="text"
              inputmode="search"
              autocomplete="off"
              value={query()}
              placeholder={strings.addSheet.search}
              enterkeyhint="done"
              onInput={(e) => setQuery(e.currentTarget.value)}
            />
          </label>

          <Show when={results().length > 0 || typed() !== ''}>
            <section class="sheet__section" aria-labelledby="add-found">
              <h3 id="add-found" class="cap">
                {typed() === '' ? strings.addSheet.next : strings.addSheet.found}
              </h3>
              <Show
                when={results().length > 0}
                fallback={<p class="sheet__hint">{strings.addSheet.nothing}</p>}
              >
                <ul class="card card--padded">
                  <For each={results()}>
                    {(item) => (
                      <li class="found">
                        <span class="check__circle check__circle--small" aria-hidden="true" />
                        <span class="found__text">
                          <span class="found__title">{item.title}</span>
                          <span class="found__path">{item.path.join(' › ')}</span>
                        </span>
                        <Show
                          when={!item.planned}
                          fallback={<span class="found__planned">{strings.addSheet.planned}</span>}
                        >
                          <button
                            type="button"
                            class="text-button"
                            aria-label={strings.addSheet.planLabel(item.title)}
                            onClick={() => plan(item)}
                          >
                            {strings.addSheet.plan}
                          </button>
                        </Show>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
            </section>
          </Show>

          <Show when={typed() !== ''}>
            <section class="card card--box" aria-labelledby="add-new">
              <h3 id="add-new" class="cap">
                {strings.addSheet.create}
              </h3>
              <p class="add-new__title">{strings.addSheet.newTitle(typed())}</p>
              <div>
                <p class="sheet__label" id="add-goal">
                  {strings.addSheet.toGoal}
                </p>
                <div class="chip-row" role="radiogroup" aria-labelledby="add-goal">
                  <For each={goals()}>
                    {(g) => (
                      <button
                        type="button"
                        role="radio"
                        class="goal-chip"
                        aria-checked={goal() === g.id}
                        onClick={() => setGoal(g.id)}
                      >
                        {g.title}
                      </button>
                    )}
                  </For>
                </div>
              </div>
              <p class="sheet__hint">{strings.addSheet.createHint}</p>
            </section>
            <div class="sheet__footer">
              <button
                type="button"
                class="pill pill--accent"
                disabled={!goal()}
                onClick={() => void create(close)}
              >
                {strings.addSheet.submit}
              </button>
            </div>
          </Show>
        </>
      )}
    </Sheet>
  );
}
