# maptA File Format — Specification

**Version:** 0.1 (draft)
**Status:** working draft. Based on the frozen model "maptA — словарь и правила, версия 3".
**License:** MIT, same as the maptAflow repository.

The key words **MUST**, **MUST NOT**, **SHOULD**, **SHOULD NOT** and **MAY** are to be read as described in RFC 2119.

This document has two kinds of sections:

- **Normative** (sections 1–11): what a file is and what every reader and writer must respect.
- **Informative** (Appendix A): how the reference application behaves. Other applications may behave differently; the format does not require it.

---

## 1. Purpose

maptA stores **goals as trees** together with **the days spent on them**.

The format exists so that:

- a person's goals, attempts, failures and days belong to the person, in plain files they can open without maptA;
- any application can read and write the same data without losing what other applications added;
- two copies of the same data (two devices, two tabs, a backup) can be merged without a server.

### Non-goals

- How a tree is drawn (positions, colours, zoom, how many days are shown around a node) is view state and is not part of the format.
- Accounts, users and permissions are not part of the format. A file belongs to whoever holds it.

---

## 2. Concepts

| Term | Meaning |
|---|---|
| **Node** | The only structural unit. Everything in a tree is a node. |
| **Goal** | A node of type `goal`: the root of a tree, with a target and a criterion. |
| **Tree** | A goal and every node that reaches it through `parent`. Trees are derived, never stored. |
| **Loose node** | A node with `parent: null` that is not a goal. Valid, kept, part of no tree. |
| **Mark** | The record that the person worked on a node on a given local date. |
| **Entry** | One session of work inside a mark ("1st time, 2nd time…"). |
| **Day** | A view: all marks with the same date, plus an optional day note. Not stored as an object. |
| **Document** | Markdown text attached to a node. |
| **Attachment** | A binary file (photo, PDF, …) attached to a node or to an entry. |
| **Event** | One recorded action. The event log is the history of everything above. |

A file is **a set of nodes, marks, documents, attachments and events**. It may contain one tree, many trees or part of a tree.

---

## 3. Container

### 3.1 Folder form

```
manifest.json          REQUIRED
nodes.json             REQUIRED
marks.json             REQUIRED (may be [])
events.jsonl           REQUIRED (may be empty)
attachments.json       OPTIONAL
attachments/<id>.<ext> OPTIONAL
docs/<id>.md           OPTIONAL
days/<YYYY-MM-DD>.md   OPTIONAL
```

The folder form is meant for version control and folder sync tools. `events.jsonl` holds one event per line so that diffs stay readable.

### 3.2 Archive form (`.mapta`)

A `.mapta` file is a ZIP archive whose root contains exactly the folder layout above. Readers MUST accept STORE and DEFLATE entries. Writers SHOULD use DEFLATE for JSON and Markdown and STORE for already-compressed attachments.

Media type: `application/vnd.mapta+zip` (provisional).

### 3.3 Encoding

Text files MUST be UTF-8 without BOM. JSON MUST be valid RFC 8259 JSON. Markdown SHOULD use LF line endings.

---

## 4. Common rules

### 4.1 Identifiers

- Every node, mark, entry, document, attachment and event has an `id`: a UUID in canonical lowercase form.
- Writers SHOULD use UUIDv7 for nodes, entries, documents, attachments and events.
- **Mark IDs are derived** (see 7.1), so that the same mark created on two devices has the same ID.
- An ID MUST NOT change after creation. A node's position in a tree is stored only in `parent`, never in its ID.
- Two files that contain an object with the same ID contain **the same object**.

### 4.2 Time

- `at` fields are RFC 3339 timestamps with a UTC offset (`2026-11-30T21:40:00+05:00`). They are the device's wall clock and are meant to be shown to people.
- `date` fields are local calendar dates `YYYY-MM-DD` as the person experienced them. A run at 02:00 in Almaty on 1 December belongs to `2026-12-01`.
- `hlc` (events only) is used for ordering, never for display. See 10.2.

### 4.3 Removal

