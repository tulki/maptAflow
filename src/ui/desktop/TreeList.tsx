import { createMemo, createSignal, For, Match, onMount, Show, Switch } from 'solid-js';
import type { Id, MaptaEvent, Node } from '../../core/model';
import { withUndo } from '../actions';
import { CheckIcon, RepeatIcon, StarIcon } from '../components/Icons';
import { today, useApp } from '../context';
import { added, indent, outdent, type AddState } from '../goal/inlineAdd';
import { canHoldSteps, flattenTree, isDimmed, rowIcon, rowMeta, type TreeRow } from '../goal/tree';
import { strings } from '../strings';
import { pushToast } from '../toasts';

/**
 * «Список» (docs/design/v2 §5): rows 48px, 32px per level, "+ Добавить шаг"
 * typed in place, done results folded into "Сделано · N".
 */
export function TreeList(props: { goalId: Id; selected: Id; onSelect: (id: Id) => void }) {
  const app = useApp();
  const [unfolded, setUnfolded] = createSignal<ReadonlySet<Id>>(new Set());
  const [adding, setAdding] = createSignal<AddState | null>(null);
  const [draft, setDraft] = createSignal('');

  const rows = createMemo(() => {
    const s = app.store.snapshot();
    const addUnder = new Set<Id>([props.goalId]);
    if (props.selected !== props.goalId && canHoldSteps(s.byId[props.selected])) {
      addUnder.add(props.selected);
    }
    return flattenTree(s, props.goalId, {
      unfolded: unfolded(),
      addUnder,
      inputUnder: adding()?.parent,
    });
  });

  const toggleFold = (parent: Id) => {
    const next = new Set(unfolded());
    if (next.has(parent)) next.delete(parent);
    else next.add(parent);
    setUnfolded(next);
  };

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
      pushToast({ text: result.error.message });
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
    <ul class="card tree" aria-label={strings.list.label}>
      <For each={rows()}>
        {(row) => (
          <Switch>
            <Match when={row.kind === 'node' && row}>
              {(r) => (
                <NodeRowV2
                  id={r().id}
                  goalId={props.goalId}
                  depth={r().depth}
                  selected={r().id === props.selected}
                  onSelect={() => props.onSelect(r().id)}
                />
              )}
            </Match>
            <Match when={row.kind === 'done' && row}>
              {(r) => (
                <li class="tree-row tree-row--done-group" style={depthStyle(r().depth)}>
                  <button
                    type="button"
                    class="tree-row__main"
                    aria-expanded={(r() as Extract<TreeRow, { kind: 'done' }>).open}
                    onClick={() => toggleFold(r().parent)}
                  >
                    <span class="tree-icon tree-icon--done-soft" aria-hidden="true">
                      <CheckIcon size={12} />
                    </span>
                    <span class="tree-row__title">
                      {strings.list.done((r() as Extract<TreeRow, { kind: 'done' }>).ids.length)}
                    </span>
                    <span class="tree-row__meta">
                      {(r() as Extract<TreeRow, { kind: 'done' }>).open
                        ? strings.list.fold
                        : strings.list.unfold}
                    </span>
                  </button>
                </li>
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
                    // The input is re-created after each new step: close only when focus left it.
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

/** Own status for the row's colour; a link has none. */
const statusOf = (node: Node) => (node.type === 'link' ? 'active' : node.status);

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
      <span class="tree-icon tree-icon--open" aria-hidden="true" />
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
      <span id="tree-input-hint" class="visually-hidden">
        {strings.list.inputHint}
      </span>
    </li>
  );
}

function NodeRowV2(props: {
  id: Id;
  goalId: Id;
  depth: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const app = useApp();
  const node = () => app.store.snapshot().byId[props.id] as Node;
  const icon = () => rowIcon(app.store.snapshot(), props.id);
  const meta = () => rowMeta(app.store.snapshot(), props.id, today());

  const toggle = async () => {
    const { id, title } = node();
    if (icon() === 'done') await app.commands.reopen(id);
    else await withUndo(app, strings.toast.done(title), [() => app.commands.close(id, 'done')]);
  };

  return (
    <li
      class="tree-row"
      classList={{
        'tree-row--selected': props.selected,
        'tree-row--dim': isDimmed(app.store.snapshot(), props.id, props.goalId),
        [`tree-row--${node().type}`]: true,
        [`tree-row--${statusOf(node())}`]: true,
      }}
      style={depthStyle(props.depth)}
    >
      <Switch fallback={<span class={`tree-icon tree-icon--${icon()}`} aria-hidden="true" />}>
        <Match when={icon() === 'open' || icon() === 'done'}>
          <button
            type="button"
            class={`tree-icon tree-icon--${icon()} tree-icon--button`}
            aria-label={
              icon() === 'done'
                ? strings.list.unmark(node().title)
                : strings.list.mark(node().title)
            }
            aria-pressed={icon() === 'done'}
            onClick={() => void toggle()}
          >
            <Show when={icon() === 'done'}>
              <CheckIcon size={12} />
            </Show>
          </button>
        </Match>
        <Match when={icon() === 'leading'}>
          <span class="tree-icon tree-icon--leading" aria-hidden="true">
            <StarIcon />
          </span>
        </Match>
        <Match when={icon() === 'repeat'}>
          <span class="tree-icon tree-icon--repeat" aria-hidden="true">
            <RepeatIcon />
          </span>
        </Match>
        <Match when={icon() === 'failed'}>
          <span class="tree-icon tree-icon--failed" aria-hidden="true">
            {strings.icons.failed}
          </span>
        </Match>
      </Switch>
      <button
        type="button"
        class="tree-row__main"
        aria-current={props.selected ? 'true' : undefined}
        onClick={() => props.onSelect()}
      >
        <span class="tree-row__title">{node().title}</span>
        <Show when={meta()}>
          {(m) => (
            <span
              class="tree-row__meta"
              classList={{ 'tree-row__meta--signal': m().tone === 'signal' }}
            >
              {m().text}
            </span>
          )}
        </Show>
      </button>
    </li>
  );
}
