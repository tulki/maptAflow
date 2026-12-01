import { createSignal, onCleanup, onMount, type JSX } from 'solid-js';
import { strings } from '../strings';
import { tokenMs } from '../tokenValues';

/** Close from inside the sheet with its leave animation. */
export type CloseSheet = () => void;

/** Swipe distance that closes the sheet, px. */
const SWIPE_CLOSE = 80;
/** Clicks on the scrim right after opening come from the opening tap. */
const OPEN_GRACE_MS = 350;
/**
 * A bottom sheet (docs/design/v2 §4, §6): a modal `<dialog>` that slides up
 * over the scrim, closes on Esc, a tap on the scrim or a swipe down. On a
 * computer it is a window in the middle.
 */
export function Sheet(props: {
  labelledBy: string;
  onClose: () => void;
  /** Gets a `close` that plays the leave animation, then calls `onClose`. */
  children: (close: CloseSheet) => JSX.Element;
  /** Full height of the mockups (660–720px) or as tall as the content. */
  size?: 'tall' | 'auto';
}) {
  let dialog!: HTMLDialogElement;
  const [drag, setDrag] = createSignal(0);
  const [leaving, setLeaving] = createSignal(false);
  let startY: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  let openedAt = 0;
  onMount(() => {
    if (!dialog.open) dialog.showModal();
    openedAt = performance.now();
  });
  onCleanup(() => {
    clearTimeout(timer);
    if (dialog.open) dialog.close();
  });

  const close = () => {
    if (leaving()) return;
    setLeaving(true);
    // The sheet slides out (`--sheet-ms`) before it is removed.
    timer = setTimeout(() => props.onClose(), tokenMs('--sheet-ms', 240));
  };

  const onPointerDown = (e: PointerEvent) => {
    startY = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (startY !== null) setDrag(Math.max(0, e.clientY - startY));
  };
  const onPointerUp = () => {
    if (startY === null) return;
    startY = null;
    if (drag() > SWIPE_CLOSE) close();
    setDrag(0);
  };

  return (
    <dialog
      ref={dialog}
      class="sheet"
      classList={{ 'sheet--tall': props.size !== 'auto', 'sheet--leaving': leaving() }}
      aria-labelledby={props.labelledBy}
      style={drag() > 0 ? { transform: `translateY(${drag()}px)`, transition: 'none' } : undefined}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        // A click on the dialog box itself is a click on the scrim around the content.
        // The click that follows the tap which opened the sheet is not a request to close it.
        if (e.target === dialog && performance.now() - openedAt > OPEN_GRACE_MS) close();
      }}
    >
      <div class="sheet__inner">
        <button
          type="button"
          class="sheet__grip"
          aria-label={strings.sheet.close}
          onClick={close}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <span class="sheet__handle" aria-hidden="true" />
        </button>
        {props.children(close)}
      </div>
    </dialog>
  );
}
