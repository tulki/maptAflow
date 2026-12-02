/** App notices (TZ §4.6) in words, for plashki. Pure. */
import type { Id } from '../core/model';
import type { NoticeBody } from '../app/notices';
import { strings } from './strings';

export function noticeText(notice: NoticeBody, title: (id: Id) => string): string {
  switch (notice.kind) {
    case 'reopened':
      return strings.notices.reopened(notice.nodes.map(title));
    case 'closedAlong':
      return strings.notices.closedAlong(notice.open.length);
    case 'leadingNotCounted':
      return strings.notices.leadingNotCounted(notice.leading.length);
    case 'removed':
      return `${strings.notices.removed}: ${title(notice.node)}`;
    case 'saveFailed':
      return strings.notices.saveFailed;
    case 'merged': {
      const s = notice.summary;
      return [
        strings.notices.merged(s.added, s.conflicts),
        s.cycles > 0 ? strings.notices.mergedCycles(s.cycles) : '',
        s.violations > 0 ? strings.notices.mergedViolations(s.violations) : '',
        s.removedWithNewContent.length > 0
          ? strings.notices.mergedRevive(s.removedWithNewContent.length)
          : '',
        s.fileIssues > 0 ? strings.notices.mergedFileIssues(s.fileIssues) : '',
      ]
        .filter(Boolean)
        .join(' ');
    }
  }
}
