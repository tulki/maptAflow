import { createSignal, For, Show } from 'solid-js';
import type { Id, Node } from '../../core/model';
import { Button } from '../components/Button';
import { Field, SelectField } from '../components/Field';
import { useApp } from '../context';
import { strings } from '../strings';

/** Markdown documents of an item (TZ §7.5), opened from "Документы" in the panel. */
export function Docs(props: { node: Node }) {
  const app = useApp();
  const docs = () =>
    Object.values(app.store.snapshot().docs).filter((d) => d.node === props.node.id);
  const [editing, setEditing] = createSignal<Id | 'new'>();
  return (
    <section class="stack panel-sub" aria-label={strings.node.docs}>
      <Show when={docs().length > 0} fallback={<p class="hint">{strings.node.noDocs}</p>}>
        <ul class="plain-list">
          <For each={docs()}>
            {(doc) => (
              <li>
                <button type="button" class="link-button" onClick={() => setEditing(doc.id)}>
                  {doc.title ?? strings.node.untitled}
                </button>{' '}
                <span class="hint">· {strings.node.docKinds[doc.kind] ?? doc.kind}</span>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Show
        when={editing()}
        fallback={<Button onClick={() => setEditing('new')}>{strings.node.newDoc}</Button>}
      >
        {(id) => (
          <DocEditor nodeId={props.node.id} docId={id()} onDone={() => setEditing(undefined)} />
        )}
      </Show>
    </section>
  );
}

function DocEditor(props: { nodeId: Id; docId: Id | 'new'; onDone: () => void }) {
  const app = useApp();
  const existing = () =>
    props.docId === 'new' ? undefined : app.store.snapshot().docs[props.docId];
  const [title, setTitle] = createSignal(existing()?.title ?? '');
  const [kind, setKind] = createSignal<string>(existing()?.kind ?? 'reference');
  const [body, setBody] = createSignal(
    existing() ? (app.store.snapshot().texts[existing()!.hash] ?? '') : '',
  );
  const save = async (event: SubmitEvent) => {
    event.preventDefault();
    const doc = existing();
    if (doc) await app.commands.editDoc(doc.id, { title: title(), body: body() });
    else
      await app.commands.createDoc(props.nodeId, {
        kind: kind() as 'reference',
        title: title(),
        body: body(),
      });
    props.onDone();
  };
  return (
    <form class="stack doc-editor" onSubmit={(e) => void save(e)}>
      <Field
        label={strings.node.docTitle}
        value={title()}
        onInput={(e) => setTitle(e.currentTarget.value)}
      />
      <Show when={!existing()}>
        <SelectField
          label={strings.node.docKind}
          value={kind()}
          onChange={(e) => setKind(e.currentTarget.value)}
        >
          <For each={Object.entries(strings.node.docKinds)}>
            {([value, label]) => <option value={value}>{label}</option>}
          </For>
        </SelectField>
      </Show>
      <Field
        multiline
        rows={8}
        label={strings.node.docBody}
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
