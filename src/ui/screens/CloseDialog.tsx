import { createSignal, For, onMount, Show } from 'solid-js';
import type { ClosedStatus, Id } from '../../core/model';
import { hasLeading } from '../../core/progress';
import { allowedStatuses } from '../../core/rules';
import { openLeadingInside } from '../../core/state';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { useApp } from '../context';
import { strings } from '../strings';

/**
 * Closing window (TZ §7.6): status allowed for the type, reason for failed and
 * dropped, warning about open leading inside, goal "done" only when reached.
 */
export function CloseDialog(props: { nodeId: Id; initial?: ClosedStatus; onClose: () => void }) {
  const app = useApp();
  let dialog!: HTMLDialogElement;
  const node = () => app.store.snapshot().byId[props.nodeId];
  const statuses = () => {
    const n = node();
    return n ? allowedStatuses(n.type) : [];
  };
  const [status, setStatus] = createSignal<ClosedStatus>(props.initial ?? statuses()[0] ?? 'done');
  const [reason, setReason] = createSignal('');
  const [error, setError] = createSignal<string>();

  const needsReason = () => status() === 'failed' || status() === 'dropped';
  const openLeading = () => openLeadingInside(app.store.snapshot(), props.nodeId).length;
  const goalBlocked = () => {
    const n = node();
    if (n?.type !== 'goal') return false;
    const s = app.store.snapshot();
    return hasLeading(s, n.id) && app.store.progress(n.id) < n.target;
  };
  const statusLabel = (s: ClosedStatus) => {
    const type = node()?.type;
    return s === 'done' && (type === 'note' || type === 'repeat')
      ? strings.closeDialog.closeLabel
      : strings.closeDialog.labels[s];
  };

  onMount(() => {
    if (goalBlocked() && status() === 'done')
      setStatus(statuses().find((s) => s !== 'done') ?? 'failed');
    dialog.showModal();
  });

  const close = () => {
    dialog.close();
    props.onClose();
  };

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const result = await app.commands.close(props.nodeId, status(), reason());
    if (result.ok) close();
    else setError(result.error.message);
  };

  return (
    <dialog ref={dialog} class="dialog" aria-labelledby="close-title" onCancel={close}>
      <form class="stack" onSubmit={(e) => void submit(e)}>
        <h2 id="close-title">{strings.closeDialog.title(node()?.title ?? '')}</h2>
        <fieldset class="stack">
          <legend>{strings.closeDialog.status}</legend>
          <For each={statuses()}>
            {(s) => (
              <label class="radio">
                <input
                  type="radio"
                  name="status"
                  value={s}
                  checked={status() === s}
                  disabled={s === 'done' && goalBlocked()}
                  onChange={() => setStatus(s)}
                />
                {statusLabel(s)}
              </label>
            )}
          </For>
        </fieldset>
        <Show when={goalBlocked()}>
          <p class="hint">
            {strings.closeDialog.goalNotReached(
              app.store.progress(props.nodeId),
              (node() as { target?: number } | undefined)?.target ?? 0,
            )}
          </p>
        </Show>
        <Show when={needsReason()}>
          <Field
            multiline
            label={strings.closeDialog.reason}
            hint={strings.closeDialog.reasonHint}
            value={reason()}
            required
            rows={2}
            onInput={(e) => setReason(e.currentTarget.value)}
          />
        </Show>
        <Show when={openLeading() > 0}>
          <p class="hint">{strings.closeDialog.leadingWarning(openLeading())}</p>
        </Show>
        <Show when={error()}>
          <p class="field__error" role="alert">
            {error()}
          </p>
        </Show>
        <p class="hint">{strings.closeDialog.footer}</p>
        <div class="row">
          <Button type="submit" variant="primary">
            {strings.closeDialog.submit}
          </Button>
          <Button variant="quiet" onClick={close}>
            {strings.common.cancel}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
