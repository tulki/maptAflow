/**
 * maptA data model. Types only, no logic.
 *
 * Source of truth: docs/format/SPEC.md (section numbers below refer to it).
 *
 * Unknown fields (SPEC 4.4): objects read from a file may carry fields that are
 * not declared here. They are kept at runtime on the same object. Code that
 * changes an object MUST copy it with a spread (`{ ...node, title }`) and never
 * rebuild it from the known fields, so that unknown fields survive.
 */

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

/** Canonical lowercase UUID (SPEC 4.1). */
export type Id = string;

/** RFC 3339 timestamp with UTC offset, e.g. `2026-11-30T21:40:00+05:00` (SPEC 4.2). */
export type Timestamp = string;

/** Local calendar date `YYYY-MM-DD` as the person experienced it (SPEC 4.2). */
export type LocalDate = string;

/** Hybrid logical clock value `"<13-digit ms>.<4-digit counter>"` (SPEC 10.2). */
export type Hlc = string;

/** Sibling order key, compared byte-wise; fractional index (SPEC 4.5). */
export type OrderKey = string;

/** Application extensions keyed by namespace, e.g. `{ "x-myapp": {…} }` (SPEC 4.4). */
export type Ext = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Manifest (SPEC 5)
// ---------------------------------------------------------------------------

export interface Manifest {
  format: 'mapta';
  /** Format version `MAJOR.MINOR`. */
  version: string;
  title?: string;
  created_at?: Timestamp;
  generator?: { name: string; version: string };
  ext?: Ext;
}

/** Format version written by this implementation. */
export const FORMAT_VERSION = '0.1';

// ---------------------------------------------------------------------------
// Nodes (SPEC 6)
// ---------------------------------------------------------------------------

export type NodeType = 'goal' | 'note' | 'task' | 'repeat' | 'leading' | 'link';

export const NODE_TYPES: readonly NodeType[] = [
  'goal',
  'note',
  'task',
  'repeat',
  'leading',
  'link',
];

/** Own status (SPEC 6.3). `dropped` = closed hypothesis. */
export type Status = 'active' | 'done' | 'failed' | 'dropped';

export const STATUSES: readonly Status[] = ['active', 'done', 'failed', 'dropped'];

export type ClosedStatus = Exclude<Status, 'active'>;

/** Effective state, computed by the first rule that applies (SPEC 6.4). Never stored. */
export type EffectiveState = 'removed' | ClosedStatus | 'closedWithAncestor' | 'active';

/** Repeat schedule: subset of RRULE, `FREQ=DAILY` or `FREQ=WEEKLY;BYDAY=MO,WE,FR` (SPEC 6.5). */
export type RepeatRule = string;

export type Weekday = 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA' | 'SU';

/** Fields every node has (SPEC 6.1). */
export interface NodeBase {
  id: Id;
  /** `null` for goals and loose nodes. */
  parent: Id | null;
  type: NodeType;
  /** Non-empty. */
  title: string;
  order: OrderKey;
  removed?: boolean;
  /** Short plain text. */
  notes?: string;
  created_at: Timestamp;
  updated_at: Timestamp;
  ext?: Ext;
}

/** Status fields: every type except `link`. */
export interface StatusFields {
  status: Status;
  /** Required, non-empty, when `status` is `failed` or `dropped`. Written by the person. */
  reason?: string;
  /** Present when `status` is not `active`. */
  closed_at?: Timestamp;
}

export interface GoalNode extends NodeBase, StatusFields {
  type: 'goal';
  parent: null;
  /** Points needed to reach the goal, integer ≥ 1. `1` = binary goal. */
  target: number;
  /** How the person will know the goal is reached. */
  criterion: string;
  /** Why the goal matters, in the person's words. */
  why?: string;
}

export interface NoteNode extends NodeBase, StatusFields {
  type: 'note';
}

export interface TaskNode extends NodeBase, StatusFields {
  type: 'task';
  /** Planned date. */
  due?: LocalDate;
}

export interface RepeatNode extends NodeBase, StatusFields {
  type: 'repeat';
  repeat?: RepeatRule;
}

export interface LeadingNode extends NodeBase, StatusFields {
  type: 'leading';
  /** Integer ≥ 1. Absent means 1. */
  weight?: number;
}

