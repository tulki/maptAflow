/**
 * The map's look, read from tokens.css: colours, fonts, sizes and durations.
 * Pixi draws with numbers, so the CSS variables are parsed once when the map
 * opens. `themeFrom` is pure (tested in Node); `readTheme` is the browser side.
 */
import { cssReader, parseColor, parseNumber, resolve, type TokenReader } from '../tokenValues';
import type { LayoutSizes } from './layout';

const COLOURS = {
  paper: '--map-paper',
  ink: '--map-ink',
  ink2: '--map-ink-2',
  ink3: '--map-ink-3',
  accent: '--map-accent',
  accentWash: '--map-accent-wash',
  accentBorder: '--map-accent-border',
  signal: '--map-signal',
  signalInk: '--map-signal-ink',
  signalSoft: '--map-signal-soft',
  curve: '--map-curve',
  curveFailed: '--map-curve-failed',
  dashed: '--map-dashed',
  pill: '--map-pill',
  pillLine: '--map-pill-line',
  stack1: '--map-stack-1',
  stack2: '--map-stack-2',
  stack3: '--map-stack-3',
} as const;

const NUMBERS = {
  goalW: '--map-root-w',
  goalH: '--map-root-h',
  resultW: '--map-result-w',
  resultH: '--map-result-h',
  stepW: '--map-step-w',
  stepH: '--map-step-h',
  folderH: '--map-folder-h',
  colGap: '--map-col-gap',
  rowGap: '--map-row-gap',
  orbit: '--map-orbit-room',
  label: '--map-label-room',
  caption: '--map-caption-room',
  glyph: '--map-glyph',
  glyphGap: '--map-glyph-gap',
  edge: '--map-edge',
  edgePath: '--map-edge-path',
  glyphLine: '--map-glyph-line',
  selectPad: '--map-select-pad',
  selectRadius: '--map-select-radius',
  pillH: '--map-pill-h',
  metaGap: '--map-meta-gap',
  reasonPad: '--map-reason-pad',
  orbitDot: '--map-orbit-dot',
  outsideAlpha: '--map-outside-alpha',
  openScale: '--map-open-scale',
  openScalePhone: '--map-open-scale-phone',
  dragAlpha: '--map-drag-alpha',
  hairline: '--hairline',
  lineStrong: '--line-strong',
  lineFocus: '--line-focus',
  fsCounter: '--fs-counter',
  fsRoot: '--fs-node-root',
  fsResult: '--fs-node-result',
  fsStep: '--fs-node-step',
  fsFolder: '--fs-node-folder',
  fsMeta: '--fs-node-meta',
  fsSmall: '--fs-2',
  fwRoot: '--fw-node-root',
  fwResult: '--fw-node-result',
  fwStep: '--fw-node-step',
  fwFolder: '--fw-node-folder',
  fwStrong: '--fw-strong',
  fwItem: '--fw-item',
  fwRegular: '--fw-regular',
  fsTitle: '--fs-4',
  lhCounter: '--lh-counter',
  lhTitle: '--lh-title',
  lhSnug: '--lh-snug',
  trackingCounter: '--tracking-counter',
  grid: '--grid',
  zoomMs: '--zoom-ms',
  zoomStepMs: '--zoom-step-ms',
  panMs: '--pan-ms',
  recacheMs: '--recache-ms',
} as const;

export type Palette = Record<keyof typeof COLOURS, number>;
export type Metrics = Record<keyof typeof NUMBERS, number>;

export interface MapTheme {
  palette: Palette;
  metrics: Metrics;
  fonts: { count: string; text: string; mono: string };
  /** Letter spacing of capitals, in em. */
  trackingCap: number;
}

export function themeFrom(read: TokenReader): MapTheme {
  const palette = {} as Palette;
  for (const [key, name] of Object.entries(COLOURS)) {
    palette[key as keyof Palette] = parseColor(resolve(read, name));
  }
  const metrics = {} as Metrics;
  for (const [key, name] of Object.entries(NUMBERS)) {
    metrics[key as keyof Metrics] = parseNumber(resolve(read, name));
  }
  return {
    palette,
    metrics,
    fonts: {
      count: resolve(read, '--font-count'),
      text: resolve(read, '--font-text'),
      mono: resolve(read, '--font-mono'),
    },
    trackingCap: Number.parseFloat(resolve(read, '--tracking-cap')) || 0,
  };
}

export function readTheme(el?: Element): MapTheme {
  return themeFrom(cssReader(el));
}

/** Sizes of the layout by kind of item, from the theme. */
export function layoutSizes(m: Metrics): LayoutSizes {
  return {
    goalW: m.goalW,
    goalH: m.goalH,
    resultW: m.resultW,
    resultH: m.resultH,
    stepW: m.stepW,
    stepH: m.stepH,
    folderH: m.folderH,
    colGap: m.colGap,
    rowGap: m.rowGap,
    orbit: m.orbit,
    label: m.label,
    caption: m.caption,
  };
}
