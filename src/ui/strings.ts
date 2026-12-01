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
    leading: 'Ведущая',
    repeat: 'Повторяемая',
    note: 'Папка',
    link: 'Ссылка',
  } satisfies Record<NodeType, string>,

  status: {
    active: 'открыто',
    done: 'сделано',
    failed: 'не получилось',
    dropped: 'гипотеза закрыта',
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
    loadCopy: 'Загрузить копию',
    saveCopy: 'Сохранить копию',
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

  todo: {
    title: 'Сегодня',
    empty: 'На сегодня ничего не запланировано',
    choose: 'Выбрать шаги',
    addToday: '+ На сегодня',
    searchLabel: 'Найти ноду',
    searchPlaceholder: 'Название шага, повторяемой, папки…',
    nothingFound: 'Ничего не нашлось.',
    alreadyToday: 'уже на сегодня',
    dueWas: (date: string) => `Срок был ${date}`,
    moveDue: 'Сдвинуть',
    clearDue: 'Убрать срок',
    newDue: 'Новый срок',
    entries: (times: string[]) => times.join(' · '),
    menu: (title: string) => `Действия: ${title}`,
    note: 'Заметка',
    notePrompt: 'Заметка к последнему подходу',
    toward: 'На что работало',
    towardNone: '— ни на что —',
    otherDay: 'Отметить другой день',
    otherDayLabel: 'День',
    openNode: 'Открыть ноду',
    tapHint: 'Нажмите, чтобы отметить подход. Долгое нажатие — меню.',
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
    statusDropped: 'Гипотеза',
    statusClose: 'Закрыть',
    countConfirm: 'Эта нода уже сделана. Засчитать её в цель?',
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

  closeDialog: {
    title: (node: string) => `Закрыть «${node}»`,
    status: 'Как закрыть',
    labels: { done: 'Сделано', failed: 'Не получилось', dropped: 'Гипотеза' } satisfies Record<
      ClosedStatus,
      string
    >,
    closeLabel: 'Закрыть',
    reason: 'Почему',
    reasonHint: 'Хватит одного слова.',
    leadingWarning: (n: number) =>
      `Внутри ${n} ${plural(n, 'открытая ведущая', 'открытые ведущие', 'открытых ведущих')} — ${plural(n, 'она не засчитается', 'они не засчитаются', 'они не засчитаются')}.`,
    goalNotReached: (points: number, target: number) =>
      `Счётчик ${points}/${target}: «Сделано» станет доступно, когда счётчик дойдёт до цели. Можно изменить цель.`,
    footer: 'Причина останется в истории. Это не обнуление — это след поиска.',
    submit: 'Закрыть',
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
      `Внутри ${n} ${plural(n, 'открытая ведущая', 'открытые ведущие', 'открытых ведущих')} — ${plural(n, 'она не засчитается', 'они не засчитаются', 'они не засчитаются')}.`,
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

  /** Messages of rule refusals come from core; this is only for unexpected ones. */
  errors: {
    unknown: 'Не получилось.',
  } as Record<'unknown', string> & Partial<Record<RuleCode, string>>,

  pwa: {
    offlineReady: 'Приложение готово работать без интернета.',
  },
};

export type Strings = typeof strings;
