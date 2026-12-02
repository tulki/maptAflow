import { createResource, createSignal, For, Show } from 'solid-js';
import { isPersisted } from '../../storage/indexeddb';
import { Button } from '../components/Button';
import { useApp } from '../context';
import { pickAndLoadCopy, saveCopy } from '../copyActions';
import { titleOf } from '../describe';
import { hrefOf } from '../router';
import { strings } from '../strings';

/** Data and copies (TZ §7.11), without file binding and without the hidden list. */
export function DataScreen() {
  const app = useApp();
  const [persisted] = createResource(isPersisted);
  const [error, setError] = createSignal<string>();
  const s = () => app.store.snapshot();

  return (
    <main class="screen stack">
      <h1>{strings.data.title}</h1>

      <section class="stack" aria-labelledby="data-where">
        <h2 id="data-where">{strings.data.where}</h2>
        <p>{strings.data.inBrowser}</p>
        <p class="hint">
          {persisted() === true
            ? strings.data.persisted
            : persisted() === false
              ? strings.data.notPersisted
              : strings.data.persistUnknown}
        </p>
        <p class="hint">{strings.data.events(app.store.events().length)}</p>
      </section>

      <section class="stack" aria-labelledby="data-copies">
        <h2 id="data-copies">{strings.data.copies}</h2>
        <div class="row row--wrap">
          <Button variant="primary" onClick={() => void saveCopy(app)}>
            {strings.data.saveCopy}
          </Button>
          <Button onClick={() => void pickAndLoadCopy(app).then(setError)}>
            {strings.data.loadCopy}
          </Button>
        </div>
        <p class="hint">{strings.data.loadHint}</p>
        <Show when={error()}>
          <p class="field__error" role="alert">
            {error()}
          </p>
        </Show>
      </section>

      <Show when={app.store.violations().length > 0}>
        <section class="stack" aria-labelledby="data-issues">
          <h2 id="data-issues">{strings.data.issues}</h2>
          <ul class="plain-list">
            <For each={app.store.violations()}>
              {(v) => (
                <li>
                  {v.message}{' '}
                  <Show when={s().byId[v.ids[0] ?? '']}>
                    <a href={hrefOf({ name: 'node', id: v.ids[0]! })}>{titleOf(s(), v.ids[0])}</a>
                  </Show>
                </li>
              )}
            </For>
          </ul>
        </section>
      </Show>
    </main>
  );
}
