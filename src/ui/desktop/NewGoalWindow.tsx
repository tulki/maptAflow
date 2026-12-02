import { createSignal, For, Match, Show, Switch } from 'solid-js';
import type { MaptaEvent } from '../../core/model';
import { Sheet } from '../components/Sheet';
import { useApp } from '../context';
import {
  canGoOn,
  emptyDraft,
  parseTarget,
  stepTarget,
  type NewGoalDraft,
  type NewGoalStep,
} from '../goal/newGoal';
import { navigate } from '../router';
import { strings } from '../strings';
import { pushToast } from '../toasts';

const STEPS: NewGoalStep[] = [0, 1, 2];

/** Each question puts the cursor into its answer (the `autofocus` attribute works only on load). */
const focusSoon = (el: HTMLElement) => queueMicrotask(() => el.focus());

/**
 * «Новая цель» (docs/design/v2 §5): a window in the middle with three
 * questions one at a time: what for, how you will know, why.
 */
export function NewGoalWindow(props: { onClose: () => void }) {
  const app = useApp();
  const [step, setStep] = createSignal<NewGoalStep>(0);
  const [draft, setDraft] = createSignal<NewGoalDraft>(emptyDraft());
  const [error, setError] = createSignal<string>();
  const patch = (change: Partial<NewGoalDraft>) => {
    setDraft({ ...draft(), ...change });
    setError(undefined);
  };

  const next = async (close: () => void) => {
    if (!canGoOn(draft(), step())) return;
    if (step() < 2) {
      setStep((step() + 1) as NewGoalStep);
      return;
    }
    const d = draft();
    const result = await app.commands.createGoal({
      title: d.title,
      criterion: d.criterion,
      target: d.target,
      why: d.why,
    });
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    const goal = result.events.find((e: MaptaEvent) => e.type === 'node.created');
    pushToast({ text: strings.toast.goalCreated(d.title.trim()) });
    close();
    if (goal) navigate({ name: 'goal', id: goal.target });
  };

  return (
    <Sheet labelledBy="new-goal-title" onClose={() => props.onClose()}>
      {(close) => (
        <form
          class="sheet__form new-goal"
          onSubmit={(e) => {
            e.preventDefault();
            void next(close);
          }}
        >
          <div class="new-goal__top">
            <button
              type="button"
              class="icon-button new-goal__back"
              aria-label={step() === 0 ? strings.newGoal.close : strings.newGoal.back}
              onClick={() => (step() === 0 ? close() : setStep((step() - 1) as NewGoalStep))}
            >
              {strings.icons.back}
            </button>
            <span class="dashes" aria-label={strings.newGoal.stepOf(step() + 1, STEPS.length)}>
              <For each={STEPS}>
                {(s) => (
                  <span class="dashes__dash" classList={{ 'dashes__dash--on': s <= step() }} />
                )}
              </For>
            </span>
            <span class="new-goal__spacer" />
          </div>

          <div>
            <Show when={step() > 0}>
              <p class="cap">{draft().title}</p>
            </Show>
            <h2 id="new-goal-title" class="new-goal__question">
              {[strings.newGoal.what, strings.newGoal.criterion, strings.newGoal.why][step()]}
            </h2>
            <p class="new-goal__hint">
              {
                [strings.newGoal.whatHint, strings.newGoal.criterionHint, strings.newGoal.whyHint][
                  step()
                ]
              }
            </p>
          </div>

          <Switch>
            <Match when={step() === 0}>
              <input
                class="line-input"
                aria-label={strings.newGoal.whatLabel}
                value={draft().title}
                ref={focusSoon}
                onInput={(e) => patch({ title: e.currentTarget.value })}
              />
            </Match>
            <Match when={step() === 1}>
              <input
                class="line-input"
                aria-label={strings.newGoal.criterionLabel}
                value={draft().criterion}
                ref={focusSoon}
                onInput={(e) => patch({ criterion: e.currentTarget.value })}
              />
              <div>
                <div class="counter-card">
                  <span>{strings.newGoal.target}</span>
                  <span class="stepper stepper--large">
                    <button
                      type="button"
                      aria-label={strings.newGoal.less}
                      disabled={draft().target <= 1}
                      onClick={() => patch({ target: stepTarget(draft().target, -1) })}
                    >
                      −
                    </button>
                    <input
                      class="stepper__value"
                      inputmode="numeric"
                      aria-label={strings.newGoal.targetLabel}
                      value={String(draft().target)}
                      onChange={(e) => {
                        const target = parseTarget(e.currentTarget.value, draft().target);
                        e.currentTarget.value = String(target);
                        patch({ target });
                      }}
                    />
                    <button
                      type="button"
                      aria-label={strings.newGoal.more}
                      onClick={() => patch({ target: stepTarget(draft().target, 1) })}
                    >
                      +
                    </button>
                  </span>
                </div>
                <p class="new-goal__note">{strings.newGoal.targetHint}</p>
              </div>
              <div>
                <p class="cap new-goal__examples">{strings.newGoal.examples}</p>
                <div class="chip-row">
                  <For each={strings.newGoal.examplesList}>
                    {(example) => (
                      <button
                        type="button"
                        class="example-chip"
                        onClick={() =>
                          patch({ criterion: example.criterion, target: example.target })
                        }
                      >
                        {example.criterion}
                      </button>
                    )}
                  </For>
                </div>
              </div>
            </Match>
            <Match when={step() === 2}>
              <textarea
                class="text-input text-input--plain"
                rows={4}
                aria-label={strings.newGoal.whyLabel}
                value={draft().why}
                ref={focusSoon}
                onInput={(e) => patch({ why: e.currentTarget.value })}
              />
            </Match>
          </Switch>

          <Show when={error()}>
            <p class="sheet__error" role="alert">
              {error()}
            </p>
          </Show>

          <div class="sheet__footer">
            <button type="submit" class="pill pill--accent" disabled={!canGoOn(draft(), step())}>
              {step() === 2 ? strings.newGoal.create : strings.newGoal.next}
            </button>
          </div>
        </form>
      )}
    </Sheet>
  );
}
