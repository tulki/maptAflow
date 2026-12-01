import { Show } from 'solid-js';

export interface ChipProps {
  label: string;
  pressed: boolean;
  onToggle: () => void;
  disabled?: boolean;
  /** Why it is disabled, shown on hover and read by screen readers. */
  reason?: string;
}

/** A toggle chip: weekday, type, option. */
export function Chip(props: ChipProps) {
  return (
    <button
      type="button"
      class="chip"
      classList={{ 'chip--on': props.pressed }}
      aria-pressed={props.pressed}
      disabled={props.disabled}
      title={props.reason}
      onClick={() => props.onToggle()}
    >
      {props.label}
      <Show when={props.disabled && props.reason}>
        <span class="visually-hidden">. {props.reason}</span>
      </Show>
    </button>
  );
}