export interface LinkNode extends NodeBase {
  type: 'link';
  /** Target node, in another tree (SPEC 6.6). */
  ref: Id;
}

export type Node = GoalNode | NoteNode | TaskNode | RepeatNode | LeadingNode | LinkNode;

export type NodeOf<T extends NodeType> = Extract<Node, { type: T }>;

/** Nodes that carry an own status (all except `link`). */
export type StatusNode = Exclude<Node, LinkNode>;

/**
 * Every node field as optional, regardless of type. For code that must handle
 * data that breaks the invariants (after a merge, SPEC 6.7) or that changes
 * a node's type.
 */
export interface NodeFields extends NodeBase, Partial<StatusFields> {
  target?: number;
  criterion?: string;
  why?: string;
  due?: LocalDate;
  repeat?: RepeatRule;
  weight?: number;
  ref?: Id;
}

/** Fields that only some types may carry (SPEC 6.7, invariant 5). */
export type TypeSpecificField =
  'weight' | 'repeat' | 'due' | 'ref' | 'target' | 'criterion' | 'why';

/** Fields changed through `node.updated` (SPEC 10.3). */
export type EditableNodeField =
  'title' | 'notes' | 'weight' | 'repeat' | 'due' | 'target' | 'criterion' | 'why';

/** Default `weight` of a `leading` node. */
export const DEFAULT_WEIGHT = 1;

// ---------------------------------------------------------------------------
// Marks and entries (SPEC 7)
// ---------------------------------------------------------------------------

/** UUIDv5 namespace for mark IDs (SPEC 7.1). */
export const MARK_ID_NAMESPACE = '4f4caace-30a8-454b-8335-508af486346e';

/** One session of work inside a mark. */
export interface Entry {
  id: Id;
  at: Timestamp;
  title?: string;
  note?: string;
  /**
   * «Не вышло» of that day (SPEC 7.2): a try that did not happen. On a
   * `leading` node only, its reason in `note`; never counts (SPEC 9).
   */
  failed?: boolean;
  removed?: boolean;
  ext?: Ext;
}

export type EditableEntryField = 'at' | 'title' | 'note';

/**
 * "On this local date the person worked on this node." At most one mark per
 * node per date; the ID is derived from that pair (SPEC 7.1).
 * No visible entries = planned; at least one visible entry = done (SPEC 7.3).
 */
export interface Mark {
  id: Id;
  /** The node worked on. Never a `goal`. */
  node: Id;
  date: LocalDate;
  /** The node this work served. Never a `goal`. */
  toward?: Id;
  entries: Entry[];
  removed?: boolean;
  ext?: Ext;
}

/** A mark without its entries, as carried by `mark.entry.added`. */
export type MarkHead = Omit<Mark, 'entries'>;

// ---------------------------------------------------------------------------
// Documents, attachments, day notes (SPEC 8)
// ---------------------------------------------------------------------------

export type DocKind = 'reference' | 'guide' | 'brief' | `x-${string}`;

/** Front matter of `docs/<id>.md` (SPEC 8.1). */
export interface DocMeta {
  id: Id;
  node: Id;
  kind: DocKind;
  title?: string;
  created_at: Timestamp;
  ext?: Ext;
}

/** A document as held in the snapshot: front matter plus the hash of its body. */
export interface Doc extends DocMeta {
  /** SHA-256 (lowercase hex) of the UTF-8 body. The body itself is in `Snapshot.texts`. */
  hash: string;
}

export type AttachmentOwner = { node: Id } | { mark: Id; entry: Id };

/** SPEC 8.2. */
export interface Attachment {
  id: Id;
  owner: AttachmentOwner;
  /** Path inside the container, e.g. `attachments/<id>.jpg`. */
  file: string;
  media_type: string;
  size: number;
  /** Lowercase hex. */
  sha256: string;
  created_at: Timestamp;
  /** Set by `attachment.removed`. */
  removed?: boolean;
  ext?: Ext;
}

/** Day note `days/<YYYY-MM-DD>.md` (SPEC 8.3) as held in the snapshot. */
export interface DayNote {
  date: LocalDate;
  /** SHA-256 of the UTF-8 body; the body is in `Snapshot.texts`. */
  hash: string;
}

