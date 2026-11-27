import type { BacklogCategory, BacklogTask, PlanEntry, PlanProgress } from '../types'

/**
 * The backlog of a project: its tasks live in `agents/tasks/task_<category>.md`, one file per category, each task a
 * top-level checkbox line (`- [ ]` open, `- [x]` closed). The pane only reads them; it never writes a task.
 */

/** Where in a project's folder the task files are. */
export const TASKS_DIR = 'agents/tasks'

/** A task file's name: `task_` and the category. A name that does not look so is not read (README.md, notes, anything else). */
export const isTaskFile = (name: string): boolean => /^task_[A-Za-z0-9_-]+\.md$/.test(name)

/** Where in a project's folder its plans are: a folder to each theme, a `<name>-plan.md` in each. */
export const PLANS_DIR = 'agents/architecture'

/** A plan file's name. `-steps.md` files go with their plan and are not listed on their own. */
export const isPlanFile = (name: string): boolean => /^[A-Za-z0-9_-]+-plan\.md$/.test(name)

/** A folder of plans: a plain name. */
export const isPlanFolder = (name: string): boolean => /^[A-Za-z0-9_-]+$/.test(name)

/** The status line is cut to this many characters. */
const STATUS_MAX = 180

/** A title is cut to this many characters: a longer one is a paragraph, not a name. The pane wraps what is left. */
const TITLE_MAX = 200

const MARK = /^- \[( |x|X)\]\s*(.*)$/

/** The first letter capital, the rest as written. */
const capital = (s: string) => (s === '' ? s : s[0]!.toUpperCase() + s.slice(1))

/**
 * What the copy button puts on the clipboard for a task: its name, the file it lies in with its number, and the plan it
 * names, each with its full path, so that an agent given the text finds them without a search.
 */
export function taskCopyText(title: string, taskPath: string, n: number, isOpen: boolean, planPath?: string): string {
  return [`Задача: ${title}`, `Файл задач: ${taskPath} (${isOpen ? 'відкрита' : 'закрита'}, №${n})`, ...(planPath ? [`План: ${planPath}`] : [])].join('\n')
}

/** What the copy button puts on the clipboard for a plan: its name and its file, with the full path. */
export const planCopyText = (title: string, planPath: string): string => `План: ${title}\nФайл: ${planPath}`

/** What a new session is asked about a plan before its name and file: whether the plan still holds, and what to do if not. */
export const PLAN_STATE_ASK =
  'Проаналізуй поточний стан плану і його актуальність. Якщо план не актуальний, залежно від обставин запропонуй актуалізувати його (і підвищити модель до Opus — перемкнути її у виборі моделі) або закрити задачу як не актуальну. Якщо під час актуалізації є що узгодити, запропонуй варіанти у вигляді інтерактиву (питання з варіантами відповіді) зі своїми рекомендаціями. План і задачі змінюй лише після мого підтвердження.'

/**
 * The first message of a session started to ask about a plan: the ask, then the plan as its copy button gives it, then each
 * task that names the plan as its own copy button gives it (`taskCopyText`, without the plan again). With no task known, the
 * session is told where the tasks are, so that it can find the one to close.
 */
export function planStatePrompt(title: string, planPath: string, tasks: readonly string[], tasksDir: string): string {
  const named = tasks.length > 0 ? tasks : [`Задачі, що посилаються на план, — у ${tasksDir}`]
  return [PLAN_STATE_ASK, planCopyText(title, planPath), ...named].join('\n\n')
}

/**
 * A name cut into lines of at most `width` characters, at spaces; a word longer than a line is cut where the line ends. A
 * button of the desktop does not wrap its label, so a long name is laid out in lines of the pane's own, each a button.
 */
export function wrapTitle(title: string, width: number): string[] {
  const max = Math.max(8, Math.floor(width))
  const lines: string[] = []
  let line = ''
  for (let word of title.split(' ').filter(w => w !== '')) {
    while (word.length > max) {
      if (line !== '') {
        lines.push(line)
        line = ''
      }
      lines.push(word.slice(0, max))
      word = word.slice(max)
    }
    if (line === '') line = word
    else if (line.length + 1 + word.length <= max) line += ` ${word}`
    else {
      lines.push(line)
      line = word
    }
  }
  if (line !== '') lines.push(line)
  return lines.length > 0 ? lines : [title]
}

/** The few character references markdown files write (`&lt;` for «<»), as the characters they stand for. */
const plainEntities = (s: string) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')

