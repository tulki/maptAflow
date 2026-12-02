import { createSignal, onMount, Show } from 'solid-js';
import type { Id } from '../../core/model';
import { withUndo } from '../actions';
import { Sheet, type CloseSheet as Close } from '../components/Sheet';
import { useApp } from '../context';
import { refusalText, strings } from '../strings';

/**
 * «Не вышло» of a result and «Отпустить» of a goal: one line of reason, then
 * the node is closed (`failed` / `dropped`, model D4).
 */
export function ReasonSheet(props: {
  nodeId: Id;
  status: 'failed' | 'dropped';
  onClose: () => void;
}) {
  const app = useApp();
  const node = () => app.store.snapshot().byId[props.nodeId];
  const [reason, setReason] = createSignal('');
  const [error, setError] = createSignal<string>();
  let input!: HTMLInputElement;
  onMount(() => input.focus());

  const failed = () => props.status === 'failed';

  const submit = async (close: Close) => {
    const n = node();
    if (!n) return;
    if (reason().trim() === '') {
      setError(strings.reasonSheet.reason);
      input.focus();
      return;
    }
    const [id, status, why] = [props.nodeId, props.status, reason()];
    const result = await withUndo(app, strings.toast.closed(n.title), [
      () => app.commands.close(id, status, why),
    ]);
    if (!result.ok) {
      setError(refusalText(result.error));
      return;
    }
    app.notices.dismissKind('closedAlong');
    app.notices.dismissKind('leadingNotCounted');
    close();
  };

  return (
    <Sheet labelledBy="reason-title" size="auto" onClose={() => props.onClose()}>
      {(close) => (
        <form
          class="sheet__form"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(close);
          }}
        >
          <h2 id="reason-title" class="sheet__title">
            {failed()
              ? strings.reasonSheet.failedTitle(node()?.title ?? '')
              : strings.reasonSheet.letGoTitle(node()?.title ?? '')}
          </h2>
          <div class="field-v2">
            <label class="field-v2__label" for="reason-input">
              {strings.reasonSheet.reason}
            </label>
            <input
              ref={input}
              id="reason-input"
              class="text-input text-input--strong"
              required
              aria-describedby="reason-hint"
              aria-invalid={error() !== undefined}
              value={reason()}
              onInput={(e) => {
                setReason(e.currentTarget.value);
                setError(undefined);
              }}
            />
            <p id="reason-hint" class="sheet__hint">
              {strings.reasonSheet.reasonHint}
            </p>
          </div>
          <Show when={error() && error() !== strings.reasonSheet.reason}>
            <p class="sheet__error" role="alert">
              {error()}
            </p>
          </Show>
          <div class="sheet__footer sheet__footer--split">
            <button type="button" class="pill pill--outline" onClick={close}>
              {strings.reasonSheet.cancel}
            </button>
            <button type="submit" class="pill pill--ink">
              {failed() ? strings.reasonSheet.failedSubmit : strings.reasonSheet.letGoSubmit}
            </button>
          </div>
        </form>
      )}
    </Sheet>
  );
}
