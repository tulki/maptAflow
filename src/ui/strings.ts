/**
 * Every user-facing string of the app (Russian now, English later).
 * Plain strings and small functions for counts and names; no markup.
 */
import type { ClosedStatus, NodeType, RuleCode, RuleError, Weekday } from '../core/model';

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

/**
 * The names of the two kinds below a goal. «Пункт» is a working word: rename
 * it here (and only here) with all its forms.
 */
const ITEM = {
  one: 'пункт',
  One: 'Пункт',
  gen: 'пункта',
  acc: 'пункт',
};
const RESULT = {
  one: 'результат',
  One: 'Результат',
};

export const strings = {
  appName: 'maptA',

  names: { item: ITEM, result: RESULT },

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

  /**
   * Types as the interface names them: two kinds below a goal. Steps, habits
   * and folders of older files are пункты.
   */
  types: {
    goal: 'Цель',
    task: ITEM.One,
    leading: RESULT.One,
    repeat: ITEM.One,
    note: ITEM.One,
    link: ITEM.One,
  } satisfies Record<NodeType, string>,

  icons: {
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
    whatHint: 'Одной фразой, своими словами — как другу.',
    whatLabel: 'Цель',
    criterion: 'Как поймёшь, что получилось?',
    criterionHint: '«Быть начитанным» не проверишь. «100 книг» — проверишь.',
    criterionLabel: 'Критерий',
    target: 'Сколько раз',
    targetLabel: 'Сколько раз, число',
    less: 'Меньше',
    more: 'Больше',
    targetHint:
      'Счётчик растёт, когда результат случается: забег, победа, поход в зал. Для «найти работу» поставь 1 — тогда цифр не будет.',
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

  /** What a goal shows by its title (ui/goal/badge.ts). Nothing for an open goal without a counter. */
  badge: {
    of: (points: number, target: number) => `${points} из ${target}`,
    ofTarget: (target: number) => `из ${target}`,
    closed: { done: 'Пройдено', failed: 'Не вышло', dropped: 'Отпущена' } satisfies Record<
      ClosedStatus,
      string
    >,
    closedOn: (status: string, date: string) => `${status} · ${date}`,
  },

  sidebar: {
    label: 'Цели',
    newGoal: '+ Новая цель',
    data: 'Данные и копии',
    passed: (n: number) => `Закрытые · ${n}`,
    empty: 'Целей пока нет.',
  },

  home: {
    title: 'maptA',
    text: 'Дневник, где дни лежат вокруг целей.',
    noGoals: 'Целей пока нет. Начни с одной.',
    newGoal: 'Новая цель',
  },

  goal: {
    views: 'Вид',
    viewNames: { list: 'Список', map: 'Карта', ai: 'Для ИИ' },
    subtitle: (why: string | undefined, criterion: string) =>
      [why ? `«${why}»` : '', criterion].filter(Boolean).join(' · '),
    counter: (points: number) => `${points}`,
    of: (target: number) => `из ${target}`,
    reopen: 'Открыть снова',
    select: (title: string) => `Цель «${title}»: открыть панель`,
    /** The «⋯» beside the goal's title: the goal's actions, in its panel. */
    actions: (title: string) => `Действия цели «${title}»`,
    notFound: 'Такой цели нет — возможно, она удалена.',
  },

  /** The date above the map and the list (day view). */
  day: {
    label: 'День',
    prev: 'Предыдущий день',
    next: 'Следующий день',
    today: 'Сегодня',
  },

  /** The line of the days that tells a result did not happen. */
  days: {
    failed: (reason?: string) => (reason ? `Не вышло: ${reason}` : 'Не вышло'),
    released: (reason?: string) => (reason ? `Отпущено: ${reason}` : 'Отпущено'),
  },

  list: {
    label: `${ITEM.One}ы цели`,
    add: `+ Добавить ${ITEM.acc}`,
    addLabel: (parent: string) => `Добавить ${ITEM.acc} в «${parent}»`,
    inputLabel: `Название ${ITEM.gen}`,
    inputHint: 'Enter — следующий, Tab — внутрь предыдущего, Shift+Tab — выше, Esc — отмена',
    /** The glyph's button: on the day shown («сегодня», «2 дек»). */
    mark: (title: string, day: string) => `Отметить ${day} «${title}»`,
    count: (title: string, day: string) => `Засчитать ${day} «${title}»`,
    cantNest: `Сюда ${ITEM.acc} не вложить.`,
  },

  panel: {
    item: ITEM.One,
    result: RESULT.One,
    goal: 'Цель',
    label: (title: string) => `Панель: «${title}»`,
    close: 'Закрыть панель',
    title: 'Название',
    rename: (title: string) => `Название: ${title}. Изменить`,
    kind: 'Что это',
    kinds: { item: ITEM.One, result: RESULT.One },
    /** In a goal with a counter: the one checkbox in place of the kind. */
    countsToggle: 'Засчитывается в цель',
    /** What is rarely needed: the weight. */
    more: '⋯ ещё',
    counts: 'Каждый раз даёт цели',
    lessWeight: 'Меньше',
    moreWeight: 'Больше',
    /** The day the panel acts on, when it is today. */
    today: 'сегодня',
    /** The main button on the day shown: a пункт and a result. */
    markOn: (day: string) => `Отметить ${day}`,
    countOn: (day: string) => `Засчитать ${day}`,
    /** Under a result: a try of that day that did not happen, +0. */
    missedOn: (day: string) => `Не вышло ${day}…`,
    /** «−1» beside «×N» of the day shown. */
    takeBackLabel: (day: string) => `Убрать один подход за ${day}`,
    takeBackAsk: (text: string) => `Удалить запись «${text}»?`,
    takeBackYes: 'Удалить',
    /** In «⋯ ещё» of a result: for good, with a reason. */
    letGo: 'Отпустить',
    released: 'Отпущено',
    note: 'Что запомнилось',
    notePlaceholder: 'Что запомнилось — можно пропустить',
    noteSaved: 'Сохранено',
    days: 'Дни',
    noDays: 'Отметок пока нет.',
    dayLabel: (date: string) => `${date}: показать этот день`,
    /** «· ×N» after the date: only when the day has more than one approach. */
    dayCount: (n: number) => (n > 1 ? ` · ×${n}` : ''),
    /** « ×N» after a пункт's name in a day's row: only when N > 1. */
    times: (n: number) => (n > 1 ? ` ×${n}` : ''),
    lineEdit: ', изменить строку',
    /** An own approach without a line: a click writes into it. */
    noLine: 'без записи…',
    removed: (title: string) => `${title} (удалён)`,
    aboutGoal: 'Критерий и счётчик',
    notes: 'Заметки',
    notesEmpty: 'нет',
    goalDone: 'Пройдено',
    goalLetGo: 'Отпустить',
    reopen: 'Открыть снова',
    notReached: (points: number, target: number) =>
      `Пока ${points} из ${target}. «Пройдено» станет доступно, когда засчитается ${target}: каждый раз, когда результат случается, — +1. Можно изменить счётчик.`,
    notReachedNoCounter: '«Пройдено» станет доступно, когда результат случится: отметь его.',
    remove: 'Удалить',
    criterion: 'Как поймёшь, что получилось',
    target: 'Сколько раз',
    why: 'Зачем',
    status: (status: string, reason?: string) => (reason ? `${status}: «${reason}»` : status),
  },

  /** «Заметки» in the panel: a short note and long ones (documents, SPEC 8.1). */
  notes: {
    title: 'Заметки',
    short: 'Короткая заметка',
    shortPlaceholder: 'Пара строк — можно пропустить',
    long: 'Длинные заметки',
    /** The value of the folded row when there is no short note: «2 длинные заметки». */
    longCount: (n: number) =>
      `${n} ${plural(n, 'длинная заметка', 'длинные заметки', 'длинных заметок')}`,
    add: '+ Заметка',
    longTitle: 'Заголовок',
    longBody: 'Текст (Markdown)',
    untitled: 'Без названия',
  },

  notices: {
    label: 'Уведомления',
    dismiss: 'Скрыть уведомление',
    reopened: (titles: string[]) =>
      `Снова ${titles.length > 1 ? 'открыты' : 'открыт'}: ${titles.join(', ')}`,
    closedAlong: (n: number) => `Вместе закрыто: ${n}`,
    leadingNotCounted: (n: number) =>
      `Внутри ${n} ${plural(n, 'открытый результат', 'открытых результата', 'открытых результатов')} — уже засчитанное в ${plural(n, 'нём', 'них', 'них')} остаётся.`,
    saveFailed: 'Не получилось записать в браузер. Данные пока в памяти этой вкладки.',
    retry: 'Повторить',
    /** After «Загрузить копию»: only what the person can see or act on; no zero counts. */
    merged: (added: number) =>
      added > 0 ? 'Копия загружена, новое добавлено.' : 'Копия загружена: нового в ней нет.',
    mergedCycles: (n: number) =>
      `Пропущено переносов из копии: ${n} — иначе пункт оказался бы внутри самого себя.`,
    mergedViolations: (n: number) => `Требуют внимания: ${n} — посмотри в «Данных».`,
    mergedRevive: (n: number) => `К удалённому пришли правки из копии: ${n}.`,
    mergedFileIssues: (n: number) =>
      `Часть файла не прочиталась: ${n} ${plural(n, 'запись пропущена', 'записи пропущены', 'записей пропущено')}.`,
    removed: 'Удалено',
    undo: 'Вернуть',
  },

  data: {
    title: 'Данные и копии',
    where: 'Где хранятся данные',
    inBrowser: 'В этом браузере, на этом устройстве. Сервера нет, аккаунтов нет.',
    persisted: 'Браузер обещал не удалять данные.',
    notPersisted: 'Браузер может удалить данные при нехватке места — сохраняй копии.',
    persistUnknown: 'Браузер не сообщает, сохранит ли данные.',
    copies: 'Копии',
    saveCopy: 'Сохранить копию (.mapta)',
    loadCopy: 'Загрузить копию',
    loadHint: 'Копия сливается с данными здесь: ничего не теряется.',
    badFile: 'Это не файл maptA (.mapta).',
    issues: 'Требует внимания',
    removed: 'Удалённое',
    noRemoved: 'Ничего не удалено.',
    /** «Пробежать 10 марафонов · удалено 2 дек · 5 дн.» */
    removedMeta: (goal: string | undefined, on: string | undefined, days: number) =>
      [goal, on && `удалено ${on}`, `${days} дн.`].filter(Boolean).join(' · '),
    restore: 'Вернуть',
    restored: (title: string) => `Возвращено: ${title}`,
    /** What is kept here: «Здесь 3 цели и 12 дней с отметками.» */
    summary: (goals: number, days: number) =>
      goals === 0 && days === 0
        ? 'Здесь пока пусто.'
        : `Здесь ${goals} ${plural(goals, 'цель', 'цели', 'целей')} и ${days} ${plural(days, 'день', 'дня', 'дней')} с отметками.`,
  },

  /** «Стереть всё на этом устройстве» (TZ §7.9). */
  wipe: {
    title: 'Стереть всё на этом устройстве',
    hint: 'Цели, дни, документы и фото пропадут из этого браузера. Сохранённые раньше копии (.mapta) это не затронет.',
    open: 'Стереть всё…',
    ask: 'Стереть всё на этом устройстве?',
    lose: (goals: number, days: number) =>
      `Пропадёт всё: ${goals} ${plural(goals, 'цель', 'цели', 'целей')} и ${days} ${plural(days, 'день', 'дня', 'дней')} с отметками — с пунктами, документами и фото.`,
    nothing: 'Целей и дней здесь пока нет — пропадут только настройки этого устройства.',
    noUndo: 'Отменить это нельзя. Вернуть данные можно только из копии (.mapta).',
    saveAndWipe: 'Сохранить копию и стереть',
    wipeOnly: 'Стереть без копии',
    cancel: 'Отмена',
    copying: 'Сохраняю копию…',
    wiping: 'Стираю…',
    checkDownload: (file: string) =>
      `Копия скачивается как «${file}». Проверь, что файл появился в загрузках, и только потом стирай.`,
    downloaded: 'Файл есть — стереть',
    keep: 'Не стирать',
    kept: 'Копия не сохранена — ничего не стёрто.',
    copyFailed: (message: string) => `Копию сохранить не вышло (${message}) — ничего не стёрто.`,
    wipeFailed: (message: string) => `Стереть не вышло (${message}). Данные на месте.`,
  },

  /** Plashki (docs/design/v2 §2, rule 5). */
  toast: {
    undo: 'Отменить',
    marked: (title: string) => `Отмечено: ${title}`,
    /** A result of a goal with a counter happened: «+1 к цели». */
    counted: (n: number) => `+${n} к цели`,
    closed: (title: string) => `Закрыто: ${title}`,
    missed: (title: string) => `Не вышло: ${title} · +0`,
    takenBack: (title: string) => `−1: ${title}`,
    reopened: (title: string) => `Открыто снова: ${title}`,
    goalCreated: (title: string) => `Новая цель: ${title}`,
    copied: 'Скопировано',
    copyFailed: 'Не получилось скопировать — выдели текст и скопируй вручную.',
  },

  /** The reason sheet: «Не вышло» of a result on a day; «Отпустить» a result or a goal. */
  reasonSheet: {
    missedTitle: (day: string, title: string) => `Не вышло ${day}: «${title}»`,
    missedHint: 'Одной строкой. В счётчик +0, результат остаётся открытым — это попытка дня.',
    missedSubmit: 'Не вышло',
    letGoTitle: (title: string) => `Отпустить цель «${title}»`,
    letGoResultTitle: (title: string) => `Отпустить «${title}» — больше не идти к нему`,
    reason: 'Почему?',
    reasonHint: 'Одной строкой. Причина останется в днях цели — это не обнуление, а след поиска.',
    cancel: 'Отмена',
    letGoSubmit: 'Отпустить',
  },

  sheet: {
    close: 'Закрыть шторку',
  },

  /** The node's mono line and glyph words (ui/goal/look.ts, docs/design/v3). */
  look: {
    /** A result let go for good (an older «Не вышло» too). */
    released: (reason: string) => (reason ? `отпущено · ${reason}` : 'отпущено'),
    /** The approaches of the day shown, when more than one. */
    times: (count: number) => `×${count}`,
    /** A day with only «Не вышло»: words in sienna instead of a number. */
    missedDay: 'не вышло',
    /**
     * Under a result of a goal with a counter: how many times it happened —
     * «засчитано 5», «засчитано 3 дек» if once — and «по +3» when it gives more.
     */
    counted: (count: number, last: string | undefined, weight: number): string => {
      const total =
        count === 0 ? '' : count === 1 && last ? `засчитано ${last}` : `засчитано ${count}`;
      const each = weight === 1 ? '' : `по +${weight}`;
      return [total, each].filter(Boolean).join(' · ');
    },
    /** Under a counted result of a goal without a counter: no numbers, only the date. */
    countedOn: (last: string) => `засчитано ${last}`,
    /** For screen readers, next to a glyph that is only a picture. */
    status: { marked: 'есть отметка в этот день', failed: 'не вышло' },
  },

  /**
   * «Для ИИ»: the goal as text for an AI (ui/ai/aiText.ts) and its answer
   * pasted back (ui/ai/aiImport.ts). The contract is docs/ai-format.md: the
   * words of the export and the markers the parser reads live here.
   */
  ai: {
    title: 'Для ИИ',
    hint: 'Скопируй → спроси ИИ → вставь ответ: новые пункты добавятся',
    copy: 'Скопировать',
    paste: 'Вставить ответ',
    answer: 'Ответ ИИ',
    answerHint: 'Вставь ответ целиком — maptA возьмёт из него только новые пункты.',
    add: 'Добавить',
    cancel: 'Отмена',
    /** The export, line by line. */
    /**
     * The header of the export: a full instruction for the AI. Lines about
     * the counter and results only for a goal with a counter.
     */
    header: (counts: boolean, today: string): string[] => [
      `maptA — дневник, где дни копятся вокруг целей. Сегодня: ${today}.`,
      '',
      'КТО ТЫ ЗДЕСЬ',
      'Ты — собеседник человека на пути к его цели, не коуч и не планировщик.',
      'В maptA цель стоит на месте, а путь к ней меняется. Твоё дело — путь.',
      '',
      'КАК СМОТРИТ maptA',
      '• Цель, критерий и «Зачем» — выбор человека. Можешь честно назвать риск, но не переписывай их и не уговаривай.',
      '• Дни — факты его пути. Опирайся на них и не додумывай того, чего в них нет.',
      '• Пропущенный день — не долг. Не стыди за паузы и не считай упущенное.',
      '• «Не вышло» и «отпущено» — часть пути, а не провал: из них видно, что менять.',
      '• Цель не должна подминать жизнь. Предлагай шаги, которые помещаются в обычные дни, а не план, ради которого надо всё бросить.',
      '• Как работать — решает человек. Не навязывай режимов и методик.',
      '',
      'ЧТО ДЕЛАТЬ',
      '• Есть вопрос — ответь на него, опираясь на дерево и дни.',
      '• Вопроса нет — коротко расскажи историю пути за последнее время: что двигалось, что застряло, что давно не трогалось. Потом предложи несколько ближайших шагов.',
      '• Человеку тяжело или он хочет бросить — напомни его «Зачем» и что он уже прошёл (по дням). Не уговаривай работать больше; если он решит отпустить цель — это тоже его выбор.',
      '• Пиши коротко, на языке человека, называй узлы их названиями.',
      '',
      'КАК ЧИТАТЬ',
      '• «Зачем» и «Дошёл, когда» — смысл цели и критерий, что она достигнута. Их не меняют.',
      ...(counts
        ? ['• «Счётчик: 3 из 10» — сколько раз случились результаты (с учётом веса).']
        : []),
      '• «Дерево» — пути к цели. Одна строка — один узел, вложенность — 2 пробела.',
      '  Формат строки: - Название #код · пометки',
      '  #код — постоянный номер узла.',
      `  Пометки: ${counts ? '«результат» — засчитывается в счётчик, «+N» — вес; ' : ''}«отпущено 14 окт: причина» — человек решил больше не идти к этому. Без пометок — обычный пункт.`,
      ...(counts
        ? [
            '  Результат — то, что засчитывается в цель, когда случается: победа, забег, поход в зал. Отметка на результате значит «это случилось» — каждый подход +1. Разовое событие (конкретный турнир) отмечают один раз. Подготовку отмечают на обычных пунктах. Не делай пунктов вида «набрать 10 побед» — каждая победа станет отметкой на результате.',
          ]
        : []),
      '• «· 14 дн., последний 1 дек» — сколько дней человек занимался узлом.',
      '• «Дни» — когда человек занимался узлом и что запомнил. «Не вышло: причина» — попытка этого дня не удалась; это не конец, узел открыт. Это факты, не план.',
    ],
    /** «КАК ОТВЕЧАТЬ», after the days. */
    answerRules: (counts: boolean): string[] => {
      const rules = [
        'Сначала ответь на вопрос обычным текстом.',
        'Если предлагаешь новые пункты — в конце ответа дай ОДИН блок ```mapta с деревом целиком:',
        '   • существующие строки — без изменений, с #кодом;',
        '   • новые строки — без #кода, на своём месте во вложенности;',
        '   • новый пункт к существующей ветке ставь сразу под её строкой, с отступом на 2 пробела глубже — не в конец дерева;',
        '   • каждая строка начинается с «- »; одна строка — один пункт: без переносов, жирного, нумерации и эмодзи.',
        'Пункт — конкретный шаг: с глагола, до 6 слов, чтобы было понятно, когда он сделан. Не повторяй существующие. Не глубже 3 уровней.',
        'В блок клади не больше 7 новых пунктов — ближайшие шаги. Если идей больше — перечисли их текстом вне блока.',
        ...(counts
          ? ['«· результат» ставь только тому, что действительно приближает счётчик.']
          : []),
        'Не меняй и не удаляй существующие строки, не закрывай узлы, не придумывай дни — maptA примет только новые пункты.',
      ];
      let n = 0;
      return [
        'КАК ОТВЕЧАТЬ',
        ...rules.map((line) => (line.startsWith('   ') ? line : `${++n}. ${line}`)),
      ];
    },
    /** «· 14 дн., последний 1 дек»: the days spent on a node. */
    nodeDays: (n: number, last: string) => `${n} дн., последний ${last}`,
    /** A result of a goal with a counter: how many times it happened. */
    resultCounted: (n: number, last?: string) =>
      last ? `засчитано ${n}, последний ${last}` : `засчитано ${n}`,
    /** In «Дни», after a result's title: what that day added. */
    dayAdded: (n: number) => `(+${n})`,
    goalDays: (n: number, last: string) => `Дни у самой цели: ${n}, последний ${last}`,
    /** The fence of the tree, in the export and in the answer. */
    fence: 'mapta',
    why: 'Зачем',
    criterion: 'Дошёл, когда',
    counter: 'Счётчик',
    status: 'Статус',
    goalStatus: { done: 'пройдено', failed: 'не вышло', dropped: 'отпущено' } as Record<
      string,
      string
    >,
    tree: 'Дерево',
    days: 'Дни',
    daysEmpty: '(отметок пока нет)',
    question: 'Мой вопрос:',
    /** Markers after «·»; the parser reads `result` back. */
    result: 'результат',
    /** A result whose weight is not 1: «результат +3». */
    resultWeight: (weight: number) => `результат +${weight}`,
    /**
     * How a result ended: the word, then the date and the reason, if any. A
     * result has no «Готово» any more: one an older file closed so is «засчитано».
     */
    nodeStatus: { done: 'засчитано', failed: 'отпущено', dropped: 'отпущено' } as Record<
      string,
      string
    >,
    removed: (title: string) => `${title} (удалён)`,
    /** The preview of an import. */
    willAdd: (n: number) => `Добавится ${n}:`,
    under: (parent: string, titles: string[]) => `под «${parent}» — ${titles.join(', ')}`,
    nothingNew: 'В ответе нет новых пунктов.',
    skippedUnknown: (n: number) =>
      `${n} ${plural(n, 'строка пропущена', 'строки пропущено', 'строк пропущено')}: не нашлось, куда добавить.`,
    skippedClosed: (n: number, title: string) =>
      `${n} ${plural(n, 'строка пропущена', 'строки пропущено', 'строк пропущено')}: «${title}» уже закрыт, внутрь не добавляю.`,
    skippedNoNest: (n: number, title: string) =>
      `${n} ${plural(n, 'строка пропущена', 'строки пропущено', 'строк пропущено')}: внутрь «${title}» добавить нельзя.`,
    added: (n: number) => `Добавлено из ответа ИИ: ${n}`,
  },

  /** «Карта» (docs/design/v2 §5). */
  map: {
    label: (goal: string) => `Карта цели «${goal}». Стрелки — ходить, Пробел — отметить.`,
    selected: (title: string) => `Выбрано: ${title}`,
    crumbs: 'Путь к ветке',
    addStep: `+ ${ITEM.one}`,
    addKey: 'Enter',
    zoomOut: 'Отдалить',
    zoomIn: 'Приблизить',
    zoomReset: (percent: number) => `${percent}%`,
    zoomResetLabel: 'Масштаб 100%',
    fit: 'Вписать',
    minimap: 'Мини-карта',
    keys: 'Клавиши',
    keysHint: 'Вопросительный знак — список клавиш.',
    keyList: [
      { key: 'Пробел', label: 'отметить' },
      { key: 'Enter', label: 'сосед' },
      { key: 'Tab', label: 'внутрь' },
      { key: '↑↓←→', label: 'ходить' },
      { key: '2×клик / Shift+Enter', label: 'войти' },
      { key: 'Esc', label: 'снять выбор, назад' },
      { key: '?', label: 'клавиши' },
    ],
    moved: (title: string, parent: string) => `«${title}» теперь в «${parent}»`,
    loading: 'Рисую карту…',
  },

  /**
   * Refusals: core words them; a few speak of types the interface no longer
   * names (habits, steps) and are said here instead.
   */
  refusals: {
    parentIsRepeat: `Внутрь этого ${ITEM.gen} ничего не добавить: в старом файле это привычка, она всегда без вложенных.`,
    leadingInsideLeading: 'Внутри результата другой результат не засчитывается.',
    leadingContainsLeading: 'Внутри уже есть результаты — они и засчитываются.',
    repeatWithChildren: `Так нельзя: внутри этого ${ITEM.gen} что-то есть.`,
  } as Partial<Record<RuleCode, string>>,

  pwa: {
    offlineReady: 'Приложение готово работать без интернета.',
  },
};

export type Strings = typeof strings;

/** The words of a refusal for the screen. */
export function refusalText(error: RuleError): string {
  return strings.refusals[error.code] ?? error.message;
}