Nothing is ever physically deleted. Nodes, marks and entries carry an optional boolean `removed`. A removed object is hidden everywhere but stays in the file and can be restored.

One exception: the marks of a removed node. The node is hidden from its tree, but its marks that are not removed themselves stay among the days of its goal (they still name the node by `node`, and the node keeps its `title`).

### 4.4 Unknown fields and extensions

- Readers MUST ignore fields they do not understand.
- Writers MUST preserve fields they do not understand when rewriting an object.
- Application-specific data MUST go under `ext`, keyed by a namespace: `"ext": { "x-myapp": { … } }`. The namespace `mapta` is reserved.

### 4.5 Sibling order

Siblings are ordered by the string `order`, compared byte-wise. Writers SHOULD use fractional index keys. Ties are broken by `id`.

---

## 5. manifest.json

```json
{
  "format": "mapta",
  "version": "0.1",
  "title": "My goals",
  "created_at": "2026-11-30T19:05:00+05:00",
  "generator": { "name": "maptAflow", "version": "0.2.0" },
  "ext": {}
}
```

| Field | Required | Meaning |
|---|---|---|
| `format` | MUST | Always `"mapta"`. |
| `version` | MUST | Format version `MAJOR.MINOR`. |
| `title` | MAY | Name of the workspace. |
| `created_at` | SHOULD | When the workspace was created. |
| `generator` | SHOULD | Last application that wrote the file. |

A reader that meets a higher MINOR version MUST still read the file. A reader that meets a higher MAJOR version SHOULD refuse to write it.

---

## 6. Nodes — `nodes.json`

An array of node objects: a **snapshot** of the current state. It can always be rebuilt from `events.jsonl` (section 10).

### 6.1 Fields

| Field | Required | Type | Meaning |
|---|---|---|---|
| `id` | MUST | UUID | |
| `parent` | MUST | UUID or `null` | `null` for goals and loose nodes. |
| `type` | MUST | enum | `goal`, `note`, `task`, `repeat`, `leading`, `link` (6.2). |
| `title` | MUST | string | Non-empty. |
| `status` | MUST except `link` | enum | `active`, `done`, `failed`, `dropped` (6.3). |
| `reason` | conditional | string | Required, non-empty, when `status` is `failed` or `dropped`. Written by the person. |
| `order` | MUST | string | Sibling order key. |
| `removed` | MAY | boolean | Soft removal (4.3). |
| `weight` | `leading` only | integer ≥ 1 | Default 1. |
| `repeat` | `repeat` only, MAY | string | Schedule (6.5). |
| `due` | `task` only, MAY | date | Planned date. |
| `ref` | `link` only, MUST | UUID | Target node (6.6). |
| `target` | `goal` only, MUST | integer ≥ 1 | Points needed to reach the goal. `1` = binary goal. |
| `criterion` | `goal` only, MUST | string | How the person will know the goal is reached. |
| `why` | `goal` only, SHOULD | string | Why the goal matters, in the person's words. |
| `notes` | MAY | string | Short plain text. Longer text belongs in documents. |
| `created_at` | MUST | timestamp | |
| `updated_at` | MUST | timestamp | |
| `closed_at` | conditional | timestamp | Present when `status` is not `active`. |
| `ext` | MAY | object | Extensions (4.4). |

### 6.2 Types

| `type` | Meaning |
|---|---|
| `goal` | The root of a tree. |
| `note` | A folder, a group, a thought, a place where the person stopped. |
| `task` | A step, done once. |
| `repeat` | Something done on many days. Each time is a mark. Always a leaf. |
| `leading` | A result that moves the goal. Each time it happens (an entry in its marks) adds `weight` to the goal's progress; `done` means at least once (9). |
| `link` | A second place for a node that lives in another tree. |

### 6.3 Statuses

- Every type except `link` uses the same set: `active`, `done`, `failed`, `dropped`.
- `dropped` means a closed hypothesis: the person stopped pursuing this path.
- A `link` has no status of its own; it shows its target's.

