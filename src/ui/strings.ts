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

  common: {
    save: 'Сохранить',
    cancel: 'Отмена',
    loading: 'Загружаю…',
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
    back: '‹',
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

  newGoal: {
    stepOf: (n: number, total: number) => `Вопрос ${n} из ${total}`,
    back: 'Назад',
    close: 'Закрыть',
    what: 'К чему идёшь?',
    whatHint: 'Одной фразой — так, как сказал бы другу.',
    whatLabel: 'Цель',
    criterion: 'Как поймёшь, что дошёл?',
    criterionHint: '«Быть начитанным» не проверишь. «100 книг» — проверишь.',
    criterionLabel: 'Критерий',
    target: 'Счётчик до',
    targetLabel: 'Счётчик до, число',
    less: 'Меньше',
    more: 'Больше',
    targetHint: 'Для «найти работу» поставьте 1.',
    examples: 'Или как у других',
    examplesList: [
      { criterion: '10 официальных забегов', target: 10 },
      { criterion: 'Сертификат B2', target: 1 },
      { criterion: 'Оффер на работу', target: 1 },
    ],
    why: 'Зачем — для себя?',
    whyHint: 'Можно пропустить. Пригодится в день, когда захочется бросить.',
    whyLabel: 'Зачем',
    next: 'Дальше',
    create: 'Создать цель',
  },

  /** What a goal shows by its title (ui/goal/badge.ts). Nothing for an open binary goal. */
  badge: {
    of: (points: number, target: number) => `${points} из ${target}`,
    ofTarget: (target: number) => `из ${target}`,
    closed: { done: 'Пройдено', failed: 'Не вышло', dropped: 'Отпущена' } satisfies Record<
      ClosedStatus,
      string
    >,
    closedOn: (status: string, date: string) => `${status} · ${date}`,
  },

  /** Computer layout (docs/design/v2 §5). */
  sidebar: {
    label: 'Цели',
    newGoal: '+ Новая цель',
    today: 'Сегодня',
    data: 'Данные и копии',
    passed: (n: number) => `Пройденное · ${n}`,
    empty: 'Целей пока нет.',
  },

  goal: {
    views: 'Вид',
    viewNames: { list: 'Список', map: 'Карта', history: 'История', ai: 'Для ИИ' },
    soon: (view: string) => `«${view}» — скоро.`,
    subtitle: (why: string | undefined, criterion: string) =>
      [why ? `«${why}»` : '', criterion].filter(Boolean).join(' · '),
    counter: (points: number) => `${points}`,
    of: (target: number) => `из ${target}`,
    reopen: 'Открыть снова',
    next: 'Дальше:',
    noNext: 'Открытых шагов нет.',
    notFound: 'Такой цели нет — возможно, она скрыта.',
  },

  list: {
    label: 'Пункты цели',
    add: '+ Добавить шаг',
    addLabel: (parent: string) => `Добавить шаг в «${parent}»`,
    inputLabel: 'Название шага',
    inputHint: 'Enter — следующий, Tab — внутрь предыдущего, Shift+Tab — выше, Esc — отмена',
    done: (n: number) => `Сделано · ${n}`,
    unfold: 'развернуть',
    fold: 'свернуть',
    mark: (title: string) => `Отметить «${title}»`,
    unmark: (title: string) => `Снять отметку «${title}»`,
    result: (weight: number) => `Результат +${weight}`,
    ofInside: (done: number, total: number) => `${done} из ${total}`,
    everyDay: 'каждый день',
    week: (days: number) => `${days} из 7 дней`,
    steps: (n: number) => `${n} ${plural(n, 'шаг', 'шага', 'шагов')}`,
    due: (date: string) => `срок ${date}`,
    failed: (reason: string) => `не получилось: «${reason}»`,
    dropped: (reason: string) => `передумал: «${reason}»`,
    cantNest: 'Сюда шаг не вложить.',
  },

  panel: {
    item: 'Пункт',
    goal: 'Цель',
    label: (title: string) => `Пункт «${title}»`,
    title: 'Название',
    rename: (title: string) => `Название: ${title}. Изменить`,
    kind: 'Что это',
    counts: 'Засчитывается в цель',
    lessWeight: 'Меньше',
    moreWeight: 'Больше',
    days: 'Дни',
    due: 'Срок',
    today: 'На сегодня',
    planned: 'Уже на сегодня',
    markDay: 'Отметить день',
    notes: 'Заметки',
    notesEmpty: 'нет',
    docs: 'Документы',
    path: 'Путь ветки',
    pathDays: (n: number) => `${n} ${plural(n, 'день', 'дня', 'дней')}`,
    closeOther: 'Не получилось или передумал',
    closeGoalOther: 'Не получилось или отпустить',
    reopen: 'Открыть снова',
    notReached: (points: number, target: number) =>
      `Счётчик ${points} из ${target}: «Сделано» станет доступно, когда дойдёт до цели. Можно изменить счётчик.`,
    remove: 'Скрыть',
    criterion: 'Как поймёшь, что дошёл',
    target: 'Счётчик до',
    why: 'Зачем',
    status: (status: string, reason?: string) => (reason ? `${status}: «${reason}»` : status),
  },

  node: {
    everyDay: 'Каждый день',
    due: 'Срок',
    countTitle: 'Засчитать?',
    countText: (title: string, weight: number) =>
      `«${title}» уже сделан. Если сделать его результатом, к счётчику цели прибавится +${weight}.`,
    countYes: 'Засчитать',
    countNo: 'Не засчитывать',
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
    events: (n: number) => `Событий в журнале: ${n}`,
  },

  /** «Сегодня» v2 (docs/design/v2 §4). */
  today: {
    title: 'Сегодня',
    progressLabel: (title: string, points: number, target: number) =>
      `${title}: ${points} из ${target}`,
    empty: 'На сегодня ничего — и это нормально.',
    noGoals: 'Целей пока нет.',
    newGoal: 'Новая цель',
    add: 'Добавить на сегодня',
    menu: 'Меню: цели, данные',
    menuData: 'Данные и копии',
    menuGoals: 'Карты целей',
    mark: (title: string) => `Отметить «${title}»`,
    unmark: (title: string) => `Снять отметку «${title}»`,
    markedToday: (title: string) => `«${title}»: день отмечен`,
    details: (title: string) => `Отметка: «${title}»`,
    doneAt: (time: string) => `Сделано в ${time}`,
    atTime: (time: string) => `в ${time}`,
    toward: (title: string) => `→ ${title}`,
    dueToday: 'срок сегодня',
    dueWas: (date: string) => `срок был ${date}`,
    back: '‹ Сегодня',
  },

  /** Plashki (docs/design/v2 §2, rule 5). */
  toast: {
    undo: 'Отменить',
    done: (title: string) => `Готово: ${title}`,
    planned: (title: string) => `На сегодня: ${title}`,
    created: (title: string) => `Добавлено: ${title}`,
    markedDay: (date: string) => `Отмечено: ${date}`,
    closed: (title: string) => `Закрыто: ${title}`,
    reopened: (title: string) => `Открыто снова: ${title}`,
    goalCreated: (title: string) => `Новая цель: ${title}`,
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
    towardNone: 'не выбрано',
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

  /** The node's mono line and glyph words (ui/goal/look.ts, docs/design/v3). */
  look: {
    next: 'далее',
    counts: (weight: number) => `+${weight} к цели`,
    steps: (done: number, total: number) =>
      `${done} из ${total} ${plural(total, 'шага', 'шагов', 'шагов')}`,
    failed: (reason: string) => `не получилось · ${reason}`,
    dropped: (reason: string) => `передумал · ${reason}`,
    days: ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'],
    /** For screen readers, next to a glyph that is only a picture. */
    status: { done: 'сделано', failed: 'не получилось', dropped: 'передумал' } satisfies Record<
      ClosedStatus,
      string
    >,
  },

  /** «Карта» (docs/design/v2 §5). */
  map: {
    label: (goal: string) => `Карта цели «${goal}». Стрелки — ходить, Enter — новый пункт рядом.`,
    selected: (title: string) => `Выбрано: ${title}`,
    crumbs: 'Путь к ветке',
    next: 'дальше',
    addStep: '+ шаг',
    addKey: 'Enter',
    done: (n: number) => `Сделано · ${n}`,
    zoomOut: 'Отдалить',
    zoomIn: 'Приблизить',
    zoomReset: (percent: number) => `${percent}%`,
    zoomResetLabel: 'Масштаб 100%',
    fit: 'Вписать',
    minimap: 'Мини-карта',
    keys: 'Клавиши',
    keysHint: 'Вопросительный знак — список клавиш.',
    keyList: [
      { key: 'Enter', label: 'сосед' },
      { key: 'Tab', label: 'внутрь' },
      { key: 'Пробел', label: 'отметить' },
      { key: '↑↓←→', label: 'ходить' },
      { key: '2×клик / Shift+Enter', label: 'войти' },
      { key: 'Esc', label: 'назад' },
      { key: '?', label: 'клавиши' },
    ],
    tipDate: (weekday: string, date: string) => `${weekday}, ${date}`,
    tipEmpty: 'Отметок нет',
    tipVia: (title: string) => `через «${title}»`,
    tipPhoto: 'фото',
    moved: (title: string, parent: string) => `«${title}» теперь в «${parent}»`,
    back: '‹ Сегодня',
    phoneTitle: 'Карта',
    loading: 'Рисую карту…',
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