// ---------------------------------------------------------------------------
// Events (SPEC 10)
// ---------------------------------------------------------------------------

/** `[old, new]` for one field. `null` = field absent. */
export type Change<T> = [T | null, T | null];

/** `{ "<field>": [old, new], … }`. */
export type FieldChanges<T, K extends keyof T> = { [P in K]?: Change<NonNullable<T[P]>> };

export interface EventBase<TType extends string, TData> {
  id: Id;
  /** Wall-clock time on the device, for display. */
  at: Timestamp;
  /** For ordering only (SPEC 10.2). */
  hlc: Hlc;
  /** Random ID of the writing installation. */
  device: Id;
  type: TType;
  /** ID of the changed object (for `day.updated`: the date). */
  target: string;
  data: TData;
}

export type NodeCreatedEvent = EventBase<'node.created', Node>;

export type NodeUpdatedEvent = EventBase<
  'node.updated',
  FieldChanges<NodeFields, EditableNodeField>
>;

export type NodeMovedEvent = EventBase<
  'node.moved',
  { from: Id | null; to: Id | null; order: OrderKey }
>;

/**
 * `node.type`: `{ from, to }` plus every type-specific field added (with its
 * value) or cleared (with `null`), e.g.
 * `{ "from": "task", "to": "leading", "weight": 1, "due": null }`.
 */
export type NodeTypeEvent = EventBase<
  'node.type',
  { from: NodeType; to: NodeType } & { [K in TypeSpecificField]?: NodeFields[K] | null }
>;

export type NodeStatusEvent = EventBase<
  'node.status',
  { from: Status; to: Status; reason?: string }
>;

export type NodeRemovedEvent = EventBase<'node.removed', Record<string, never>>;
export type NodeRestoredEvent = EventBase<'node.restored', Record<string, never>>;

/** Creates the mark if absent. `target` is the mark ID. */
export type MarkEntryAddedEvent = EventBase<'mark.entry.added', { mark: MarkHead; entry: Entry }>;

/** Full mark with empty `entries`; creates the mark if absent. */
export type MarkPlannedEvent = EventBase<'mark.planned', Mark>;

export type MarkUpdatedEvent = EventBase<'mark.updated', { toward?: Change<Id> }>;

export type MarkEntryUpdatedEvent = EventBase<
  'mark.entry.updated',
  { entry: Id } & FieldChanges<Entry, EditableEntryField>
>;

export type MarkRemovedEvent = EventBase<'mark.removed', Record<string, never>>;
export type MarkRestoredEvent = EventBase<'mark.restored', Record<string, never>>;
export type MarkEntryRemovedEvent = EventBase<'mark.entry.removed', { entry: Id }>;
export type MarkEntryRestoredEvent = EventBase<'mark.entry.restored', { entry: Id }>;

/** Front matter + body hash. */
export type DocCreatedEvent = EventBase<'doc.created', Doc>;
export type DocUpdatedEvent = EventBase<'doc.updated', Doc>;

export type AttachmentAddedEvent = EventBase<'attachment.added', Attachment>;
export type AttachmentRemovedEvent = EventBase<'attachment.removed', Record<string, never>>;

export type DayUpdatedEvent = EventBase<'day.updated', DayNote>;

/** Application-specific event under `x-<namespace>.` — readers skip it (SPEC 10.3). */
export type ExtensionEvent = EventBase<`x-${string}`, unknown>;

export type KnownEvent =
  | NodeCreatedEvent
  | NodeUpdatedEvent
  | NodeMovedEvent
  | NodeTypeEvent
  | NodeStatusEvent
  | NodeRemovedEvent
  | NodeRestoredEvent
  | MarkEntryAddedEvent
  | MarkPlannedEvent
  | MarkUpdatedEvent
  | MarkEntryUpdatedEvent
  | MarkRemovedEvent
  | MarkRestoredEvent
  | MarkEntryRemovedEvent
  | MarkEntryRestoredEvent
  | DocCreatedEvent
  | DocUpdatedEvent
  | AttachmentAddedEvent
  | AttachmentRemovedEvent
  | DayUpdatedEvent;

