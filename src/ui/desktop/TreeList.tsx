import { createMemo, createSignal, For, Match, onMount, Show, Switch } from 'solid-js';
import type { Id, MaptaEvent } from '../../core/model';
import { markOnShownDay } from '../actions';
import { Glyph } from '../components/Icons';
import { useApp } from '../context';
import { dayMark } from '../days/days';
import { dayWord, shownDay } from '../days/dayView';
import { added, indent, outdent, type AddState } from '../goal/inlineAdd';
import { faceOf, glyphOf, glyphWords, kindOf, metaOf, missedWords } from '../goal/look';
import { canHoldSteps, flattenTree } from '../goal/tree';
import { refusalText, strings } from '../strings';
import { pushToast } from '../toasts';

/**
 * «Список»: rows with depth, "+ Добавить пункт" typed in place. A click on a
 * row's glyph marks it today; a click on its title selects it.
 */
export function TreeList(props: { goalId: Id; selected?: Id; onSelect: (id: Id) => void }) {
  const app = useApp();
  const [adding, setAdding] = createSignal<AddState | null>(null);
  const [draft, setDraft] = createSignal('');

  const rows = createMemo(() => {
    const s = app.store.snapshot();
    const addUnder = new Set<Id>([props.goalId]);
    const sel = props.selected;
    if (sel && sel !== props.goalId && canHoldSteps(s.byId[sel])) addUnder.add(sel);
    return flattenTree(s, props.goalId, { addUnder, inputUnder: adding()?.parent });
  });

  const startAdding = (parent: Id) => {
    setDraft('');
    setAdding({ parent });
  };

  const submit = async () => {
    const state = adding();
    const title = draft().trim();
    if (!state) return;
    if (title === '') {
      setAdding(null);
      return;
    }
    const result = await app.commands.createNode({ parent: state.parent, title, type: 'task' });
    if (!result.ok) {
      pushToast({ text: refusalText(result.error) });
      return;
    }
    const created = result.events.find((e: MaptaEvent) => e.type === 'node.created');
    setDraft('');
    if (created) setAdding(added(state, created.target));
  };

  const onKey = (e: KeyboardEvent) => {
    const state = adding();
    if (!state) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      void submit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setAdding(null);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const s = app.store.snapshot();
      const next = e.shiftKey ? outdent(s, props.goalId, state) : indent(s, state);
      if (next) setAdding(next);
      else pushToast({ text: strings.list.cantNest });
    }
  };

  return (
    <ul class="tree" aria-label={strings.list.label}>
      <For each={rows()}>
        {(row) => (
          <Switch>
            <Match when={row.kind === 'node' && row}>
              {(r) => (
                <NodeRow
                  id={r().id}
                  depth={r().depth}
                  selected={r().id === props.selected}
                  onSelect={() => props.onSelect(r().id)}
                />
              )}
            </Match>
            <Match when={row.kind === 'add' && row}>
              {(r) => (
                <li class="tree-row tree-row--add" style={depthStyle(r().depth)}>
                  <button
                    type="button"
                    class="tree-row__main"
                    aria-label={strings.list.addLabel(
                      app.store.snapshot().byId[r().parent]?.title ?? '',
                    )}
                    onClick={() => startAdding(r().parent)}
                  >
                    {strings.list.add}
                  </button>
                </li>
              )}
            </Match>
            <Match when={row.kind === 'input' && row}>
              {(r) => (
                <AddInput
                  depth={r().depth}
                  value={draft()}
                  onInput={setDraft}
                  onKeyDown={onKey}
                  onBlur={() => {
                    // The input is re-created after each new пункт: close only when focus left it.
                    setTimeout(() => {
                      const focused = document.activeElement;
                      const stillTyping = focused?.classList.contains('tree-row__input') ?? false;
                      if (!stillTyping && draft().trim() === '') setAdding(null);
                    });
                  }}
                />
              )}
            </Match>
          </Switch>
        )}
      </For>
    </ul>
  );
}

const depthStyle = (depth: number) => ({ '--depth': String(depth) });

function AddInput(props: {
  depth: number;
  value: string;
  onInput: (value: string) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  onBlur: () => void;
}) {
  let input!: HTMLInputElement;
  onMount(() => input.focus());
  return (
    <li class="tree-row tree-row--input" style={depthStyle(props.depth)}>
      <span class="tree-icon" aria-hidden="true">
        <Glyph shape="circle" state="open" />
      </span>
      <input
        ref={input}
        class="tree-row__input"
        aria-label={strings.list.inputLabel}
        aria-describedby="tree-input-hint"
        value={props.value}
        onInput={(e) => props.onInput(e.currentTarget.value)}
        onKeyDown={(e) => props.onKeyDown(e)}
        onBlur={() => props.onBlur()}
      />
      {/* Seen while the input has focus; read by screen readers always. */}
      <span id="tree-input-hint" class="tree-row__hint">
        {strings.list.inputHint}
      </span>
    </li>
  );
}

function NodeRow(props: { id: Id; depth: number; selected: boolean; onSelect: () => void }) {
  const app = useApp();
  const node = () => app.store.snapshot().byId[props.id];
  const day = () => {
    return dayMark(app.store.snapshot(), props.id, shownDay());
  };
  const glyph = () => {
    const n = node();
    return n ? glyphOf(n, day()) : undefined;
  };
  const meta = () => metaOf(app.store.snapshot(), props.id, day());
  // A day with only «Не вышло»: the words in sienna, no number, no indigo title.
  const missed = () => missedWords(day());

  return (
    <Show when={node()}>
      {(n) => (
        <li
          class="tree-row"
          classList={{
            'tree-row--selected': props.selected,
            'tree-row--day': day() !== undefined && !day()!.missed,
            [`tree-row--${kindOf(n())}`]: true,
            [`tree-row--face-${faceOf(n())}`]: true,
          }}
          style={depthStyle(props.depth)}
        >
          <button
            type="button"
            class="tree-icon tree-icon--button"
            aria-label={
              n().type === 'leading'
                ? strings.list.count(n().title, dayWord())
                : strings.list.mark(n().title, dayWord())
            }
            onClick={() => void markOnShownDay(app, props.id)}
          >
            <Glyph shape={glyph()!.shape} state={glyph()!.state} />
            <Show when={glyphWords(glyph()!)}>
              {(words) => <span class="visually-hidden">{words()}</span>}
            </Show>
          </button>
          <button
            type="button"
            class="tree-row__main"
            aria-current={props.selected ? 'true' : undefined}
            onClick={() => props.onSelect()}
          >
            <span class="tree-row__title">{n().title}</span>
            <Show when={missed() || meta()}>
              <span class="tree-row__metas">
                <Show when={missed()}>
                  {(words) => <span class="tree-row__meta tree-row__meta--signal">{words()}</span>}
                </Show>
                <Show when={meta()}>
                  {(m) => (
                    <span
                      class="tree-row__meta"
                      classList={{
                        'tree-row__meta--signal': m().tone === 'signal',
                        'tree-row__meta--accent': m().tone === 'accent',
                      }}
                    >
                      {m().text}
                    </span>
                  )}
                </Show>
              </span>
            </Show>
          </button>
        </li>
      )}
    </Show>
  );
}
