import { Show, type JSX } from 'solid-js';
import type { EffectiveState, Node } from '../../core/model';
import { strings } from '../strings';

export interface NodeRowProps {
  node: Node;
  state: EffectiveState;
  depth?: number;
  href?: string;
  /** Short facts after the title: weight, schedule, due. */
  meta?: string;
  current?: boolean;
  children?: JSX.Element;
}

/** One node in a list: status icon (never colour alone), title, type and facts. */
export function NodeRow(props: NodeRowProps) {
  const label = () => `${strings.types[props.node.type]} · ${strings.status[props.state]}`;
  const body = () => (
    <>
      <span class="node-row__icon" aria-hidden="true">
        {strings.icons[props.state]}
      </span>
      <span class="node-row__title">{props.node.title}</span>
      <span class="node-row__meta">
        {strings.types[props.node.type]}
        <Show when={props.meta}> · {props.meta}</Show>
      </span>
      <span class="visually-hidden">, {label()}</span>
    </>
  );
  return (
    <li
      class={`node-row node-row--${props.node.type} node-row--${props.state}`}
      style={{ '--depth': String(props.depth ?? 0) }}
    >
      <Show when={props.href} fallback={<span class="node-row__main">{body()}</span>}>
        <a
          class="node-row__main"
          href={props.href}
          aria-current={props.current ? 'page' : undefined}
        >
          {body()}
        </a>
      </Show>
      {props.children}
    </li>
  );
}
