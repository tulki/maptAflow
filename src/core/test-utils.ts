/** Test helpers for core: a small "device" that runs commands and keeps its log. */
import type { CommandContext, CommandResult, Consequence } from './commands';
import * as commands from './commands';
import { initialClock, observe } from './hlc';
import type {
  ClockState,
  Id,
  LocalDate,
  MaptaEvent,
  NodeFields,
  NodeType,
  Snapshot,
} from './model';
import { applyAll, emptySnapshot, replay, withTexts } from './reduce';
import { localDateAt } from './time';

export const DEVICE_A = 'aaaaaaaa-0000-4000-8000-000000000001';
export const DEVICE_B = 'bbbbbbbb-0000-4000-8000-000000000002';

/** 30 November 2026, 12:00 in Almaty (UTC+5). A Monday. */
export const NOON_2026_11_30 = Date.UTC(2026, 10, 30, 7, 0);

type Ok = Extract<CommandResult, { ok: true }>;

export class World {
  snapshot: Snapshot = emptySnapshot();
  events: MaptaEvent[] = [];
  clock: ClockState;
  now: number;
  offsetMinutes = 300;
  /** Consequences of the last successful command. */
  consequences: Consequence[] = [];

  constructor(device = DEVICE_A, now = NOON_2026_11_30) {
    this.clock = initialClock(device);
    this.now = now;
  }

  get ctx(): CommandContext {
    return {
      snapshot: this.snapshot,
      clock: this.clock,
      now: this.now,
      offsetMinutes: this.offsetMinutes,
    };
  }

  get today(): LocalDate {
    return localDateAt(this.now, this.offsetMinutes);
  }

  /** Run a command that must succeed; its events are applied and logged. */
  run(command: (ctx: CommandContext) => CommandResult): Ok {
    const result = command(this.ctx);
    if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
    this.snapshot = applyAll(this.snapshot, result.events);
    if (result.texts) this.snapshot = withTexts(this.snapshot, result.texts);
    this.events.push(...result.events);
    this.clock = result.clock;
    this.consequences = result.consequences;
    return result;
  }

  /** Run a command that may be refused; applied only if it succeeds. */
  attempt(command: (ctx: CommandContext) => CommandResult): CommandResult {
    const result = command(this.ctx);
    if (result.ok) this.run(() => result);
    return result;
  }

  /** Take a merged log as this device's state (as after "Load copy"). */
  adopt(events: readonly MaptaEvent[]): void {
    this.events = [...events];
    this.snapshot = replay(events);
    for (const event of events) this.clock = observe(this.clock, event.hlc);
  }

  advance(minutes: number): void {
    this.now += minutes * 60_000;
  }

  goal(title = 'Цель', target = 1, criterion = 'Понятно, когда дошёл'): Id {
    const result = this.run((ctx) => commands.createGoal(ctx, { title, target, criterion }));
    return (result.events[0] as MaptaEvent).target;
  }

  add(parent: Id, type: Exclude<NodeType, 'goal' | 'link'>, title: string): Id {
    const result = this.run((ctx) => commands.createNode(ctx, { parent, type, title }));
    return (result.events[0] as MaptaEvent).target;
  }

  /** The node with every field optional, for easy assertions. */
  node(id: Id): NodeFields {
    const node = this.snapshot.byId[id];
    if (!node) throw new Error(`No node ${id}`);
    return node;
  }
}
