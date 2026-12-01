/** Inline icons of the v2 mockups. Decorative: always `aria-hidden`. */
import type { GlyphShape, GlyphState } from '../goal/look';

export function DotsIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
      <circle cx="5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="19" cy="12" r="1.8" />
    </svg>
  );
}

export function CheckIcon(props: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={props.size ?? 15}
      height={props.size ?? 15}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="3"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

export function RepeatIcon() {
  return (
    <svg
      aria-hidden="true"
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2.2"
      stroke-linecap="round"
    >
      <path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5" />
    </svg>
  );
}

export function StarIcon() {
  return (
    <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" />
    </svg>
  );
}

export function PlusIcon() {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2.4"
      stroke-linecap="round"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2.2"
      stroke-linecap="round"
    >
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </svg>
  );
}

export function CameraIcon() {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linejoin="round"
    >
      <path d="M4 8h3l2-2.5h6L17 8h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}

/**
 * The glyph of a node (docs/design/v3/README.md): shape by type, state by
 * colour. Decorative: the status is written for screen readers next to it.
 * Colours come from the `.glyph--*` rules of styles.css.
 */
export function Glyph(props: { shape: GlyphShape; state: GlyphState | 'marked' }) {
  const filled = () => props.state === 'done' || props.state === 'marked';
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
      {props.shape === 'square' && (
        <rect class="glyph__shape" x="2.25" y="2.25" width="15.5" height="15.5" rx="4.5" />
      )}
      {filled() && <path class="glyph__check" d="M6.2 10.3L8.8 12.9L14 7.3" />}
      {props.state === 'failed' && <path class="glyph__mark" d="M6.8 10H13.2" />}
      {props.state === 'next' && props.shape === 'circle' && (
        <circle class="glyph__dot" cx="10" cy="10" r="2.2" />
      )}
      {props.shape === 'square' && !filled() && props.state !== 'failed' && (
        <g class="glyph__mark">
          <path d="M6.4 8.2C6.4 7.1 7.2 6.3 8.3 6.3H13.5M13.5 6.3L11.8 4.7M13.5 6.3L11.8 7.9" />
          <path d="M13.6 11.8C13.6 12.9 12.8 13.7 11.7 13.7H6.5M6.5 13.7L8.2 12.1M6.5 13.7L8.2 15.3" />
        </g>
      )}
    </svg>
  );
}
