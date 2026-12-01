import { createResource, createSignal, For, Show } from 'solid-js';
import { isPersisted } from '../../storage/indexeddb';
import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { useApp } from '../context';
import { pickAndLoadCopy, saveCopy } from '../copyActions';
import { titleOf } from '../describe';
import { shortDate } from '../format';
import { hrefOf } from '../router';
import { settings, updateSettings } from '../settings';
import { strings } from '../strings';

/** Data and settings (TZ §7.11), without file binding. */
export function DataScreen() {
  const app = useApp();
  const [persisted] = createResource(isPersisted);
  const [error, setError] = createSignal<string>();
  const s = () => app.store.snapshot();
  const hiddenNodes = () => Object.values(s().byId).filter((n) => n.removed);
  const hiddenMarks = () => Object.values(s().marks).filter((m) => m.removed);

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

      <section class="stack" aria-labelledby="data-hidden">
        <h2 id="data-hidden">{strings.data.hiddenTitle}</h2>
        <Show
          when={hiddenNodes().length + hiddenMarks().length > 0}
          fallback={<p class="hint">{strings.data.noHidden}</p>}
        >
          <Show when={hiddenNodes().length > 0}>
            <h3>{strings.data.hiddenNodes}</h3>
            <ul class="plain-list">
              <For each={hiddenNodes()}>
                {(n) => (
                  <li class="row row--between">
                    <span>
                      {n.title} <span class="hint">· {strings.types[n.type]}</span>
                    </span>
                    <Button onClick={() => void app.commands.restore(n.id)}>
                      {strings.data.restore}
                    </Button>
                  </li>
                )}
              </For>
            </ul>
          </Show>
          <Show when={hiddenMarks().length > 0}>
            <h3>{strings.data.hiddenMarks}</h3>
            <ul class="plain-list">
              <For each={hiddenMarks()}>
                {(m) => (
                  <li class="row row--between">
                    <span>{strings.data.markLine(titleOf(s(), m.node), shortDate(m.date))}</span>
                    <Button onClick={() => void app.commands.restoreMark(m.id)}>
                      {strings.data.restore}
                    </Button>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </Show>
      </section>

      <section class="stack" aria-labelledby="data-settings">
        <h2 id="data-settings">{strings.data.settings}</h2>
        <fieldset class="chips">
          <legend>{strings.data.orbit}</legend>
          <For each={[7, 30] as const}>
            {(days) => (
              <Chip
                label={strings.data.orbitDays(days)}
                pressed={settings().orbitDays === days}
                onToggle={() => updateSettings({ orbitDays: days })}
              />
            )}
          </For>
        </fieldset>
        <label class="checkbox">
          <input
            type="checkbox"
            checked={settings().showGoalEntry}
            onChange={(e) => updateSettings({ showGoalEntry: e.currentTarget.checked })}
          />
          {strings.data.showEntry}
        </label>
      </section>
    </main>
  );
}
