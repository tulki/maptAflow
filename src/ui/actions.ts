/** Run commands from a screen and offer "Отменить" on a plashka. */
import type { App } from '../app';
import type { AppCommandResult } from '../app/commands';
import { DEFAULT_WEIGHT, type Id, type LocalDate, type MaptaEvent } from '../core/model';
import { shownDay } from './days/dayView';
import { hasCounter } from './goal/look';
import type { ImportPlan } from './ai/aiImport';
import { refusalText, strings } from './strings';
import { pushToast } from './toasts';
import { runUndo, undoSteps } from './undo';

type Step = (earlier: MaptaEvent[]) => Promise<AppCommandResult>;

/**
 * Run the commands in order. On success shows `text` with "Отменить", which
 * takes back everything they did; on a refusal shows the rule's words.
 */
export async function withUndo(app: App, text: string, steps: Step[]): Promise<AppCommandResult> {
  const before = app.store.snapshot();
  const events: MaptaEvent[] = [];
  for (const step of steps) {
    const result = await step(events);
    if (!result.ok) {
      if (events.length > 0) await runUndo(app.commands, undoSteps(before, events));
      pushToast({ text: refusalText(result.error) });
      return result;
    }
    events.push(...result.events);
  }
  if (events.length > 0) {
    pushToast({
      text,
      action: {
        label: strings.toast.undo,
        run: () => runUndo(app.commands, undoSteps(before, events)),
      },
    });
  }
  return { ok: true, events };
}

/** A tick that is felt (README §6): `navigator.vibrate(10)` where available. */
export function buzz(): void {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(10);
}

/**
 * The main action (simplified UI, item 5): a new mark on the node (today, or
 * `date` — the day shown in the panel), with
 * its own time; several a day are fine. `note` is the optional line. On a
 * result of a goal with a counter it is «Засчитать сегодня»: one more time it
 * happened, «+1 к цели» on the plashka.
 */
export async function markNode(
  app: App,
  id: string,
  options: { note?: string; date?: LocalDate } = {},
): Promise<AppCommandResult> {
  const snapshot = app.store.snapshot();
  const node = snapshot.byId[id];
  const title = node?.title ?? '';
  const { note, date } = options;
  const args: { note?: string; date?: LocalDate } = {};
  if (note && note.trim() !== '') args.note = note;
  if (date !== undefined) args.date = date;
  // On a result of a goal with a counter a mark is «it happened»: +weight.
  const text =
    node?.type === 'leading' && hasCounter(snapshot, id)
      ? strings.toast.counted(node.weight ?? DEFAULT_WEIGHT)
      : strings.toast.marked(title);
  const result = await withUndo(app, text, [() => app.commands.markDone(id, args)]);
  if (result.ok) buzz();
  return result;
}

/**
 * A click on a glyph in the list, Space on the map, the main button of the
 * panel: one mark on the day shown (← date →, today by default).
 */
export function markOnShownDay(app: App, id: string): Promise<AppCommandResult> {
  return markNode(app, id, { date: shownDay() });
}

/**
 * «Добавить» of «Вставить ответ»: the new nodes of the plan, one
 * `createNode` each (as «+ Добавить пункт»), parents first. One plashka takes
 * the whole import back.
 */
export async function addFromAnswer(app: App, plan: ImportPlan): Promise<AppCommandResult> {
  const ids: Id[] = [];
  const steps = plan.add.map((n) => async () => {
    const parent = 'node' in n.parent ? n.parent.node : (ids[n.parent.key] ?? '');
    const result = await app.commands.createNode({ parent, title: n.title, type: n.type });
    if (result.ok) {
      const created = result.events.find((e: MaptaEvent) => e.type === 'node.created');
      ids.push(created?.target ?? '');
    }
    return result;
  });
  return withUndo(app, strings.ai.added(plan.add.length), steps);
}
