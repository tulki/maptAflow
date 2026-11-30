/** Markdown: export for AI (TZ §4.4) and document files with front matter (SPEC 8.1). */
import type { Id, LocalDate, Snapshot } from '../core/model';

export interface ExportOptions {
  /** Date the export is made, shown in the header. */
  today: LocalDate;
}

/**
 * Goal or branch as Markdown for an AI: criterion and progress on top,
 * leading and other branches separately, closed hypotheses with reasons,
 * short IDs `n1…`, breadcrumbs for a sub-tree, and the `[new] под nX: …`
 * instruction for answers.
 */
export function exportMarkdown(snapshot: Snapshot, nodeId: Id, options: ExportOptions): string {
  throw new Error('not implemented');
}

/** Split a Markdown file into YAML front matter fields and body. */
export function parseFrontMatter(text: string): { meta: Record<string, unknown>; body: string } {
  throw new Error('not implemented');
}

/** Markdown file with YAML front matter (flat string/number fields) and body. */
export function writeFrontMatter(meta: Record<string, unknown>, body: string): string {
  throw new Error('not implemented');
}
