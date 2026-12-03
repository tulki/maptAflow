import { createSignal, Match, Show, Switch } from 'solid-js';
import { deliverCopy } from '../../app/copies';
import { saveCopyThenWipe } from '../../app/wipe';
import { Sheet } from '../components/Sheet';
import { useApp } from '../context';
import type { WipeSummary } from '../data/wipeSummary';
import { strings } from '../strings';

type Step =
  | { kind: 'ask'; note?: string }
  | { kind: 'busy'; text: string }
  | { kind: 'download'; file: string; answer: (ok: boolean) => void };

/**
 * «Стереть всё на этом устройстве» (TZ §7.9): what goes, that it cannot be
 * undone; «Сохранить копию и стереть» wipes only once the copy is kept.
 * After the wipe the app reloads the page.
 */
export function WipeSheet(props: { summary: WipeSummary; onClose: () => void }) {
  const app = useApp();
  const t = strings.wipe;
  const [step, setStep] = createSignal<Step>({ kind: 'ask' });
  const message = (error: unknown) => (error as Error)?.message ?? String(error);

  async function wipe() {
    setStep({ kind: 'busy', text: t.wiping });
    try {
      await app.wipe();
    } catch (error) {
      setStep({ kind: 'ask', note: t.wipeFailed(message(error)) });
      throw error;
    }
  }

  async function saveAndWipe() {
    setStep({ kind: 'busy', text: t.copying });
    const file = app.copies.copyFileName();
    let wiping = false;
    try {
      const result = await saveCopyThenWipe({
        makeCopy: () => app.copies.saveCopy(),
        deliver: (makeCopy) => deliverCopy(makeCopy, file),
        confirmDownloaded: () =>
          new Promise<boolean>((answer) => setStep({ kind: 'download', file, answer })),
        wipe: () => {
          wiping = true;
          return wipe();
        },
      });
      if (result === 'kept') setStep({ kind: 'ask', note: t.kept });
    } catch (error) {
      if (!wiping) setStep({ kind: 'ask', note: t.copyFailed(message(error)) });
    }
  }

  const empty = () => props.summary.goals === 0 && props.summary.days === 0;

  return (
    <Sheet labelledBy="wipe-title" size="auto" onClose={() => props.onClose()}>
      {(close) => (
        <div class="sheet__form">
          <h2 id="wipe-title" class="sheet__title">
            {t.ask}
          </h2>
          <p class="sheet__text">
            {empty() ? t.nothing : t.lose(props.summary.goals, props.summary.days)}
          </p>
          <p class="sheet__text">{t.noUndo}</p>
          <Switch>
            <Match when={step().kind === 'busy' && (step() as Extract<Step, { kind: 'busy' }>)}>
              {(s) => (
                <p class="sheet__hint" role="status">
                  {s().text}
                </p>
              )}
            </Match>
            <Match
              when={step().kind === 'download' && (step() as Extract<Step, { kind: 'download' }>)}
            >
              {(s) => (
                <>
                  <p class="sheet__hint" role="status">
                    {t.checkDownload(s().file)}
                  </p>
                  <div class="sheet__footer sheet__footer--stack">
                    <button type="button" class="pill pill--ink" onClick={() => s().answer(true)}>
                      {t.downloaded}
                    </button>
                    <button
                      type="button"
                      class="pill pill--outline"
                      onClick={() => {
                        s().answer(false);
                        close();
                      }}
                    >
                      {t.keep}
                    </button>
                  </div>
                </>
              )}
            </Match>
            <Match when={step().kind === 'ask' && (step() as Extract<Step, { kind: 'ask' }>)}>
              {(s) => (
                <>
                  <Show when={s().note}>
                    <p class="sheet__hint" role="status">
                      {s().note}
                    </p>
                  </Show>
                  <div class="sheet__footer sheet__footer--stack">
                    <button type="button" class="pill pill--ink" onClick={() => void saveAndWipe()}>
                      {t.saveAndWipe}
                    </button>
                    <button
                      type="button"
                      class="pill pill--outline"
                      onClick={() => void wipe().catch(() => {})}
                    >
                      {t.wipeOnly}
                    </button>
                    <button type="button" class="pill pill--outline" onClick={close}>
                      {t.cancel}
                    </button>
                  </div>
                </>
              )}
            </Match>
          </Switch>
        </div>
      )}
    </Sheet>
  );
}
