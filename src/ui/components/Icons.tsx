/** Inline icons. Decorative: always `aria-hidden`. */
import type { GlyphShape, GlyphState } from '../goal/look';

/**
 * The glyph of a node (docs/design/v3/README.md): пункт — circle, result —
 * diamond; filled when marked on the day shown, sienna when failed. Decorative: the status is written for screen
 * readers next to it. Colours come from the `.glyph--*` rules of styles.css.
 */
export function Glyph(props: { shape: GlyphShape; state: GlyphState }) {
  return (
    <svg
      aria-hidden="true"
      class={`glyph glyph--${props.state}`}
      viewBox="0 0 20 20"
      fill="none"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      {props.shape === 'circle' && <circle class="glyph__shape" cx="10" cy="10" r="8" />}
      {props.shape === 'diamond' && (
        <path class="glyph__shape" d="M10 1.8L18.2 10L10 18.2L1.8 10Z" />
      )}
      {props.state === 'failed' && <path class="glyph__mark" d="M6.8 10H13.2" />}
    </svg>
  );
}
