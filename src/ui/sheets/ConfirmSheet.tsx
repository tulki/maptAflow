import { Sheet } from '../components/Sheet';
import { strings } from '../strings';

/** A question with «Отмена» and one action (the browser's confirm() is not used). */
export function ConfirmSheet(props: {
  title: string;
  action: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet labelledBy="confirm-title" size="auto" onClose={() => props.onClose()}>
      {(close) => (
        <div class="sheet__form">
          <h2 id="confirm-title" class="sheet__title">
            {props.title}
          </h2>
          <div class="sheet__footer sheet__footer--split">
            <button type="button" class="pill pill--outline" onClick={close}>
              {strings.reasonSheet.cancel}
            </button>
            <button
              type="button"
              class="pill pill--ink"
              onClick={() => {
                props.onConfirm();
                close();
              }}
            >
              {props.action}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
