import { For, onCleanup, onMount, Show } from 'solid-js';
import type { Notice } from '../../app';
import { useApp } from '../context';
import { titleOf } from '../describe';
import { noticeText } from '../noticeText';
import { strings } from '../strings';
import { dismissToast, TOAST_MS, toasts, type ToastAction } from '../toasts';

/**
 * Plashki at the bottom (docs/design/v2 §2): live 4 seconds, each with an
 * action. With `notices`, the app's notices are shown the same way.
 */
export function Toasts(props: { notices?: boolean }) {
  const app = useApp();
  // Пункты have no status on screen: what "closed along" with a result is not told.
  const notices = () =>
    props.notices ? app.notices.list().filter((n) => n.kind !== 'closedAlong') : [];
  return (
    <section class="toasts" aria-label={strings.notices.label} aria-live="polite">
      <For each={notices()}>{(notice) => <NoticeToast notice={notice} />}</For>
      <For each={toasts()}>
        {(toast) => (
          <ToastView
            text={toast.text}
            action={toast.action}
            onDismiss={() => dismissToast(toast.id)}
          />
        )}
      </For>
    </section>
  );
}

function NoticeToast(props: { notice: Notice }) {
  const app = useApp();
  const dismiss = () => app.notices.dismiss(props.notice.id);
  const text = () => noticeText(props.notice, (id) => titleOf(app.store.snapshot(), id));
  const action = (): ToastAction | undefined => {
    const n = props.notice;
    if (n.kind === 'removed') {
      return { label: strings.notices.undo, run: () => void app.commands.restore(n.node) };
    }
    if (n.kind === 'saveFailed') return { label: strings.notices.retry, run: app.retrySave };
    return undefined;
  };
  return (
    <ToastView
      text={text()}
      action={action()}
      // A failed save stays until it is written.
      persistent={props.notice.kind === 'saveFailed'}
      onDismiss={dismiss}
    />
  );
}

function ToastView(props: {
  text: string;
  action?: ToastAction;
  persistent?: boolean;
  onDismiss: () => void;
}) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  onMount(() => {
    if (!props.persistent) timer = setTimeout(() => props.onDismiss(), TOAST_MS);
  });
  onCleanup(() => clearTimeout(timer));
  return (
    <div class="toast" role="status">
      <span class="toast__text">{props.text}</span>
      <Show when={props.action}>
        {(action) => (
          <button
            type="button"
            class="toast__action"
            onClick={() => {
              void action().run();
              if (!props.persistent) props.onDismiss();
            }}
          >
            {action().label}
          </button>
        )}
      </Show>
    </div>
  );
}