/**
 * The name of a task: its bold lead (`**Name.**`), else the first sentence, cut at TITLE_MAX. A trailing full stop goes; a name is
 * plain text, so the backticks of code go and `&lt;` is «<».
 */
export function taskTitle(text: string): string {
  const bold = /^\*\*(.+?)\*\*/.exec(text)
  const raw = bold ? bold[1]! : (/^(.+?[.!?])(\s|$)/.exec(text)?.[1] ?? text)
  const clean = plainEntities(raw.replace(/`/g, '')).replace(/\s+/g, ' ').trim().replace(/\.$/, '')
  return clean.length > TITLE_MAX ? `${clean.slice(0, TITLE_MAX - 1).trimEnd()}…` : clean
}

/**
 * The task's own plan: an `agents/architecture/…-plan.md` that the text names with the word «План» itself («План —
 * `…`», «**План:** `…`»). A plan named in passing («зроблено (план `…`)», «рішення плану `…`») is another work's, often
 * done long ago, and would show a finished count on a task that is not begun. Nothing outside that folder, no `..`.
 */
export function planPathOf(body: string): string | undefined {
  const path = /(?<!\p{L})План\**\s*[:—–-]?\s*\**\s*`?(agents\/architecture\/[A-Za-z0-9_./-]+?-plan\.md)/u.exec(body)?.[1]
  return path && !path.includes('..') ? path : undefined
}

type Scanned = { isOpen: boolean; title: string; body: string }

/**
 * The tasks of a file in order, each with its whole text: the line itself and the indented lines under it (sub-points, a
 * second paragraph), taken back to the left edge. The heading of the file comes along.
 */
function scan(text: string): { heading: string; tasks: Scanned[] } {
  const lines = text.split(/\r?\n/)
  const tasks: Scanned[] = []
  let heading = ''
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    if (heading === '' && line.startsWith('# ')) heading = line.slice(2).trim()
    const m = MARK.exec(line)
    if (!m) continue
    const title = taskTitle(m[2]!.trim())
    if (title === '') continue
    const own = [m[2]!.trim()]
    // what belongs to the task: lines indented under it, and the empty ones between them
    let j = i + 1
    while (j < lines.length && (/^\s+\S/.test(lines[j]!) || lines[j]!.trim() === '')) {
      own.push(lines[j]!.replace(/^ {1,2}/, '').replace(/\s+$/, ''))
      j++
    }
    tasks.push({ isOpen: m[1] === ' ', title, body: own.join('\n').trim() })
  }
  return { heading, tasks }
}

/**
 * One category file as the pane shows it. Only top-level checkbox lines are tasks: an indented one is a part of the task
 * above it, not a task of its own. The category is named by the file's heading («Задачі: тема»), else by its file name.
 * A file with no task at all gives nothing, so an empty category is not drawn. A task that names a plan carries its path
 * (`planFile`), for the reader to turn into how far the plan has got.
 */
export function parseBacklog(fileName: string, text: string): BacklogCategory | undefined {
  const { heading, tasks } = scan(text)
  if (tasks.length === 0) return undefined
  const open: BacklogTask[] = []
  const closed: BacklogTask[] = []
  for (const t of tasks) {
    const list = t.isOpen ? open : closed
    const planFile = planPathOf(t.body)
    list.push({ n: list.length + 1, title: t.title, ...(planFile ? { planFile } : {}) })
  }
  const named = heading.replace(/^Задачі:\s*/i, '').trim()
  const fallback = fileName.replace(/^task_/, '').replace(/\.md$/, '').replace(/[_-]+/g, ' ')
  return { file: fileName, title: capital(named !== '' ? named : fallback), open, closed }
}

/** One task of a file as markdown, by its place in the open or the closed list; none when the file no longer has it. */
export function taskBody(text: string, isOpen: boolean, n: number): { title: string; body: string } | undefined {
  const t = scan(text).tasks.filter(x => x.isOpen === isOpen)[n - 1]
  return t ? { title: t.title, body: t.body } : undefined
}

/**
 * A task's text without its bold name: what goes under the name when the name is drawn as a heading of its own. A text
 * that has no bold name to take off is given whole, so nothing of it is lost.
 */
export function bodyAfterTitle(body: string): string {
  const m = /^\*\*.+?\*\*\s*/.exec(body)
  return m ? body.slice(m[0].length) : body
}

/**
 * What the list says of a plan: its title (the heading without «План:»), the plan's own «Статус» line as it is written, cut
 * short, and how far it has got where it says so (`stageProgress`).
 */
export function planInfo(fileName: string, text: string): PlanEntry {
  const lines = text.split(/\r?\n/)
  const heading = lines.find(l => l.startsWith('# '))?.slice(2).trim() ?? ''
  const named = heading.replace(/^План\s*[:—–-]\s*/i, '').trim()
  const fallback = fileName.replace(/-plan\.md$/, '').replace(/[_-]+/g, ' ')
  const title = capital(named !== '' ? named : fallback)
  const line = lines.find(l => l.startsWith('**Статус'))
  let status: string | undefined
  if (line) {
    // «**Статус (2026-11-22): виконано.** Далі…»: what the bold part says after its colon, else what follows it
    const bold = /^\*\*Статус([^*]*)\*\*/.exec(line)
    const inside = bold ? bold[1]!.slice(bold[1]!.indexOf(':') + 1) : ''
    const after = bold ? line.slice(bold[0].length) : line.replace(/^\*\*Статус[^:]*:?\s*/, '').replace(/\*\*/g, '')
    const said = plainEntities((inside.trim() !== '' ? inside : after).replace(/[*`]/g, '')).replace(/\s+/g, ' ').trim()
    if (said !== '') status = said.length > STATUS_MAX ? `${said.slice(0, STATUS_MAX - 1).trimEnd()}…` : said
  }
  const progress = stageProgress(text)
  const isDone = isPlanDone(status, progress, lines)
  return { file: fileName, title: title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1).trimEnd()}…` : title, ...(status ? { status } : {}), ...(progress ? { progress } : {}), ...(isDone ? { isDone } : {}) }
}

/**
 * Whether a plan says it is finished, in words it keeps to: its own «Далі» line has no stage left (all stages done); or its
 * status begins with «зроблено», «виконано», «реалізовано» or «закрито», or says «план виконано / закрито / завершено»; or it
 * says «КОД.a–КОД.b зроблено» with КОД.b the last stage the plan itself lists. A status that says less («узгоджено», «у коді»,
 * a few stages done) is not taken for a finished plan: the plan stays in the list.
 */
function isPlanDone(status: string | undefined, progress: PlanProgress | undefined, lines: string[]): boolean {
  if (progress && progress.done === progress.total) return true
  if (!status) return false
  if (/^(зроблено|виконано|реалізовано|закрито)(?![\p{L}])/iu.test(status) || /план (виконано|закрито|завершено)(?![\p{L}])/iu.test(status)) return true
  // the last stage the plan lists, as «ЕЦ» and 11: a code is letters only, so it needs no escaping in a pattern
  const last = stageCodes(lines).at(-1)
  const parts = last === undefined ? null : /^(\p{L}+)\.(\d+)$/u.exec(last)
  return parts !== null && new RegExp(`${parts[1]}\\.\\d+–${parts[1]}\\.${parts[2]}\\s+зроблено(?![\\p{L}])`, 'u').test(status)
}

// the code of a stage, as the plans write it: a few letters, a dot and a number («ВТ.3»)
const CODE = '[A-Za-zА-Яа-яІіЇїЄєҐґ]{1,6}\\.\\d+'

// a stage heading: «## КОД.N …» or «### КОД.N — …». The code is followed by a space, a dash or a colon, or ends the line, so a
// longer code («СС.У.1», «СС.12») and a number («### 1. Формула») are not taken for a stage
const STAGE_HEADING = new RegExp(`^#{2,3}\\s+(${CODE})(?:\\s|$|[—–:-])`)

/** The codes of the stages a plan lists, in the order of its headings. */
function stageCodes(lines: string[]): string[] {
  return lines.flatMap(l => STAGE_HEADING.exec(l)?.[1] ?? [])
}

/**
 * How far a plan has got: the stages it lists (`## КОД.N …` or `### КОД.N — …`) and how many are done. The plan's own line «Далі: КОД.N»
 * names the stage that is next, so the ones before it are done; «Далі: — план завершено» says all are. A plan without that
 * line, or without stage headings, or whose next stage is not among them, says nothing — the count is not guessed.
 */
export function stageProgress(text: string): PlanProgress | undefined {
  const lines = text.split(/\r?\n/)
  const codes = stageCodes(lines)
  const rest = lines.find(l => l.startsWith('Далі:'))?.slice(5).trim()
  if (rest === undefined || codes.length === 0) return undefined
  if (/^[—–-]?\s*план завершено/i.test(rest) || /^плану більше немає/i.test(rest)) return { done: codes.length, total: codes.length }
  const next = new RegExp(`^(${CODE})`).exec(rest)?.[1]
  const at = next === undefined ? -1 : codes.indexOf(next)
  return at < 0 ? undefined : { done: at, total: codes.length }
}

/**
 * What «i» on the plans tab says: where a plan lies and how it is written, so that the pane reads its stages, and the exact
 * words with which it is finished. They follow `isPlanDone` and `stageProgress` above: a change to one is a change to both.
 */
export const PLAN_RULES: string[] = [
  'План лежить в agents/architecture/<тека>/<назва>-plan.md. Тека і назва — латиниця, цифри, «_» і «-». Файл <назва>-steps.md йде разом із планом і окремо не показується.',
  'Перший рядок — «# План: <назва>». Далі рядок «**Статус: …**»: список показує те, що в жирній частині після двокрапки (до 180 символів), а без двокрапки — решту рядка.',
  'Етапи — заголовки «## КОД.N <назва>» або «### КОД.N — <назва>». КОД — до шести літер, потім крапка й номер (ВТ.3). Заголовок із довшим кодом (СС.У.1) чи з просто числом («### 1. Формула») етапом не вважається.',
  'Перший рядок «Далі: КОД.N» називає наступний етап: усі етапи перед ним зроблені, і список показує «План n/m». «Далі: — план завершено» (або «Далі: плану більше немає») — зроблені всі. Без цього рядка чи без заголовків етапів кількість не вгадується.',
  'ВИМОГИ ЗАВЕРШЕННЯ. План іде в «Завершені», коли виконано хоча б одну з трьох умов:',
  '1) «Далі: — план завершено» (або «Далі: плану більше немає») при наявних заголовках етапів;',
  '2) «**Статус…**» після двокрапки починається словом «зроблено», «виконано», «реалізовано» або «закрито» («**Статус: виконано.** …»), або каже «план виконано» / «план закрито» / «план завершено»;',
  '3) статус каже «КОД.a–КОД.b зроблено», де КОД.b — останній заголовок етапу в файлі («**Статус: СС.0–СС.6 зроблено.** …» при останньому «## СС.6 …»).',
  'Усе менше за це — «узгоджено», «у коді», «відкладено», частина етапів — план не завершує: він лишається в списку. Завершення вгадуванням не визначається.',
  'Закриваючи план, у тій самій зміні виконати одну з умов — найпростіше, почати статус зі слова «виконано». Інакше панель далі показуватиме план незавершеним.',
]

/** What «i» says: how the tasks must be kept, so that an agent writes them where and as the pane reads them. */
export const BACKLOG_RULES: string[] = [
  'Задачі проєкту лежать у agents/tasks/task_<категорія>.md: один файл на категорію. Панель їх лише читає.',
  'Перший рядок файлу — «# Задачі: <тема>». Далі два розділи: «## Відкриті» (лише - [ ]) і «## Закриті» (лише - [x]). Порожній розділ — «Немає.»',
  'Задача — рядок верхнього рівня: «- [ ] **Назва.** Де: … Що: … Як: …». Назва — жирним на початку, її й показує таблиця. Клік по назві відкриває весь текст задачі як markdown.',
  'Де — екран, панель, кнопка чи тип, щоб знайти це без пошуку в коді. Що — суть і навіщо. Як — що змінити і де межа.',
  'Не вистачає «як» — це ідея, а не задача: їй місце в agents/ideas/, не в беклозі.',
  'Закриття: у тій самій зміні поставити [x] і перенести пункт у «Закриті», не видаляти.',
  'Задача з підпунктами (відступ, - [ ]) лишається відкритою, доки виконано кожен підпункт; тоді закривається вся. Підпункти окремими задачами не рахуються.',
  'Одна задача — в одному файлі. Інші файли лише посилаються на неї одним реченням, без прапорця.',
  'Детальний план — окремо (agents/architecture/…-plan.md), у задачі лише пункт і посилання. Свій план задачі називай словом «План» з великої літери: «План — `agents/architecture/…-plan.md`». Згадка чужого плану з малої («зроблено (план `…`)») своєю не вважається. Таблиця показує «План n/m», коли в плані є етапи («## КОД.N …» або «### КОД.N — …») і рядок «Далі: КОД.N» (або «Далі: — план завершено»).',
]
