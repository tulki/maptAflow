import { splitProps, type JSX } from 'solid-js';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet';

export interface ButtonProps extends JSX.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

/** A real `<button>` with a touch target of at least 44px. */
export function Button(props: ButtonProps) {
  const [own, rest] = splitProps(props, ['variant', 'class', 'type']);
  return (
    <button
      type={own.type ?? 'button'}
      class={`button button--${own.variant ?? 'secondary'} ${own.class ?? ''}`}
      {...rest}
    />
  );
}

/** A link that looks like a button. */
export function LinkButton(
  props: JSX.AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: ButtonVariant },
) {
  const [own, rest] = splitProps(props, ['variant', 'class']);
  return <a class={`button button--${own.variant ?? 'secondary'} ${own.class ?? ''}`} {...rest} />;
}