### 6.4 Effective state (derived)

The **effective state** of a node is computed, never stored, by the first rule that applies:

1. **removed** — the node or any of its ancestors has `removed: true`;
2. **own status** — the node's `status` is not `active`;
3. **closed with ancestor** — some ancestor's status is not `active`;
4. **active**.

Closing a node never writes anything to its descendants. Descendants appear closed because their effective state is computed.

### 6.5 Repeat schedule

`repeat` is an optional subset of an iCalendar RRULE (RFC 5545). Version 0.1 defines:

```
FREQ=DAILY
FREQ=WEEKLY;BYDAY=MO,WE,FR
```

A schedule never creates marks. A missed scheduled day leaves no trace.

### 6.6 Links

- `ref` MUST point to a node in **another tree** than the link itself.
- A link shows its target's status, marks, documents and attachments.
- A link whose target is missing or removed is kept and shown as unresolved.

### 6.7 Invariants

Writers MUST keep these true. After a merge they may be violated (section 11); readers SHOULD report violations and MUST NOT silently repair them.

1. **Tree.** Following `parent` never returns to the same node.
2. **Goal.** `type: "goal"` ⇔ the node has `parent: null`, `target` and `criterion`.
3. **`repeat` is a leaf.**
4. **Reasons.** `failed` and `dropped` have a non-empty `reason`.
5. **Fields by type.** `weight` only on `leading`; `repeat` only on `repeat`; `due` only on `task`; `ref` only on `link`; `target`, `criterion`, `why` only on `goal`.
6. **No leading inside leading.** A `leading` node has no `leading` ancestor.
7. **Links leave the tree.** A `link` points to a node in another tree.

---

## 7. Marks — `marks.json`

A mark says: on this local date, the person worked on this node. There is **at most one mark per node per date**.

### 7.1 Mark ID

The mark ID is a UUIDv5 with namespace `4f4caace-30a8-454b-8335-508af486346e` and name `"<node id>/<YYYY-MM-DD>"`. Two devices that mark the same node on the same date produce the same mark ID.

### 7.2 Fields

```json
{
  "id": "…derived…",
  "node": "0193a5a0-0000-7000-8000-000000000003",
  "date": "2026-11-30",
  "toward": "0193a5a0-0000-7000-8000-000000000002",
  "entries": [
    { "id": "0193a5c5-…", "at": "2026-11-30T21:40:00+05:00",
      "title": "Evening", "note": "40 pages, battle chapters by audio" }
  ],
  "ext": {}
}
```

| Field | Required | Meaning |
|---|---|---|
| `id` | MUST | Derived (7.1). |
| `node` | MUST | The node worked on. MAY be a `goal`. |
| `date` | MUST | Local date (4.2). |
| `toward` | MAY | The node this work served. MUST NOT be a `goal`. |
| `entries` | MUST | Array, possibly empty. |
| `removed` | MAY | Soft removal. |

Entry fields: `id` (MUST), `at` (MUST), `title` (MAY), `note` (MAY), `failed` (MAY), `removed` (MAY), `ext` (MAY).

`failed` (boolean, MAY; absent = `false`) marks a **try that did not happen that day** ("Не вышло"): the person went for it and it did not work out. It is used on `leading` nodes; its reason is in `note`, which SHOULD be non-empty. The node keeps its status. A `failed` entry is still a visible entry (7.3: the day was worked), but it is never an approach of progress (9). Writers SHOULD write the field only when `true`. Files without it read exactly as before; a reader that does not know it keeps it (4.4) and would count such an entry as an ordinary approach.

### 7.3 Planned and done

There is no state field. A mark with **no visible entries** is *planned*; a mark with **at least one visible entry** is *done*. Only done marks represent worked days.

### 7.4 Rules

- A mark MAY exist for a node in any status, and for any date, past or future.
- A mark appears in the history of both `node` and `toward`.
- Attachments of a worked session belong to the entry, not to the node.

---

## 8. Documents, attachments, day notes

### 8.1 Documents — `docs/<id>.md`