export type MaptaEvent = KnownEvent | ExtensionEvent;

export type EventType = KnownEvent['type'];

export type EventOf<T extends EventType> = Extract<KnownEvent, { type: T }>;

// ---------------------------------------------------------------------------
// Clock (SPEC 10.2)
// ---------------------------------------------------------------------------

export interface ClockState {
  /** Random ID of this installation, stable over time. */
  device: Id;
  /** `ms` of the largest HLC seen. */
  ms: number;
  /** Counter of the largest HLC seen. */
  counter: number;
}

// ---------------------------------------------------------------------------
// Snapshot
// ---------------------------------------------------------------------------

/** Key of `childrenByParent` for nodes with `parent: null`. */
export const ROOT_KEY = '';

/** Something replay could not apply as written (SPEC 11, rule 5). */
export interface ReplayIssue {
  event: Id;
  code: 'cycle' | 'missingTarget';
}

/**
 * Current state, rebuilt from the event log (and seeded by snapshot files for
 * objects that never appear in the log, SPEC 10.4). Treat as immutable.
 */
export interface Snapshot {
  /** All nodes, including removed ones. */
  byId: Record<Id, Node>;
  marks: Record<Id, Mark>;
  docs: Record<Id, Doc>;
  attachments: Record<Id, Attachment>;
  days: Record<LocalDate, DayNote>;
  /** Text bodies of documents and day notes, keyed by SHA-256 of the body. */
  texts: Record<string, string>;

  // Indexes, maintained by reduce.
  /** Child IDs per parent ID (`ROOT_KEY` for `parent: null`), sorted by (order, id). */
  childrenByParent: Record<string, Id[]>;
  /** Mark IDs per `node`. */
  marksByNode: Record<Id, Id[]>;
  /** Mark IDs per `toward`. */
  marksByToward: Record<Id, Id[]>;
  /** Mark IDs per `date`. */
  marksByDate: Record<LocalDate, Id[]>;
  /**
   * A node's changes of type by `node.type` events, in log order (from the
   * log, not stored in the file). A result counts only the approaches made
   * while it was `leading` (SPEC 9); a node never changed has no entry.
   */
  typeChanges: Record<Id, readonly TypeChange[]>;

  /** Events that replay skipped or could not apply. */
  issues: ReplayIssue[];
}

// ---------------------------------------------------------------------------
// Rule errors and invariant violations
// ---------------------------------------------------------------------------

/** One change of a node's type, as the log has it. */
export interface TypeChange {
  at: Timestamp;
  from: NodeType;
  to: NodeType;
}

/** Why a command is not allowed. `message` is shown to the person (Russian). */
export interface RuleError {
  code: RuleCode;
  message: string;
}

export type RuleCode =
  | 'notFound'
  | 'emptyTitle'
  | 'emptyCriterion'
  | 'badTarget'
  | 'badWeight'
  | 'badRepeat'
  | 'badDate'
  | 'reasonRequired'
  | 'statusNotAllowed'
  | 'alreadyActive'
  | 'notActive'
  | 'typeNotAllowed'
  | 'linkSameTree'
  | 'goalNotReached'
  | 'parentIsRepeat'
  | 'leadingInsideLeading'
  | 'leadingContainsLeading'
  | 'cycle'
  | 'goalCannotMove'
  | 'goalTypeFixed'
  | 'repeatWithChildren'
  | 'fieldNotForType'
  | 'towardGoal'
  | 'alreadyPlanned'
  | 'removed'
  | 'notRemoved';

export type RuleResult = { ok: true } | { ok: false; error: RuleError };

/** Invariant codes: SPEC 6.7 (1–7) and model rules D1–D7. */
export type ViolationCode =
  | 'tree' // D1
  | 'goal' // D2
  | 'repeatLeaf' // D3
  | 'reason' // D4
  | 'fieldsByType' // D5
  | 'oneMarkPerDay' // D6
  | 'towardGoal' // T9: `toward` never points at a goal
  | 'leadingInLeading' // SPEC 6.7 (6), K4
  | 'linkSameTree'; // D7

export interface Violation {
  code: ViolationCode;
  /** Objects involved (node or mark IDs). */
  ids: Id[];
  message: string;
}
