/**
 * Every user-facing string of the app (Russian now, English later).
 * Plain strings and small functions for counts and names; no markup.
 */
import type { ClosedStatus, NodeType, RuleCode, Weekday } from '../core/model';

const MONTHS_SHORT = [
  'янв',
  'фев',
  'мар',
  'апр',
  'мая',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];
const MONTHS_LONG = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];
const WEEKDAYS_LONG = [
  'воскресенье',
  'понедельник',
  'вторник',
  'среда',
  'четверг',
  'пятница',
  'суббота',
];

/** Russian plural: 1 шаг, 2 шага, 5 шагов. */
export function plural(n: number, one: string, few: string, many: string): string {
  const tens = n % 100;
  const units = n % 10;
  if (tens >= 11 && tens <= 14) return many;
  if (units === 1) return one;
  if (units >= 2 && units <= 4) return few;
  return many;
}

export const strings = {
  appName: 'maptA',

  nav: {
    label: 'Разделы',
    today: 'Сегодня',
    goals: 'Цели',
    data: 'Данные',
  },

  common: {
    save: 'Сохранить',
    cancel: 'Отмена',
    close: 'Закрыть',
    back: 'Назад',
    add: 'Добавить',
    loading: 'Загружаю…',
    notFound: 'Такой ноды нет — возможно, она скрыта.',
    toGoals: 'К целям',
    more: 'Ещё',
  },

  dates: {
    short: (month: number, day: number) => `${day} ${MONTHS_SHORT[month - 1]}`,
    long: (month: number, day: number) => `${day} ${MONTHS_LONG[month - 1]}`,
    weekday: (index: number) => WEEKDAYS_LONG[index] ?? '',
    today: 'сегодня',
    yesterday: 'вчера',
    daysAgo: (n: number) => `${n} ${plural(n, 'день', 'дня', 'дней')} назад`,
    time: (hh: string, mm: string) => `${hh}:${mm}`,
  },

  types: {
    goal: 'Цель',
    task: 'Шаг',
    leading: 'Результат',
    repeat: 'Привычка',
    note: 'Папка',
    link: 'Ссылка',
  } satisfies Record<NodeType, string>,

  status: {
    active: 'открыто',
    done: 'сделано',
    failed: 'не получилось',
    dropped: 'передумал',
    closedWithAncestor: 'закрыто вместе с веткой',
    removed: 'скрыто',
  },

  /** Status icons, so that state never depends on colour alone (TZ §8). */
  icons: {
    active: '○',
    done: '✓',
    failed: '✕',
    dropped: '—',
    closedWithAncestor: '·',
    removed: '·',
  },

  weekdays: {
    MO: 'Пн',
    TU: 'Вт',
    WE: 'Ср',
    TH: 'Чт',
    FR: 'Пт',
    SA: 'Сб',
    SU: 'Вс',
  } satisfies Record<Weekday, string>,

  goals: {
    title: 'Цели',
    newGoal: 'Новая цель',
    empty: 'Целей пока нет. Начните с одной — той, о которой думаете чаще всего.',
    lastMark: (when: string) => `последний раз: ${when}`,
    noMarks: 'отметок пока нет',
    storedInBrowser: 'Хранится в этом браузере',
    passed: (n: number) => `Пройденное · ${n}`,
    counter: (points: number, target: number) => `${points}/${target}`,
  },

  newGoal: {
    title: 'Новая цель',
    what: 'К чему идёшь',
    criterion: 'Как поймёшь, что дошёл',
    criterionHint: '«Быть начитанным» не проверишь. «100 книг» — проверишь.',
    target: 'Счётчик до',
    targetHint: '1 — если цель достигается одним событием.',
    why: 'Зачем — для себя',
    create: 'Создать цель',
    firstLeading: 'Добавьте первую ведущую ветку — результат, который двигает цель.',
  },

  entry: {
    why: 'Зачем',
    path: 'Путь до сих пор',
    noPath: 'Путь только начинается.',
    next: 'Следующий шаг',
    noNext: 'Открытых шагов нет. Добавьте следующий на карте.',
    done: 'Сделано',
    openMap: 'Открыть карту',
    firstMark: (date: string, node: string) => `Первая отметка — ${date}, «${node}».`,
    comeback: (days: number, from: string, to: string, node: string) =>
      `Самый длинный перерыв — ${days} ${plural(days, 'день', 'дня', 'дней')}: с ${from} до ${to}, вернулся с «${node}».`,
    lastFailure: (date: string, node: string, reason: string) =>
      `Последнее «не получилось» — ${date}, «${node}»: ${reason}.`,
    lastReopen: (date: string, node: string) => `Открыто снова — ${date}, «${node}».`,
  },

  node: {
    in: (parent: string) => `в «${parent}»`,
    rename: 'Название',
    type: 'Тип',
    weight: 'Вес',
    weightHint: 'Сколько добавит к счётчику цели, когда будет сделана.',
    days: 'Дни недели',
    everyDay: 'Каждый день',
    due: 'Срок',
    clearDue: 'Убрать срок',
    notes: 'Заметки',
    today: 'На сегодня',
    otherDay: 'Отметить другой день',
    otherDayLabel: 'День',
    markOther: 'Отметить',
    reopen: 'Открыть снова',
    remove: 'Скрыть',
    restore: 'Восстановить',
    statusDone: 'Сделано',
    statusFailed: 'Не получилось',
    statusDropped: 'Передумал',
    statusClose: 'Закрыть',
    countConfirm: 'Эта нода уже сделана. Засчитать её в цель?',
    countTitle: 'Засчитать?',
    countText: (title: string, weight: number) =>
      `«${title}» уже сделан. Если сделать его результатом, к счётчику цели прибавится +${weight}.`,
    countYes: 'Засчитать',
    countNo: 'Не засчитывать',
    allInsideDone: 'Внутри не осталось открытых шагов — закрыть?',
    criterion: 'Критерий',
    target: 'Счётчик до',
    why: 'Зачем',
    continueGoal: 'Продолжить',
    continueTarget: 'Новый счётчик',
    progress: (points: number, target: number) => `Счётчик: ${points}/${target}`,
    tree: 'Ветка',
    addChild: 'Добавить внутрь',
    childTitle: 'Название новой ноды',
    childType: 'Тип новой ноды',
    collapsed: (n: number) => `+${n}`,
    docs: 'Документы',
    noDocs: 'Документов нет.',
    newDoc: 'Новый документ',
    docTitle: 'Заголовок',
    docKind: 'Вид',
    docBody: 'Текст (Markdown)',
    docKinds: { reference: 'Справка', guide: 'Инструкция', brief: 'Бриф' } as Record<
      string,
      string
    >,
    untitled: 'Без названия',
    path: 'Путь',
    noPath: 'Пока пусто.',
    hidden: 'Нода скрыта.',
  },

  timeline: {
    created: 'Создана',
    status: (to: string, reason?: string) => (reason ? `${to}: «${reason}»` : to),
    reopened: 'Открыта снова',
    renamed: (to: string) => `Переименована в «${to}»`,
    moved: (to: string) => `Перенесена в «${to}»`,
    movedLoose: 'Вынесена из дерева',
    type: (to: string) => `Тип: ${to}`,
    removed: 'Скрыта',
    restored: 'Восстановлена',
    mark: (entries: number) =>
      `Отметка · ${entries} ${plural(entries, 'подход', 'подхода', 'подходов')}`,
    markToward: (entries: number, toward: string) =>
      `Отметка · ${entries} ${plural(entries, 'подход', 'подхода', 'подходов')} → «${toward}»`,
    markFrom: (from: string) => `Работа через «${from}»`,
  },

  notices: {
    label: 'Уведомления',
    dismiss: 'Скрыть уведомление',
    reopened: (titles: string[]) =>
      `Снова ${titles.length > 1 ? 'открыты' : 'открыта'}: ${titles.join(', ')}`,
    closedAlong: (n: number) => `Вместе закрыто: ${n}`,
    show: 'Посмотреть',
    hide: 'Свернуть',
    moveUp: 'Поднять выше',
    leadingNotCounted: (n: number) =>
      `Внутри ${n} ${plural(n, 'открытый результат', 'открытых результата', 'открытых результатов')} — ${plural(n, 'он не засчитается', 'они не засчитаются', 'они не засчитаются')}.`,
    saveFailed: 'Не получилось записать в браузер. Данные пока в памяти этой вкладки.',
    retry: 'Повторить',
    merged: (added: number, conflicts: number) =>
      `Копия загружена: добавлено ${added} ${plural(added, 'событие', 'события', 'событий')}, конфликтов: ${conflicts}.`,
    mergedCycles: (n: number) => `Пропущено переносов по кругу: ${n}.`,
    mergedViolations: (n: number) => `Требуют внимания: ${n} — посмотрите в «Данных».`,
    mergedRevive: (n: number) =>
      `Скрытое получило новое с другой копии: ${n} — можно восстановить в «Данных».`,
    mergedFileIssues: (n: number) => `В файле пропущено записей: ${n}.`,
    hidden: 'Скрыто',
    undo: 'Вернуть',
  },

  data: {
    title: 'Данные и настройки',
    where: 'Где хранятся данные',
    inBrowser: 'В этом браузере (IndexedDB). Сервера нет, аккаунтов нет.',
    persisted: 'Браузер обещал не удалять данные.',
    notPersisted: 'Браузер может удалить данные при нехватке места — сохраняйте копии.',
    persistUnknown: 'Браузер не сообщает, сохранит ли данные.',
    copies: 'Копии',
    saveCopy: 'Сохранить копию (.mapta)',
    loadCopy: 'Загрузить копию',
    loadHint: 'Копия сливается с данными здесь: ничего не теряется.',
    badFile: 'Это не файл maptA (.mapta).',
    lastMerge: 'Последняя загрузка',
    hiddenTitle: 'Скрытое',
    hiddenNodes: 'Ноды',
    hiddenMarks: 'Отметки',
    noHidden: 'Скрытого нет.',
    restore: 'Восстановить',
    markLine: (node: string, date: string) => `«${node}» — ${date}`,
    issues: 'Требует внимания',
    settings: 'Настройки',
    orbit: 'Орбита дней',
    orbitDays: (n: number) => `${n} дней`,
    showEntry: 'Показывать «Вход в цель»',
    events: (n: number) => `Событий в журнале: ${n}`,
  },

  /** «Сегодня» v2 (docs/design/v2 §4). */
  today: {
    title: 'Сегодня',
    goalsLabel: 'Цели',
    onTheWay: 'в пути',
    counter: (points: number, target: number) => `${points}/${target}`,
    progressLabel: (title: string, points: number, target: number) =>
      `${title}: ${points} из ${target}`,
    empty: 'На сегодня пока пусто.',
    noGoals: 'Целей пока нет.',
    newGoal: 'Новая цель',
    add: 'Добавить на сегодня',
    menu: 'Меню: данные, карта',
    menuData: 'Данные и копии',
    menuMap: 'Открыть карту (удобнее на компьютере)',
    menuMapSoon: 'скоро',
    mark: (title: string) => `Отметить «${title}»`,
    unmark: (title: string) => `Снять отметку «${title}»`,
    markedToday: (title: string) => `«${title}»: день отмечен`,
    details: (title: string) => `Отметка: «${title}»`,
    doneAt: (time: string) => `Сделано в ${time}`,
    atTime: (time: string) => `в ${time}`,
    toward: (title: string) => `→ ${title}`,
    dueToday: 'срок сегодня',
    dueWas: (date: string) => `срок был ${date}`,
    back: 'Сегодня',
  },

  /** Plashki (docs/design/v2 §2, rule 5). */
  toast: {
    undo: 'Отменить',
    done: (title: string) => `Готово: ${title}`,
    planned: (title: string) => `На сегодня: ${title}`,
    created: (title: string) => `Добавлено: ${title}`,
    markedDay: (date: string) => `Отмечено: ${date}`,
    closed: (title: string) => `Закрыто: ${title}`,
  },

  addSheet: {
    title: 'Добавить на сегодня',
    search: 'Найти или создать',
    found: 'Уже есть в целях',
    next: 'Дальше в целях',
    nothing: 'Ничего не нашлось.',
    plan: 'На сегодня',
    planned: 'уже на сегодня',
    planLabel: (title: string) => `На сегодня: «${title}»`,
    create: 'Или создать новый шаг',
    newTitle: (title: string) => `«${title}»`,
    toGoal: 'В цель',
    createHint:
      'Шаг ляжет в корень цели и сразу на сегодня. Разложить по веткам можно потом, на компьютере.',
    submit: 'Создать и добавить',
  },

  markSheet: {
    date: (date: string) => `Сегодня, ${date}`,
    partOfDay: { night: 'Ночью', morning: 'Утром', day: 'Днём', evening: 'Вечером' },
    entry: (part: string, time: string) => `${part}, ${time}`,
    notMarked: 'Ещё не отмечено',
    note: 'Заметка',
    photo: 'Фото',
    photoSoon: 'Фото можно будет добавить в следующей версии.',
    toward: 'На что работало',
    towardNone: 'ни на что',
    towardTitle: 'На что работало',
    otherDay: 'Отметить другой день',
    otherDayLabel: 'День',
    otherDaySubmit: 'Отметить',
    clearDue: (date: string) => `Убрать срок (был ${date})`,
    closeItem: 'Закрыть пункт…',
    again: 'Ещё раз сегодня',
    done: 'Готово',
    back: 'Назад',
  },

  closeSheet: {
    leadingWarning: (n: number) =>
      `Внутри ${n} ${plural(n, 'открытый результат', 'открытых результата', 'открытых результатов')} — ${plural(n, 'он не засчитается', 'они не засчитаются', 'они не засчитаются')}.`,
    title: (node: string) => `Закрыть «${node}»`,
    status: 'Чем закончилось',
    labels: { done: 'Сделано', failed: 'Не получилось', dropped: 'Передумал' } satisfies Record<
      ClosedStatus,
      string
    >,
    closeLabel: 'Закрыть',
    letGo: 'Отпустить',
    reason: 'Почему?',
    reasonHint:
      'Хватит одного слова. Причина останется в истории — это не обнуление, а след поиска.',
    openInside: (n: number) => `Внутри ещё открыто · ${n}`,
    closesAlong: 'закроется вместе',
    keep: 'Оставить ↑',
    kept: 'Останется ↑',
    keepLabel: (title: string) => `Оставить «${title}» открытым, поднять выше`,
    cancel: 'Отмена',
    submit: 'Закрыть',
  },

  sheet: {
    close: 'Закрыть шторку',
  },

  /** Messages of rule refusals come from core; this is only for unexpected ones. */
  errors: {
    unknown: 'Не получилось.',
  } as Record<'unknown', string> & Partial<Record<RuleCode, string>>,

  pwa: {
    offlineReady: 'Приложение готово работать без интернета.',
  },
};

export type Strings = typeof strings;