Markdown with YAML front matter:

```markdown
---
id: 0193a5d0-…
node: 0193a5a1-…
kind: guide
title: How I prepare for a tournament
created_at: 2026-11-30T19:05:00+05:00
---
Sleep by 23:00 two days before…
```

`kind` is `reference`, `guide`, `brief`, or an `x-…` value. Documents are ordinary Markdown files.

### 8.2 Attachments — `attachments.json`, `attachments/`

```json
{
  "id": "0193a5e1-…",
  "owner": { "mark": "…", "entry": "0193a5c5-…" },
  "file": "attachments/0193a5e1-….jpg",
  "media_type": "image/jpeg",
  "size": 184213,
  "sha256": "…",
  "created_at": "2026-11-30T21:41:00+05:00"
}
```

`owner` is either `{ "node": id }` or `{ "mark": id, "entry": id }`. Writers SHOULD compress photos.

### 8.3 Day notes — `days/YYYY-MM-DD.md`

An optional Markdown note for a whole day, named by the local date. This matches the daily-note convention of common Markdown tools.

---

## 9. Progress

A mark on a `leading` node means **it happened**: every entry is one time it happened. Progress is the sum, over every node in the goal's tree that:

- is `leading`, or is a `link` whose target is `leading`;
- is not removed, and its target is not removed;
- has no `leading` ancestor in the tree where it is counted,

of **max(approaches, own status `done` ? 1 : 0) × `weight`**, where *approaches* is the number of visible entries without `failed: true` (7.2) in the node's visible marks (for a link: its target's), not counting the one entry that closing it as `done` adds (T4, below) — that entry has the closing time, `closed_at`; if several entries share that time, only one is left out.

Only what happened **while the node was `leading`** counts. An entry is an approach only if the node was `leading` at the entry's `at`, and own status `done` gives "at least once" only if it was `leading` at `closed_at`. The type at a moment is read from the node's `node.type` events in the log (ordered as in 10.4): the last such event with `at` at or before the moment gives it (`to`); before the first one, its `from`; a node with no such event has its current type all along. Nothing is added to the file. So marks made while the node was another type stay effort for good, and turning a result into another type and back again gives back the count it had: result → пункт → result counts the approaches made in both periods as a result, and none from the period in between.

So a result marked three times counts 3 × `weight`; closing it as `done` adds nothing more; a result closed as `done` without other entries counts once (older files give the same numbers as before); `failed` and `dropped` keep what was counted; reopening keeps it too. Marks on any other type never count. (The app no longer offers closing a `leading` node as `done`: it counts by marks. Files may still hold such nodes; they count as above.)

Progress is **computed, never stored**. A node closed only with an ancestor (6.4, rule 3) still counts its approaches, but not the "at least once" of `done`.

---

## 10. Events — `events.jsonl`

### 10.1 Shape

```json
{"id":"0193a5f0-…","at":"2026-11-30T21:41:00+05:00","hlc":"1796044293123.0000","device":"b1c2…","type":"node.status","target":"0193a5a1-…","data":{"from":"active","to":"failed","reason":"not for me now"}}
```

| Field | Meaning |
|---|---|
| `id` | UUID of the event. |
| `at` | Wall-clock time on the device, for display. |
| `hlc` | Hybrid logical clock value for ordering (10.2). |
| `device` | Random ID of the writing installation, stable over time. |
| `type` | Event type (10.3). |
| `target` | ID of the changed object. |
| `data` | Type-specific payload. |

### 10.2 Hybrid logical clock

`hlc` is a string `"<ms>.<counter>"`: `<ms>` is milliseconds since the Unix epoch, zero-padded to 13 digits; `<counter>` is a 4-digit decimal. Strings compare correctly as text.

A writer keeps the largest `hlc` it has seen in any log it has read or written. For a new event:

- `ms` = max(device wall clock, `ms` of the largest seen value);
- `counter` = 0 if `ms` grew, otherwise the largest seen counter + 1.

Consequence: an action taken after reading another copy's events is always ordered after them, whatever the device clocks say.

