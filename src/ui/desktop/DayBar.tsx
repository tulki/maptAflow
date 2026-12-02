import { dayDate, dayOn, shiftDay, toggleDay } from '../days/dayView';
import { weekdayDate } from '../format';
import { strings } from '../strings';

/**
 * The date above the map and the list (simplified UI, item 10): ← date →.
 * A click on the date turns day view on and off; the arrows go a day back
 * or on and turn it on.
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
      <button
        type="button"
        class="day-bar__date"
        aria-pressed={dayOn()}
        aria-label={
          dayOn()
            ? strings.day.hide(weekdayDate(dayDate()))
            : strings.day.show(weekdayDate(dayDate()))
        }
        onClick={toggleDay}
      >
        {weekdayDate(dayDate())}
      </button>
      <button
        type="button"
        class="day-bar__arrow"
        aria-label={strings.day.next}
        onClick={() => shiftDay(1)}
      >
        →
      </button>
    </div>
  );
}
