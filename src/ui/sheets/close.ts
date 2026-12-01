/**
 * The closing sheet (docs/design/v2 §4): which outcomes are offered and what
 * is still open inside. Pure; tested in Node.
 */
import type { ClosedStatus, Id, NodeType, Snapshot } from '../../core/model';
import { close as closeCommand } from '../../core/commands';
import { initialClock } from '../../core/hlc';
import { hasLeading, progress } from '../../core/progress';
import { allowedStatuses } from '../../core/rules';
import { openDescendants, openLeadingInside } from '../../core/state';
import { ancestors } from '../../core/tree';
import { strings } from '../strings';

export interface CloseOption {
  status: ClosedStatus;
  label: string;
  /** Goal "Сделано" while the counter has not reached the target (C8). */
  disabled: boolean;
}

function label(type: NodeType, status: ClosedStatus): string {
  if (type === 'goal' && status === 'dropped') return strings.closeSheet.letGo;
  if (status === 'done' && (type === 'note' || type === 'repeat')) {
    return strings.closeSheet.closeLabel;
  }
  return strings.closeSheet.labels[status];
}

/** "Сделано / Не получилось / Передумал"; for a goal "… / Отпустить". */
export function closeOptions(snapshot: Snapshot, id: Id): CloseOption[] {
  const node = snapshot.byId[id];
  if (!node) return [];
  const blocked =
    node.type === 'goal' && hasLeading(snapshot, id) && progress(snapshot, id) < node.target;
  return allowedStatuses(node.type).map((status) => ({
    status,
    label: label(node.type, status),
    disabled: status === 'done' && blocked,
  }));
}

/** The first outcome that can be chosen. */
export function firstOption(options: readonly CloseOption[]): ClosedStatus | undefined {
  return options.find((o) => !o.disabled)?.status;
}

export const needsReason = (status: ClosedStatus) => status === 'failed' || status === 'dropped';

export interface OpenInside {
  id: Id;
  title: string;
  type: NodeType;
  /** "Оставить ↑": can be lifted to the closed node's parent instead of closing along. */
  canKeep: boolean;
}

/**
 * Whether open items inside may be lifted ("Оставить ↑"): the `canMoveUp`
 * flag core gives with the "closed along" consequence. Read by running
 * `close` on the snapshot without keeping its events.
 */
export function canMoveUp(snapshot: Snapshot, id: Id): boolean {
  const result = closeCommand(
    { snapshot, clock: initialClock(''), now: 0, offsetMinutes: 0 },
    id,
    'dropped',
    '-',
  );
  if (!result.ok) return false;
  const along = result.consequences.find((c) => c.kind === 'closedAlong');
  return along?.kind === 'closedAlong' && along.canMoveUp;
}

/** Open descendants that would close along (C2), with core's `canMoveUp`. */
export function openInside(snapshot: Snapshot, id: Id): OpenInside[] {
  if (!snapshot.byId[id]) return [];
  const canKeep = canMoveUp(snapshot, id);
  return openDescendants(snapshot, id).map((n) => ({
    id: n.id,
    title: n.title,
    type: n.type,
    canKeep,
  }));
}

/** Open results inside that will not count (C3); a kept item takes its branch with it. */
export function leadingLost(snapshot: Snapshot, id: Id, kept: ReadonlySet<Id>): number {
  return openLeadingInside(snapshot, id).filter(
    (n) => !kept.has(n.id) && !ancestors(snapshot, n.id).some((a) => kept.has(a.id)),
  ).length;
}
