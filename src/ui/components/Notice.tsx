import { For, Show, type JSX } from 'solid-js';
import { strings } from '../strings';

export interface NoticeAction {
  label: string;
  onClick: () => void;
}

/** A quiet message with optional actions and a dismiss button. No colours of alarm. */
export function Notice(props: {
  children: JSX.Element;
  actions?: NoticeAction[];
  onDismiss?: () => void;
}) {
  return (
    <div class="notice" role="status">
      <div class="notice__body">{props.children}</div>
      <div class="notice__actions">
        <For each={props.actions ?? []}>
          {(action) => (
            <button type="button" class="button button--quiet" onClick={() => action.onClick()}>
              {action.label}
            </button>
          )}
        </For>
        <Show when={props.onDismiss}>
          <button
            type="button"
            class="button button--quiet notice__dismiss"
            aria-label={strings.notices.dismiss}
            onClick={() => props.onDismiss?.()}
          >
            ×
          </button>
        </Show>
      </div>
    </div>
  );
}
