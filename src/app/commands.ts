/**
 * App commands (TZ §4.2, §4.6): call `core/commands`, apply the events to the
 * store, persist them, tell other tabs, turn consequences into notices.
 * The UI changes data only through these.
 */
import * as core from '../core/commands';
import type { CommandContext, CommandResult } from '../core/commands';
import type { MaptaEvent, RuleError, Snapshot } from '../core/model';
import { applyAll, withTexts } from '../core/reduce';
import type { Notices } from './notices';
import type { Store } from './store';

export interface CommandDeps {
  store: Store;
  notices: Notices;
  /** Persist new events and the snapshot after them; resolves when written (or failed). */
  save: (events: MaptaEvent[], snapshot: Snapshot) => Promise<void>;
  /** Wall clock, ms. */
  now: () => number;
  /** Minutes east of UTC at that moment. */
  offsetMinutes: (now: number) => number;
}

export type AppCommandResult = { ok: true; events: MaptaEvent[] } | { ok: false; error: RuleError };

type CoreCommand<A extends unknown[]> = (ctx: CommandContext, ...args: A) => CommandResult;

export function createCommands(deps: CommandDeps) {
  const { store, notices } = deps;

  /** Run one core command against the current state. */
  async function exec(command: (ctx: CommandContext) => CommandResult): Promise<AppCommandResult> {
    const now = deps.now();
    const result = command({
      snapshot: store.snapshot(),
      clock: store.clock(),
      now,
      offsetMinutes: deps.offsetMinutes(now),
    });
    if (!result.ok) return result;
    if (result.events.length === 0) return { ok: true, events: [] };

    let snapshot = applyAll(store.snapshot(), result.events);
    if (result.texts) snapshot = withTexts(snapshot, result.texts);
    store.set({ snapshot, events: [...store.events(), ...result.events], clock: result.clock });
    for (const consequence of result.consequences) notices.push(consequence);

    await deps.save(result.events, snapshot);
    return { ok: true, events: result.events };
  }

  const bind =
    <A extends unknown[]>(command: CoreCommand<A>) =>
    (...args: A) =>
      exec((ctx) => command(ctx, ...args));

  return {
    exec,
    createGoal: bind(core.createGoal),
    createNode: bind(core.createNode),
    rename: bind(core.rename),
    editNotes: bind(core.editNotes),
    editGoal: bind(core.editGoal),
    setType: bind(core.setType),
    setWeight: bind(core.setWeight),
    setRepeat: bind(core.setRepeat),
    setDue: bind(core.setDue),
    move: bind(core.move),
    close: bind(core.close),
    reopen: bind(core.reopen),
    continueGoal: bind(core.continueGoal),
    remove: bind(core.remove),
    restore: bind(core.restore),
    planToday: bind(core.planToday),
    markDone: bind(core.markDone),
    markMissed: bind(core.markMissed),
    takeBack: bind(core.takeBack),
    editEntry: bind(core.editEntry),
    setToward: bind(core.setToward),
    removeMark: bind(core.removeMark),
    restoreMark: bind(core.restoreMark),
    removeEntry: bind(core.removeEntry),
    restoreEntry: bind(core.restoreEntry),
    attachPhoto: bind(core.attachPhoto),
    removeAttachment: bind(core.removeAttachment),
    createDoc: bind(core.createDoc),
    editDoc: bind(core.editDoc),
    editDayNote: bind(core.editDayNote),
  };
}

export type AppCommands = ReturnType<typeof createCommands>;