### 10.3 Event types in 0.1

| Type | `data` |
|---|---|
| `node.created` | full node object |
| `node.updated` | `{ "<field>": [old, new], … }` for any editable field |
| `node.moved` | `{ "from": parent, "to": parent, "order": key }` |
| `node.type` | `{ "from": type, "to": type }` plus any fields added or cleared |
| `node.status` | `{ "from", "to", "reason"? }` |
| `node.removed`, `node.restored` | `{}` |
| `mark.entry.added` | `{ "mark": full mark without entries, "entry": entry }` — creates the mark if absent |
| `mark.planned` | full mark with empty `entries` — creates the mark if absent |
| `mark.updated` | `{ "<field>": [old, new] }` for `toward` |
| `mark.entry.updated` | `{ "entry": id, "<field>": [old, new] }` |
| `mark.removed`, `mark.restored`, `mark.entry.removed`, `mark.entry.restored` | `{ "entry"?: id }` |
| `doc.created`, `doc.updated` | front matter + body hash |
| `attachment.added`, `attachment.removed` | attachment object / `{}` |
| `day.updated` | `{ "date", "hash" }` |

Applications MAY write additional types under `x-<namespace>.`; readers MUST skip unknown types.

### 10.4 Snapshot and log

- Every change MUST be written as an event **at the moment it happens**, including immediate consequences the application performs at that moment (for example, reopening a closed node when a child is added to it).
- **Replaying the log MUST NOT create new events.**
- Readers that only need the current state MAY read the snapshot files and ignore the log.
- If snapshot and log disagree for an object that appears in the log, the log wins. Objects present in the snapshot but absent from the log (for example, written by a tool that does not keep a log) are kept as they are.

---

## 11. Merging two copies

1. **Events:** take the union of both logs, deduplicated by event `id`.
2. **Replay** the merged log ordered by `(hlc, device, id)` to produce the new snapshot.
3. **Field conflicts:** for the same field of the same object, the later event in that order wins.
4. **Marks:** marks with the same derived ID are the same mark; their entries are united by entry `id`.
5. **Cycles:** a `node.moved` that would create a cycle is skipped during replay; the event stays in the log and the application SHOULD tell the person.
6. **Invariant violations** after replay are kept and reported; the person resolves them.
7. **Removed objects** that received new content from the other copy stay removed; the application SHOULD offer to restore them.
8. **Documents** with the same `id`: the later `doc.updated` wins; the losing body SHOULD be kept as a conflict copy.

Merging the same two copies twice gives the same result.

---

## 12. Conformance

A **reader-conformant** implementation reads any valid 0.1 file, ignores and preserves unknown fields, computes effective state (6.4) and progress (9).

A **writer-conformant** implementation also keeps the invariants (6.7) for its own actions, writes an event for every change at the moment it happens, never creates events during replay, and never physically deletes data.

The repository provides JSON Schemas in `src/format/schema/`, test files in `src/format/fixtures/valid/` and `src/format/fixtures/invalid/` (each invalid case has an `expected.json`), and a reference reader and writer in TypeScript (`src/format/mapta.ts`).

---

## 13. Example

`nodes.json`:

