import { createSignal, For, Match, Show, Switch } from 'solid-js';
import type { Id, LocalDate, Node } from '../../core/model';
import { visibleEntries } from '../../core/state';
import { buzz, withUndo } from '../actions';
import { CameraIcon, CheckIcon } from '../components/Icons';
import { Sheet, type CloseSheet } from '../components/Sheet';
import { useApp } from '../context';
import { titleOf } from '../describe';
import { dayMonth, partOfDay, shortDate, shortTime } from '../format';
import { strings } from '../strings';
import { liveMark, towardOptions } from './logic';

type View = 'main' | 'toward' | 'otherDay';

/**
 * Шторка отметки (docs/design/v2 §4): the day's entries with notes, photo
 * (stage M6), "на что работало", another day, closing, "Ещё раз сегодня".
 */
export function MarkSheet(props: {
  nodeId: Id;
  date: LocalDate;
  onClose: () => void;
  onCloseItem: () => void;
}) {
  const app = useApp();
  const node = () => app.store.snapshot().byId[props.nodeId] as Node | undefined;
  const mark = () => liveMark(app.store.snapshot(), props.nodeId, props.date);
  const entries = () => {
    const m = mark();
    return m ? visibleEntries(m) : [];
  };
  const [view, setView] = createSignal<View>('main');
  /** Edited notes by entry ID; `''` key is the note of a new entry. */
  const [drafts, setDrafts] = createSignal<Record<string, string>>({});
  const draft = (key: string, initial: string) => drafts()[key] ?? initial;
  const setDraft = (key: string, value: string) => setDrafts({ ...drafts(), [key]: value });

  const repeatable = () =>
    (node()?.type === 'repeat' || node()?.type === 'leading') && entries().length > 0;

  const saveNotes = async () => {
    const m = mark();
    for (const [key, value] of Object.entries(drafts())) {
      if (key === '') continue;
      const entry = entries().find((e) => e.id === key);
      if (m && entry && (entry.note ?? '') !== value) {
        await app.commands.editEntry(m.id, key, { note: value });
      }
    }
    const fresh = drafts()['']?.trim();
    if (entries().length === 0 && fresh) {
      const [id, title] = [props.nodeId, node()?.title ?? ''];
      const result = await withUndo(app, strings.toast.done(title), [
        () => app.commands.markDone(id, { note: fresh, fromTodo: true }),
      ]);
      if (result.ok) buzz();
    }
  };

  const finish = async (close: CloseSheet) => {
    await saveNotes();
    close();
  };

  const again = async (close: CloseSheet) => {
    await saveNotes();
    const [id, title] = [props.nodeId, node()?.title ?? ''];
    const result = await withUndo(app, strings.toast.done(title), [
      () => app.commands.markDone(id, {}),
    ]);
    if (result.ok) {
      buzz();
      close();
    }
  };

  const chooseToward = async (toward: Id | null) => {
    if (!mark()) await app.commands.planToday(props.nodeId);
    const m = liveMark(app.store.snapshot(), props.nodeId, props.date);
    if (m) await app.commands.setToward(m.id, toward);
    setView('main');
  };

  // eslint-disable-next-line solid/reactivity -- a starting value for the date input
  const [otherDay, setOtherDay] = createSignal(props.date);
  const markOtherDay = async () => {
    const [id, day] = [props.nodeId, otherDay()];
    const result = await withUndo(app, strings.toast.markedDay(shortDate(day)), [
      () => app.commands.markDone(id, { date: day }),
    ]);
    if (result.ok) {
      buzz();
      setView('main');
    }
  };

  return (
    <Sheet labelledBy="mark-title" onClose={() => props.onClose()}>
      {(close) => (
        <Show when={node()}>
          {(n) => (
            <>
              <div>
                <p class="cap">{strings.markSheet.date(dayMonth(props.date))}</p>
                <h2 id="mark-title" class="sheet__title">
                  {n().title}
                </h2>
              </div>

              <Switch>
                <Match when={view() === 'main'}>
                  <div class="card card--box">
                    <Show
                      when={entries().length > 0}
                      fallback={
                        <>
                          <p class="entry-head">
                            <span class="check__circle check__circle--small" aria-hidden="true" />
                            {strings.markSheet.notMarked}
                          </p>
                          <NoteField
                            id="mark-note-new"
                            value={draft('', '')}
                            onInput={(v) => setDraft('', v)}
                          />
                        </>
                      }
                    >
                      <For each={entries()}>
                        {(entry) => (
                          <>
                            <p class="entry-head">
                              <span class="entry-head__tick" aria-hidden="true">
                                <CheckIcon size={13} />
                              </span>
                              {strings.markSheet.entry(
                                strings.markSheet.partOfDay[partOfDay(entry.at)],
                                shortTime(entry.at),
                              )}
                            </p>
                            <NoteField
                              id={`mark-note-${entry.id}`}
                              value={draft(entry.id, entry.note ?? '')}
                              onInput={(v) => setDraft(entry.id, v)}
                            />
                          </>
                        )}
                      </For>
                    </Show>
                    <div class="photos">
                      <button
                        type="button"
                        class="photo-add"
                        disabled
                        title={strings.markSheet.photoSoon}
                      >
                        <CameraIcon />
                        {strings.markSheet.photo}
                        <span class="visually-hidden">. {strings.markSheet.photoSoon}</span>
                      </button>
                    </div>
                  </div>

                  <div class="card card--list">
                    <Show when={n().type === 'repeat'}>
                      <button type="button" class="list-row" onClick={() => setView('toward')}>
                        {strings.markSheet.toward}
                        <span class="list-row__value list-row__value--accent">
                          {mark()?.toward
                            ? titleOf(app.store.snapshot(), mark()?.toward)
                            : strings.markSheet.towardNone}{' '}
                          ›
                        </span>
                      </button>
                    </Show>
                    <button type="button" class="list-row" onClick={() => setView('otherDay')}>
                      {strings.markSheet.otherDay}
                      <span class="list-row__value">›</span>
                    </button>
                    <Show when={n().type === 'task' && (n() as { due?: string }).due}>
                      {(due) => (
                        <button
                          type="button"
                          class="list-row"
                          onClick={() => void app.commands.setDue(props.nodeId, null)}
                        >
                          {strings.markSheet.clearDue(shortDate(due()))}
                        </button>
                      )}
                    </Show>
                    <Show when={(n() as { status?: string }).status === 'active'}>
                      <button
                        type="button"
                        class="list-row"
                        onClick={() => void saveNotes().then(() => props.onCloseItem())}
                      >
                        {strings.markSheet.closeItem}
                        <span class="list-row__value">›</span>
                      </button>
                    </Show>
                  </div>

                  <div class="sheet__footer sheet__footer--split">
                    <Show when={repeatable()}>
                      <button
                        type="button"
                        class="pill pill--outline"
                        onClick={() => void again(close)}
                      >
                        {strings.markSheet.again}
                      </button>
                    </Show>
                    <button
                      type="button"
                      class="pill pill--accent"
                      onClick={() => void finish(close)}
                    >
                      {strings.markSheet.done}
                    </button>
                  </div>
                </Match>

                <Match when={view() === 'toward'}>
                  <div class="card card--list" role="radiogroup" aria-labelledby="toward-title">
                    <p id="toward-title" class="cap list-cap">
                      {strings.markSheet.towardTitle}
                    </p>
                    <For each={[null, ...towardOptions(app.store.snapshot(), props.nodeId)]}>
                      {(option) => (
                        <button
                          type="button"
                          role="radio"
                          class="list-row"
                          aria-checked={(mark()?.toward ?? null) === (option?.id ?? null)}
                          onClick={() => void chooseToward(option?.id ?? null)}
                        >
                          {option ? option.title : strings.markSheet.towardNone}
                          <Show when={(mark()?.toward ?? null) === (option?.id ?? null)}>
                            <span class="list-row__value list-row__value--accent">
                              <CheckIcon />
                            </span>
                          </Show>
                        </button>
                      )}
                    </For>
                  </div>
                  <div class="sheet__footer">
                    <button
                      type="button"
                      class="pill pill--outline"
                      onClick={() => setView('main')}
                    >
                      {strings.markSheet.back}
                    </button>
                  </div>
                </Match>

                <Match when={view() === 'otherDay'}>
                  <div class="card card--box">
                    <label class="sheet__label" for="other-day">
                      {strings.markSheet.otherDayLabel}
                    </label>
                    <input
                      id="other-day"
                      class="text-input"
                      type="date"
                      max={props.date}
                      value={otherDay()}
                      onInput={(e) => setOtherDay(e.currentTarget.value)}
                    />
                  </div>
                  <div class="sheet__footer sheet__footer--split">
                    <button
                      type="button"
                      class="pill pill--outline"
                      onClick={() => setView('main')}
                    >
                      {strings.markSheet.back}
                    </button>
                    <button
                      type="button"
                      class="pill pill--accent"
                      disabled={otherDay() === ''}
                      onClick={() => void markOtherDay()}
                    >
                      {strings.markSheet.otherDaySubmit}
                    </button>
                  </div>
                </Match>
              </Switch>
            </>
          )}
        </Show>
      )}
    </Sheet>
  );
}

function NoteField(props: { id: string; value: string; onInput: (value: string) => void }) {
  return (
    <>
      <label class="sheet__label" for={props.id}>
        {strings.markSheet.note}
      </label>
      <textarea
        id={props.id}
        class="text-input"
        rows={2}
        value={props.value}
        onInput={(e) => props.onInput(e.currentTarget.value)}
      />
    </>
  );
}
