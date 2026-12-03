import { Show } from 'solid-js';
import { isToday, shiftDay, showToday, shownDay } from '../days/dayView';
import { weekdayDate } from '../format';
import { strings } from '../strings';

/**
 * The day shown, above the map and the list (simplified UI, item 10):
 * ← date →, today by default. The arrows go a day back or on (never past
 * today: a future day cannot be chosen); «Сегодня»
 * comes back. There is nothing to turn on or off.
 */
export function DayBar() {
  return (
    <div class="day-bar" role="group" aria-label={strings.day.label}>
      <button
        type="button"
        class="day-bar__arrow"
        aria-label={strings.day.prev}
        onClick={() => shiftDay(-1)}
      >
        ←
      </button>
      <span class="day-bar__date" aria-live="polite">
        {weekdayDate(shownDay())}
      </span>
      <button
        type="button"
        class="day-bar__arrow"
        aria-label={strings.day.next}
        disabled={isToday()}
        onClick={() => shiftDay(1)}
      >
        →
      </button>
      <Show when={!isToday()}>
        <button type="button" class="day-bar__today" onClick={showToday}>
          {strings.day.today}
        </button>
      </Show>
    </div>
  );
}
