import { createSignal, For, Show } from 'solid-js';
import type { Id, Node } from '../../core/model';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { useApp } from '../context';
import { strings } from '../strings';
import { longNotesOf } from './logic';

/**
 * «Заметки» of a node (TZ §7.4): the short note (`notes`) and under it the
 * long notes — documents (SPEC 8.1) shown without their kind. A new long
 * note is a document of kind `reference`; an older one keeps its kind.
 */
export function Notes(props: { node: Node }) {
  const app = useApp();
  const long = () => longNotesOf(app.store.snapshot().docs, props.node.id);
  const [editing, setEditing] = createSignal<Id | 'new'>();
  return (
    <section class="stack panel-sub" aria-label={strings.notes.title}>
      <textarea
        class="text-input text-input--plain"
        rows={3}
        aria-label={strings.notes.short}
        placeholder={strings.notes.shortPlaceholder}
        value={props.node.notes ?? ''}
        onChange={(e) => void app.commands.editNotes(props.node.id, e.currentTarget.value)}
      />
      <Show when={long().length > 0}>
        <ul class="plain-list" aria-label={strings.notes.long}>
          <For each={long()}>
            {(doc) => (
              <li>
                <button type="button" class="link-button" onClick={() => setEditing(doc.id)}>
                  {doc.title || strings.notes.untitled}
                </button>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Show
        when={editing()}
        fallback={<Button onClick={() => setEditing('new')}>{strings.notes.add}</Button>}
      >
        {(id) => (
          <LongNoteEditor
            nodeId={props.node.id}
            docId={id()}
            onDone={() => setEditing(undefined)}
          />
        )}
      </Show>
    </section>
  );
}

function LongNoteEditor(props: { nodeId: Id; docId: Id | 'new'; onDone: () => void }) {
  const app = useApp();
  const existing = () =>
    props.docId === 'new' ? undefined : app.store.snapshot().docs[props.docId];
  const [title, setTitle] = createSignal(existing()?.title ?? '');
  const [body, setBody] = createSignal(
    existing() ? (app.store.snapshot().texts[existing()!.hash] ?? '') : '',
  );
  const save = async (event: SubmitEvent) => {
    event.preventDefault();
    const doc = existing();
    // The kind is not chosen any more: a new long note is `reference`, an old one keeps its own.
    if (doc) await app.commands.editDoc(doc.id, { title: title(), body: body() });
    else
      await app.commands.createDoc(props.nodeId, {
        kind: 'reference',
        title: title(),
        body: body(),
      });
    props.onDone();
  };
  return (
    <form class="stack doc-editor" onSubmit={(e) => void save(e)}>
      <Field
        label={strings.notes.longTitle}
        value={title()}
        onInput={(e) => setTitle(e.currentTarget.value)}
      />
      <Field
        multiline
        rows={8}
        label={strings.notes.longBody}
        value={body()}
        onInput={(e) => setBody(e.currentTarget.value)}
      />
      <div class="row">
        <Button type="submit" variant="primary">
          {strings.common.save}
        </Button>
        <Button variant="quiet" onClick={() => props.onDone()}>
          {strings.common.cancel}
        </Button>
      </div>
    </form>
  );
}
