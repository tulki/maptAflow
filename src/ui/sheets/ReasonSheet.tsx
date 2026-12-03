import { createSignal, onMount, Show } from 'solid-js';
import type { Id, LocalDate } from '../../core/model';
import { withUndo } from '../actions';
import { Sheet, type CloseSheet as Close } from '../components/Sheet';
import { useApp } from '../context';
import { refusalText, strings } from '../strings';

/**
 * One line of reason, required. `missed` — «Не вышло» of a result on one day
 * (`date`): an approach marked `failed`, +0, the node stays open. `dropped` —
 * «Отпустить» a result or a goal for good (model D4).
 */
export function ReasonSheet(props: {
  nodeId: Id;
  kind: 'missed' | 'dropped';
  /** The day of `missed`; its words («сегодня», «2 дек»). */
  date?: LocalDate;
  dayText?: string;
  onClose: () => void;
}) {
  const app = useApp();
  const node = () => app.store.snapshot().byId[props.nodeId];
  const [reason, setReason] = createSignal('');
  const [error, setError] = createSignal<string>();
  let input!: HTMLInputElement;
  onMount(() => input.focus());

  const missed = () => props.kind === 'missed';
  const title = () => {
    const n = node();
    if (!n) return '';
    if (missed()) return strings.reasonSheet.missedTitle(props.dayText ?? '', n.title);
    return n.type === 'goal'
      ? strings.reasonSheet.letGoTitle(n.title)
      : strings.reasonSheet.letGoResultTitle(n.title);
  };

  const submit = async (close: Close) => {
    const n = node();
    if (!n) return;
    if (reason().trim() === '') {
      setError(strings.reasonSheet.reason);
      input.focus();
      return;
    }
    const [id, why] = [props.nodeId, reason()];
    const date = props.date;
    const result = missed()
      ? await withUndo(app, strings.toast.missed(n.title), [
          () =>
            app.commands.markMissed(
              id,
              date === undefined ? { reason: why } : { date, reason: why },
            ),
        ])
      : await withUndo(app, strings.toast.closed(n.title), [
          () => app.commands.close(id, 'dropped', why),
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
            {title()}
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
              {missed() ? strings.reasonSheet.missedHint : strings.reasonSheet.reasonHint}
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
              {missed() ? strings.reasonSheet.missedSubmit : strings.reasonSheet.letGoSubmit}
            </button>
          </div>
        </form>
      )}
    </Sheet>
  );
}
