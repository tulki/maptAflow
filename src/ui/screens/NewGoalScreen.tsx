import { createSignal } from 'solid-js';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { useApp } from '../context';
import { navigate } from '../router';
import { strings } from '../strings';

/** New goal (TZ §7.2). After creating: the goal's tree with a hint to add a leading branch. */
export function NewGoalScreen() {
  const app = useApp();
  const [title, setTitle] = createSignal('');
  const [criterion, setCriterion] = createSignal('');
  const [target, setTarget] = createSignal('1');
  const [why, setWhy] = createSignal('');
  const [error, setError] = createSignal<string>();

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const result = await app.commands.createGoal({
      title: title(),
      criterion: criterion(),
      target: Number(target()),
      why: why(),
    });
    if (!result.ok) return setError(result.error.message);
    navigate({ name: 'node', id: result.events[0]!.target, hint: 'firstLeading' });
  };

  return (
    <main class="screen">
      <form class="stack" onSubmit={(e) => void submit(e)}>
        <h1>{strings.newGoal.title}</h1>
        <Field
          label={strings.newGoal.what}
          value={title()}
          required
          onInput={(e) => setTitle(e.currentTarget.value)}
        />
        <Field
          label={strings.newGoal.criterion}
          hint={strings.newGoal.criterionHint}
          value={criterion()}
          required
          onInput={(e) => setCriterion(e.currentTarget.value)}
        />
        <Field
          label={strings.newGoal.target}
          hint={strings.newGoal.targetHint}
          type="number"
          inputmode="numeric"
          min="1"
          step="1"
          value={target()}
          required
          onInput={(e) => setTarget(e.currentTarget.value)}
        />
        <Field
          multiline
          label={strings.newGoal.why}
          rows={3}
          value={why()}
          onInput={(e) => setWhy(e.currentTarget.value)}
        />
        <p class="field__error" role="alert">
          {error()}
        </p>
        <Button type="submit" variant="primary">
          {strings.newGoal.create}
        </Button>
      </form>
    </main>
  );
}