```json
[
  { "id": "0193a5a0-0000-7000-8000-000000000001", "parent": null, "type": "goal",
    "title": "Read 100 books", "status": "active", "order": "a0",
    "target": 100, "criterion": "100 books read to the end",
    "why": "A library of my own, and remembering what I took from each book",
    "created_at": "2026-03-12T20:00:00+05:00", "updated_at": "2026-03-12T20:00:00+05:00" },

  { "id": "0193a5a0-0000-7000-8000-000000000002", "parent": "0193a5a0-0000-7000-8000-000000000001",
    "type": "leading", "weight": 1, "title": "War and Peace", "status": "active", "order": "a1",
    "created_at": "2026-11-14T21:00:00+05:00", "updated_at": "2026-11-14T21:00:00+05:00" },

  { "id": "0193a5a0-0000-7000-8000-000000000003", "parent": "0193a5a0-0000-7000-8000-000000000001",
    "type": "repeat", "repeat": "FREQ=DAILY", "title": "10 pages a day", "status": "active", "order": "a2",
    "created_at": "2026-11-02T08:00:00+05:00", "updated_at": "2026-11-02T08:00:00+05:00" },

  { "id": "0193a5a0-0000-7000-8000-000000000004", "parent": "0193a5a0-0000-7000-8000-000000000001",
    "type": "task", "title": "Read in the mornings", "status": "dropped",
    "reason": "Not getting enough sleep, moved reading to the evening", "order": "a3",
    "created_at": "2026-10-20T08:00:00+05:00", "updated_at": "2026-11-02T08:00:00+05:00",
    "closed_at": "2026-11-02T08:00:00+05:00" }
]
```

`marks.json` (one worked day on "10 pages a day", serving "War and Peace"):

```json
[
  { "id": "<uuidv5(ns, '0193a5a0-0000-7000-8000-000000000003/2026-11-30')>",
    "node": "0193a5a0-0000-7000-8000-000000000003",
    "date": "2026-11-30",
    "toward": "0193a5a0-0000-7000-8000-000000000002",
    "entries": [ { "id": "0193a5c5-0000-7000-8000-000000000011",
                   "at": "2026-11-30T21:40:00+05:00", "note": "40 pages" } ] }
]
```

Progress of "Read 100 books": 0 / 100. The mark appears on 30 November in the history of both "10 pages a day" and "War and Peace".

---

## Appendix A (informative). Behaviour of the reference application

These rules describe maptAflow. They are not required by the format.

**Closing**
- Closing changes only the node's own status; descendants become "closed with ancestor" (6.4).
- After closing, a notice "Closed along: N · View" lists open descendants (repeats first) with "Move up" (to the parent of the closed node). Not offered for direct children of a goal.
- Open `leading` nodes inside do not block closing; what they counted stays.
- Nothing closes upwards on its own. There is no automatic completion.
- When every `task` and `leading` inside a node is done, the node is gently highlighted: "Everything inside is done — close?".
- Adding or moving a node into a closed node reopens it, with a notice.
- `leading` and `goal` are closed only through the node itself, never by a tap in the to-do list.
- A goal can be closed as `done` only if its progress ≥ `target`, or if its tree has no `leading` nodes at all. `failed` and `dropped` are always available.
- Any closed node can be reopened; "Continue" on a goal = reopen + new `target`.
- A closed goal stays closed if its progress later changes; the change is visible in its history.

**Counting**
- No partial credit. To count parts, turn the leading node into a `note` and make the parts `leading`. A mark on a `leading` node counts; a mark on anything else is effort and never counts.
- Making a node `leading` asks nothing: only what happens from then on counts; its earlier marks (and an earlier `done`) stay effort.
- Every change of progress is shown in the goal's history as "before → after, because…".

**To-do and marks**
- The to-do list shows only tree nodes whose effective state is active and which are due today: `repeat` by schedule, nodes with a planned mark for today, `task` with `due` today or earlier.
- "Add to today" creates a planned mark (`mark.planned`).
- A tap in the to-do list adds an entry to today's mark; for a `task` it also sets `done`.
- Closing a `task` or `leading` as `done` by the person adds an entry to today's mark.
- Marking another day: long press, choose a date.
- A missed scheduled repeat disappears at midnight without a trace; a planned mark with no entries is not shown after its date.
- `toward` defaults to the `toward` of the previous mark of the same node.
- A `due` date is never shown in red; when it is near or past: "Due was <date> · Move · Remove due".

**View**
- Orbit of days: done marks drawn as circles around a node, 7 days by default; longer ranges as a shrinking spiral.

---

## Open questions for 0.2

- Turning a goal into a sub-goal when one workspace is pasted into another.
- A count target on a `repeat` node ("30 runs this season") without making it `leading`.
- Encryption of synced copies.
- Templates.
- Links between different workspace files.
