/**
 * The map's look, read from tokens.css: colours, fonts, sizes and durations.
 * Pixi draws with numbers, so the CSS variables are parsed once when the map
 * opens. `themeFrom` is pure (tested in Node); `readTheme` is the browser side.
 */
import { cssReader, parseColor, parseNumber, resolve, type TokenReader } from '../tokenValues';
import type { LayoutSizes } from './layout';

const COLOURS = {
  bg: '--bg',
  surface: '--surface',
  ink: '--ink',
  ink2: '--ink-2',
  line: '--line',
  lineSoft: '--line-soft',
  control: '--control',
  control2: '--control-2',
  accent: '--accent',
  accentSoft: '--accent-soft',
  done: '--done',
  doneSoft: '--done-soft',
  signal: '--signal',
  signalSoft: '--signal-soft',
  onAccent: '--on-accent',
  goalStripe: '--goal-stripe',
  goalLine: '--goal-line',
  resultLine: '--result-line',
  stepLine: '--step-line',
  edge: '--edge',
  edgeDone: '--edge-done',
  statusDone: '--status-done',
  statusFailed: '--status-failed',
  statusFailedBg: '--status-failed-bg',
  statusDropped: '--status-dropped',
  mutedInk: '--muted-ink',
  mutedLine: '--muted-line',
  mutedFill: '--muted-fill',
} as const;

const NUMBERS = {
  goalW: '--map-goal-w',
  goalH: '--map-goal-h',
  goalRadius: '--map-goal-radius',
  goalStripe: '--map-goal-stripe',
  resultW: '--map-result-w',
  resultH: '--map-result-h',
  resultRadius: '--map-result-radius',
  stepW: '--map-step-w',
  stepH: '--map-step-h',
  stepRadius: '--map-step-radius',
  folderH: '--map-folder-h',
  colGap: '--map-col-gap',
  rowGap: '--map-row-gap',
  orbit: '--map-orbit-room',
  label: '--map-label-room',
  caption: '--map-caption-room',
  edge: '--map-edge',
  icon: '--map-icon',
  statusDot: '--map-status-dot',
  padX: '--map-pad-x',
  outsideAlpha: '--map-outside-alpha',
  dragAlpha: '--map-drag-alpha',
  hairline: '--hairline',
  lineStrong: '--line-strong',
  lineFocus: '--line-focus',
  radiusS: '--radius-s',
  radiusPill: '--radius-pill',
  fsGoal: '--fs-node-goal',
  fsResult: '--fs-node-result',
  fsStep: '--fs-node-step',
  fsFolder: '--fs-node-folder',
  fsMeta: '--fs-node-meta',
  fsCap: '--fs-cap',
  fsSmall: '--fs-small',
  fwGoal: '--fw-node-goal',
  fwResult: '--fw-node-result',
  fwStep: '--fw-node-step',
  fwFolder: '--fw-node-folder',
  fwStrong: '--fw-strong',
  fwItem: '--fw-item',
  lhTitle: '--lh-title',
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
  fonts: { text: string; heading: string };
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
    fonts: { text: resolve(read, '--font-text'), heading: resolve(read, '--font-heading') },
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
