import { createSignal, For, Match, onCleanup, onMount, Show, Switch } from 'solid-js';
import type { Notice as AppNotice } from '../../app';
import { useApp } from '../context';
import { titleOf } from '../describe';
import { strings } from '../strings';
import { Notice } from './Notice';

/** The app's notices in words (TZ §4.6): "Снова открыты", "Вместе закрыто", … */
export function NoticeList() {
  const app = useApp();
  return (
    <section class="notices" aria-label={strings.notices.label} aria-live="polite">
      <For each={app.notices.list()}>{(notice) => <NoticeView notice={notice} />}</For>
    </section>
  );
}

/** Quiet notices leave by themselves; a save failure stays until it is resolved. */
const NOTICE_MS = 15_000;

function NoticeView(props: { notice: AppNotice }) {
  const app = useApp();
  const title = (id: string) => titleOf(app.store.snapshot(), id);
  const dismiss = () => app.notices.dismiss(props.notice.id);
  const [open, setOpen] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  onMount(() => {
    if (props.notice.kind === 'saveFailed') return;
    timer = setTimeout(() => {
      // An expanded "Closed along" list stays while the person works with it.
      if (!open()) dismiss();
    }, NOTICE_MS);
  });
  onCleanup(() => clearTimeout(timer));
  return (
    <Switch>
      <Match when={props.notice.kind === 'reopened' && props.notice}>
        {(n) => (
          <Notice onDismiss={dismiss}>{strings.notices.reopened(n().nodes.map(title))}</Notice>
        )}
      </Match>
      <Match when={props.notice.kind === 'closedAlong' && props.notice}>
        {(n) => (
          <Notice
            onDismiss={dismiss}
            actions={[
              {
                label: open() ? strings.notices.hide : strings.notices.show,
                onClick: () => setOpen(!open()),
              },
            ]}
          >
            {strings.notices.closedAlong(n().open.length)}
            <Show when={open()}>
              <ul class="notice__list">
                <For each={n().open}>
                  {(id) => (
                    <li>
                      {title(id)}
                      <Show when={n().canMoveUp}>
                        {' '}
                        <button
                          type="button"
                          class="button button--quiet"
                          onClick={() => {
                            const parent = app.store.snapshot().byId[n().node]?.parent;
                            if (parent) void app.commands.move(id, parent);
                          }}
                        >
                          {strings.notices.moveUp}
                        </button>
                      </Show>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </Notice>
        )}
      </Match>
      <Match when={props.notice.kind === 'leadingNotCounted' && props.notice}>
        {(n) => (
          <Notice onDismiss={dismiss}>
            {strings.notices.leadingNotCounted(n().leading.length)}
          </Notice>
        )}
      </Match>
      <Match when={props.notice.kind === 'removed' && props.notice}>
        {(n) => (
          <Notice
            onDismiss={dismiss}
            actions={[
              {
                label: strings.notices.undo,
                onClick: () => {
                  void app.commands.restore(n().node);
                  dismiss();
                },
              },
            ]}
          >
            {strings.notices.hidden}: {title(n().node)}
          </Notice>
        )}
      </Match>
      <Match when={props.notice.kind === 'saveFailed' && props.notice}>
        <Notice actions={[{ label: strings.notices.retry, onClick: () => void app.retrySave() }]}>
          {strings.notices.saveFailed}
        </Notice>
      </Match>
      <Match when={props.notice.kind === 'merged' && props.notice}>
        {(n) => (
          <Notice onDismiss={dismiss}>
            {strings.notices.merged(n().summary.added, n().summary.conflicts)}
            <Show when={n().summary.cycles > 0}>
              {' '}
              {strings.notices.mergedCycles(n().summary.cycles)}
            </Show>
            <Show when={n().summary.violations > 0}>
              {' '}
              {strings.notices.mergedViolations(n().summary.violations)}
            </Show>
            <Show when={n().summary.removedWithNewContent.length > 0}>
              {' '}
              {strings.notices.mergedRevive(n().summary.removedWithNewContent.length)}
            </Show>
            <Show when={n().summary.fileIssues > 0}>
              {' '}
              {strings.notices.mergedFileIssues(n().summary.fileIssues)}
            </Show>
          </Notice>
        )}
      </Match>
    </Switch>
  );
}
