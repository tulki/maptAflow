import { createMemo, For, Show } from 'solid-js';
import { nodeTimeline, type TimelineItem } from '../../core/moments';
import type { Id, Node, NodeType } from '../../core/model';
import { useApp } from '../context';
import { titleOf } from '../describe';
import { shortDate } from '../format';
import { strings } from '../strings';

/** The path of an item, newest first, opened from "Путь ветки" in the panel. */
export function Timeline(props: { node: Node }) {
  const app = useApp();
  const items = createMemo(() =>
    nodeTimeline(app.store.snapshot(), app.store.events(), props.node.id),
  );
  const title = (id: Id | null | undefined) => titleOf(app.store.snapshot(), id);
  const text = (item: TimelineItem): string => {
    switch (item.kind) {
      case 'created':
        return strings.timeline.created;
      case 'status':
        return item.to === 'active'
          ? strings.timeline.reopened
          : strings.timeline.status(strings.status[item.to], item.reason);
      case 'renamed':
        return strings.timeline.renamed(item.to);
      case 'moved':
        return item.to ? strings.timeline.moved(title(item.to)) : strings.timeline.movedLoose;
      case 'type':
        return strings.timeline.type(strings.types[item.to as NodeType] ?? item.to);
      case 'removed':
        return strings.timeline.removed;
      case 'restored':
        return strings.timeline.restored;
      case 'mark':
        if (item.from) return strings.timeline.markFrom(title(item.from));
        return item.toward
          ? strings.timeline.markToward(item.entries, title(item.toward))
          : strings.timeline.mark(item.entries);
    }
  };
  return (
    <section class="stack panel-sub" aria-label={strings.node.path}>
      <Show when={items().length > 0} fallback={<p class="hint">{strings.node.noPath}</p>}>
        <ol class="timeline">
          <For each={items()}>
            {(item) => (
              <li>
                <span class="timeline__date">{shortDate(item.date)}</span> {text(item)}
              </li>
            )}
          </For>
        </ol>
      </Show>
    </section>
  );
}
