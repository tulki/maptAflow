/**
 * "Отменить" on a plashka (docs/design/v2 §2, rule 5). Undo never rewrites
 * history: it runs the existing commands that take a change back (hide the
 * entry, reopen, hide the new node, move back). Pure; tested in Node.
 */
import type { Id, MaptaEvent, Snapshot } from '../core/model';

export type UndoStep =
  | { kind: 'removeEntry'; mark: Id; entry: Id }
  | { kind: 'removeMark'; mark: Id }
  | { kind: 'restoreEntry'; mark: Id; entry: Id }
  | { kind: 'restoreMark'; mark: Id }
  | { kind: 'reopen'; node: Id }
  | { kind: 'remove'; node: Id }
  | { kind: 'move'; node: Id; parent: Id }
  | { kind: 'setToward'; mark: Id; toward: Id | null };

/**
 * Steps that take back `events`, newest first. `before` is the state before
 * the first of them: a mark that did not exist (or was hidden) then is hidden
 * again after its entry.
 */
export function undoSteps(before: Snapshot, events: readonly MaptaEvent[]): UndoStep[] {
  const steps: UndoStep[] = [];
  const hideMarks = new Set<Id>();
  for (const event of [...events].reverse()) {
    switch (event.type) {
      case 'mark.entry.added': {
        const { entry } = event.data as { entry: { id: Id } };
        steps.push({ kind: 'removeEntry', mark: event.target, entry: entry.id });
        const was = before.marks[event.target];
        if (!was || was.removed) hideMarks.add(event.target);
        break;
      }
      case 'mark.entry.removed': {
        const { entry } = event.data as { entry: Id };
        steps.push({ kind: 'restoreEntry', mark: event.target, entry });
        break;
      }
      case 'mark.removed':
        steps.push({ kind: 'restoreMark', mark: event.target });
        break;
      case 'mark.planned':
      case 'mark.restored':
        hideMarks.add(event.target);
        break;
      case 'mark.updated': {
        const { toward } = event.data as { toward?: [Id | null, Id | null] };
        if (toward) steps.push({ kind: 'setToward', mark: event.target, toward: toward[0] });
        break;
      }
      case 'node.status': {
        const { from, to } = event.data as { from: string; to: string };
        if (from === 'active' && to !== 'active')
          steps.push({ kind: 'reopen', node: event.target });
        break;
      }
      case 'node.created':
        steps.push({ kind: 'remove', node: event.target });
        break;
      case 'node.moved': {
        const { from } = event.data as { from: Id | null };
        if (from !== null) steps.push({ kind: 'move', node: event.target, parent: from });
        break;
      }
      default:
        break;
    }
  }
  for (const mark of hideMarks) steps.push({ kind: 'removeMark', mark });
  return steps;
}

/** The command surface undo needs; `app.commands` has it. */
export interface UndoCommands {
  removeEntry: (mark: Id, entry: Id) => Promise<unknown>;
  removeMark: (mark: Id) => Promise<unknown>;
  restoreEntry: (mark: Id, entry: Id) => Promise<unknown>;
  restoreMark: (mark: Id) => Promise<unknown>;
  reopen: (node: Id) => Promise<unknown>;
  remove: (node: Id) => Promise<unknown>;
  move: (node: Id, parent: Id) => Promise<unknown>;
  setToward: (mark: Id, toward: Id | null) => Promise<unknown>;
}

/** Run the steps one after another. */
export async function runUndo(commands: UndoCommands, steps: readonly UndoStep[]): Promise<void> {
  for (const step of steps) {
    switch (step.kind) {
      case 'removeEntry':
        await commands.removeEntry(step.mark, step.entry);
        break;
      case 'removeMark':
        await commands.removeMark(step.mark);
        break;
      case 'restoreEntry':
        await commands.restoreEntry(step.mark, step.entry);
        break;
      case 'restoreMark':
        await commands.restoreMark(step.mark);
        break;
      case 'reopen':
        await commands.reopen(step.node);
        break;
      case 'remove':
        await commands.remove(step.node);
        break;
      case 'move':
        await commands.move(step.node, step.parent);
        break;
      case 'setToward':
        await commands.setToward(step.mark, step.toward);
        break;
    }
  }
}
