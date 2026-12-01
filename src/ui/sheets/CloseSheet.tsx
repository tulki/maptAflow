import { createSignal, For, Show } from 'solid-js';
import type { ClosedStatus, Id } from '../../core/model';
import { withUndo } from '../actions';
import { Sheet, type CloseSheet as Close } from '../components/Sheet';
import { useApp } from '../context';
import { strings } from '../strings';
import { closeOptions, firstOption, leadingLost, needsReason, openInside } from './close';

/**
 * Closing (docs/design/v2 §4): "Сделано / Не получилось / Передумал" (a goal:
 * "Отпустить"), "Почему?" for the last two, what is still open inside with
 * "Оставить ↑". Replaces the old closing window.
 */
export function CloseSheet(props: {
  nodeId: Id;
  initial?: ClosedStatus;
  onCancel: () => void;
  onDone: () => void;
}) {
  const app = useApp();
  const node = () => app.store.snapshot().byId[props.nodeId];
  const options = () => closeOptions(app.store.snapshot(), props.nodeId);
  const startWith = () => {
    const wanted = options().find((o) => o.status === props.initial && !o.disabled);
    return wanted?.status ?? firstOption(options()) ?? 'done';
  };
  const [status, setStatus] = createSignal<ClosedStatus>(startWith());
  const [reason, setReason] = createSignal('');
  const [kept, setKept] = createSignal<ReadonlySet<Id>>(new Set());
  const [error, setError] = createSignal<string>();
  const inside = () => openInside(app.store.snapshot(), props.nodeId);
  const lost = () => leadingLost(app.store.snapshot(), props.nodeId, kept());
  let done = false;

  const toggleKeep = (id: Id) => {
    const next = new Set(kept());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setKept(next);
  };

  const submit = async (close: Close) => {
    const n = node();
    if (!n) return;
    if (needsReason(status()) && reason().trim() === '') {
      setError(strings.closeSheet.reason);
      return;
    }
    const parent = n.parent;
    // A kept item takes its branch with it: lift only the topmost kept ones.
    const lift = inside()
      .map((i) => i.id)
      .filter((id) => kept().has(id) && !hasKeptAncestor(id));
    const [id, outcome, why] = [props.nodeId, status(), reason()];
    const steps = [
      ...(parent ? lift.map((child) => () => app.commands.move(child, parent)) : []),
      () => app.commands.close(id, outcome, why),
    ];
    const result = await withUndo(app, strings.toast.closed(n.title), steps);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    // What closed along was shown here; the plashka has "Отменить".
    app.notices.dismissKind('closedAlong');
    app.notices.dismissKind('leadingNotCounted');
    done = true;
    close();
  };

  const hasKeptAncestor = (id: Id): boolean => {
    let parent = app.store.snapshot().byId[id]?.parent ?? null;
    while (parent && parent !== props.nodeId) {
      if (kept().has(parent)) return true;
      parent = app.store.snapshot().byId[parent]?.parent ?? null;
    }
    return false;
  };

  return (
    <Sheet
      labelledBy="close-title"
      size="auto"
      onClose={() => (done ? props.onDone() : props.onCancel())}
    >
      {(close) => (
        <form
          class="sheet__form"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(close);
          }}
        >
          <h2 id="close-title" class="sheet__title">
            {strings.closeSheet.title(node()?.title ?? '')}
          </h2>
          <div class="segmented" role="radiogroup" aria-label={strings.closeSheet.status}>
            <For each={options()}>
              {(option) => (
                <button
                  type="button"
                  role="radio"
                  class={`segmented__item segmented__item--${option.status}`}
                  aria-checked={status() === option.status}
                  disabled={option.disabled}
                  onClick={() => {
                    setStatus(option.status);
                    setError(undefined);
                  }}
                >
                  {option.label}
                </button>
              )}
            </For>
          </div>

          <Show when={needsReason(status())}>
            <div class="field-v2">
              <label class="field-v2__label" for="close-reason">
                {strings.closeSheet.reason}
              </label>
              <textarea
                id="close-reason"
                class="text-input text-input--strong"
                rows={2}
                required
                aria-describedby="close-reason-hint"
                aria-invalid={error() !== undefined}
                value={reason()}
                onInput={(e) => {
                  setReason(e.currentTarget.value);
                  setError(undefined);
                }}
              />
              <p id="close-reason-hint" class="sheet__hint">
                {strings.closeSheet.reasonHint}
              </p>
            </div>
          </Show>

          <Show when={inside().length > 0}>
            <section class="card card--inside" aria-labelledby="close-inside">
              <h3 id="close-inside" class="cap">
                {strings.closeSheet.openInside(inside().length)}
              </h3>
              <ul class="inside-list">
                <For each={inside()}>
                  {(item) => (
                    <li class="inside-row">
                      <span class="inside-row__title">
                        {item.title}
                        <Show when={item.type !== 'task'}>
                          <span class="inside-row__type">{strings.types[item.type]}</span>
                        </Show>
                      </span>
                      <Show
                        when={item.canKeep && !hasKeptAncestor(item.id)}
                        fallback={
                          <span class="inside-row__note">
                            {hasKeptAncestor(item.id)
                              ? strings.closeSheet.kept
                              : strings.closeSheet.closesAlong}
                          </span>
                        }
                      >
                        <button
                          type="button"
                          class="keep-button"
                          aria-pressed={kept().has(item.id)}
                          aria-label={strings.closeSheet.keepLabel(item.title)}
                          onClick={() => toggleKeep(item.id)}
                        >
                          {kept().has(item.id) ? strings.closeSheet.kept : strings.closeSheet.keep}
                        </button>
                      </Show>
                    </li>
                  )}
                </For>
              </ul>
            </section>
          </Show>

          <Show when={lost() > 0}>
            <p class="sheet__hint">{strings.closeSheet.leadingWarning(lost())}</p>
          </Show>

          <Show when={error() && error() !== strings.closeSheet.reason}>
            <p class="sheet__error" role="alert">
              {error()}
            </p>
          </Show>

          <div class="sheet__footer sheet__footer--split">
            <button type="button" class="pill pill--outline" onClick={close}>
              {strings.closeSheet.cancel}
            </button>
            <button type="submit" class="pill pill--ink">
              {strings.closeSheet.submit}
            </button>
          </div>
        </form>
      )}
    </Sheet>
  );
}
