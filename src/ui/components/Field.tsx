import { createUniqueId, Show, splitProps, type JSX } from 'solid-js';

interface FieldBase {
  label: string;
  hint?: string;
  error?: string;
}

export type FieldProps = FieldBase &
  (
    | ({ multiline?: false } & JSX.InputHTMLAttributes<HTMLInputElement>)
    | ({ multiline: true } & JSX.TextareaHTMLAttributes<HTMLTextAreaElement>)
  );

/** A labelled input or textarea with an optional hint and error. */
export function Field(props: FieldProps) {
  const id = createUniqueId();
  const [own, rest] = splitProps(props, ['label', 'hint', 'error', 'multiline']);
  const describedBy = () =>
    [own.hint ? `${id}-hint` : '', own.error ? `${id}-error` : ''].filter(Boolean).join(' ') ||
    undefined;
  return (
    <div class="field">
      <label class="field__label" for={id}>
        {own.label}
      </label>
      <Show
        when={own.multiline}
        fallback={
          <input
            id={id}
            class="field__control"
            aria-describedby={describedBy()}
            aria-invalid={own.error ? true : undefined}
            {...(rest as JSX.InputHTMLAttributes<HTMLInputElement>)}
          />
        }
      >
        <textarea
          id={id}
          class="field__control field__control--multiline"
          aria-describedby={describedBy()}
          aria-invalid={own.error ? true : undefined}
          {...(rest as JSX.TextareaHTMLAttributes<HTMLTextAreaElement>)}
        />
      </Show>
      <Show when={own.hint}>
        <p id={`${id}-hint`} class="field__hint">
          {own.hint}
        </p>
      </Show>
      <Show when={own.error}>
        <p id={`${id}-error`} class="field__error" role="alert">
          {own.error}
        </p>
      </Show>
    </div>
  );
}

/** A labelled `<select>`. */
export function SelectField(
  props: { label: string; children: JSX.Element } & JSX.SelectHTMLAttributes<HTMLSelectElement>,
) {
  const id = createUniqueId();
  const [own, rest] = splitProps(props, ['label', 'children']);
  return (
    <div class="field">
      <label class="field__label" for={id}>
        {own.label}
      </label>
      <select id={id} class="field__control" {...rest}>
        {own.children}
      </select>
    </div>
  );
}
