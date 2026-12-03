import { DEFAULT_WEIGHT, type Id } from '../../core/model';
import { occurrences } from '../../core/progress';
import { Sheet } from '../components/Sheet';
import { useApp } from '../context';
import { strings } from '../strings';

/**
 * «Засчитать?» (docs/design/v2 §4, model K3) instead of `confirm()`: a marked
 * or done пункт becomes a result, and every time it happened counts.
 */
export function CountSheet(props: { nodeId: Id; onConfirm: () => void; onClose: () => void }) {
  const app = useApp();
  const title = () => app.store.snapshot().byId[props.nodeId]?.title ?? '';
  const times = () => {
    const node = app.store.snapshot().byId[props.nodeId];
    return node ? occurrences(app.store.snapshot(), node) : 0;
  };
  let confirmed = false;
  return (
    <Sheet
      labelledBy="count-title"
      size="auto"
      onClose={() => (confirmed ? props.onConfirm() : props.onClose())}
    >
      {(close) => (
        <>
          <h2 id="count-title" class="sheet__title">
            {strings.node.countTitle}
          </h2>
          <p class="sheet__text">{strings.node.countText(title(), times() * DEFAULT_WEIGHT)}</p>
          <div class="sheet__footer sheet__footer--split">
            <button type="button" class="pill pill--outline" onClick={close}>
              {strings.node.countNo}
            </button>
            <button
              type="button"
              class="pill pill--accent"
              onClick={() => {
                confirmed = true;
                close();
              }}
            >
              {strings.node.countYes}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}
