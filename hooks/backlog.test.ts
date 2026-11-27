import { expect, test } from 'claude-code/testing'

import { BACKLOG_RULES, bodyAfterTitle, isPlanFile, isPlanFolder, isTaskFile, parseBacklog, planCopyText, planInfo, planPathOf, PLAN_RULES, PLAN_STATE_ASK, planStatePrompt, stageProgress, taskBody, taskCopyText, taskTitle, wrapTitle } from './backlog'

const FILE = [
  '# Задачі: банди й бандити',
  '',
  'Вступ, який не є задачею.',
  '',
  '## Відкриті',
  '',
  '- [ ] **Перша задача.** Де: екран. Що: суть. Як: зміна.',
  '  - [ ] підпункт першої',
  '  - [x] зроблений підпункт',
  '- [ ] Друга без жирної назви. Далі ще текст.',
  '',
  '## Закриті',
  '',
  '- [x] **Стара задача** (2026-01-01) закрито',
  '',
].join('\n')

test('a category file gives its heading, its open tasks and its closed ones, each numbered in its own list', () => {
  const c = parseBacklog('task_band.md', FILE)
  expect(c?.title).toBe('Банди й бандити')
  expect(c?.file).toBe('task_band.md')
  expect(c?.open).toEqual([
    { n: 1, title: 'Перша задача' },
    { n: 2, title: 'Друга без жирної назви' },
  ])
  expect(c?.closed).toEqual([{ n: 1, title: 'Стара задача' }])
})

test('an indented checkbox is a part of the task above it, not a task', () => {
  const c = parseBacklog('task_a.md', '- [ ] **One.** text\n  - [ ] sub\n    - [x] deeper\n')
  expect(c?.open).toHaveLength(1)
  expect(c?.closed).toHaveLength(0)
})

test('without a heading the category is named by the file, and CRLF lines read the same', () => {
  const c = parseBacklog('task_world_map.md', '- [ ] **A.** x\r\n- [X] **B.** y\r\n')
  expect(c?.title).toBe('World map')
  expect(c?.open).toHaveLength(1)
  expect(c?.closed).toHaveLength(1)
})

test('a file with no task, or one that is not tasks at all, gives nothing', () => {
  expect(parseBacklog('task_a.md', '# Задачі: x\n\n## Відкриті\n\nНемає.\n\n## Закриті\n\nНемає.\n')).toBeUndefined()
  expect(parseBacklog('task_a.md', '')).toBeUndefined()
  expect(parseBacklog('task_a.md', 'not a list, - [ ] in the middle of a line')).toBeUndefined()
})

test('a title is the bold lead, else the first sentence, cut short, with no full stop at the end', () => {
  expect(taskTitle('**Name.** Де: x')).toBe('Name')
  expect(taskTitle('**Name** (2026) done')).toBe('Name')
  expect(taskTitle('Plain first. Second.')).toBe('Plain first')
  expect(taskTitle('no stop at all')).toBe('no stop at all')
  const long = taskTitle(`**${'w'.repeat(300)}.** x`)
  expect(long.length).toBe(200)
  expect(long.endsWith('…')).toBe(true)
})

test('only files that look like task_<category>.md are read', () => {
  expect(isTaskFile('task_band.md')).toBe(true)
  expect(isTaskFile('task_world-map_2.md')).toBe(true)
  expect(isTaskFile('README.md')).toBe(false)
  expect(isTaskFile('task_.md')).toBe(false)
  expect(isTaskFile('task_a b.md')).toBe(false)
  expect(isTaskFile('task_a.md.bak')).toBe(false)
  expect(isTaskFile('../task_a.md')).toBe(false)
})

test('the rules for an agent are there, and name the folder and the file form', () => {
  const all = BACKLOG_RULES.join('\n')
  expect(all).toContain('agents/tasks/task_<категорія>.md')
  expect(all).toContain('- [ ]')
  expect(all).toContain('- [x]')
})

test('a task carries its own plan: the one it names with the word «План», and only in the architecture folder', () => {
  expect(planPathOf('Де: x. План `agents/architecture/ui/demo-plan.md`, ще `agents/architecture/a/b-plan.md`.')).toBe('agents/architecture/ui/demo-plan.md')
  expect(planPathOf('**План:** `agents/architecture/a/b-plan.md` (етапи).')).toBe('agents/architecture/a/b-plan.md')
  expect(planPathOf('Як: x. План — `agents/architecture/a/b-plan.md`.')).toBe('agents/architecture/a/b-plan.md')
  // a plan named in passing is another work's: it is not the task's own
  expect(planPathOf('Шкала — зроблено 2026-11-21 (план `agents/architecture/a/done-plan.md`).')).toBeUndefined()
  expect(planPathOf('рішення ЗБ.Р.11 плану `agents/architecture/a/b-plan.md`')).toBeUndefined()
  expect(planPathOf('Етап НЕ.9 — `agents/architecture/a/b-plan.md`')).toBeUndefined()
  expect(planPathOf('Сплан `agents/architecture/a/b-plan.md`')).toBeUndefined()
  expect(planPathOf('План agents/architecture/../../etc/x-plan.md')).toBeUndefined()
  expect(planPathOf('agents/ideas/demo-plan.md and agents/architecture/ui/notes.md')).toBeUndefined()
  const c = parseBacklog('task_a.md', '- [ ] **A.** План agents/architecture/x/y-plan.md\n- [ ] **B.** без плану\n')
  expect(c?.open[0]?.planFile).toBe('agents/architecture/x/y-plan.md')
  expect(c?.open[1]?.planFile).toBeUndefined()
})

test('a task as markdown is its line and the lines indented under it, taken back to the left edge', () => {
  const text = '- [ ] **One.** a\n  - [ ] sub\n\n  second paragraph\n- [ ] **Two.** b\n\n## Закриті\n\n- [x] **Old.** c\n'
  expect(taskBody(text, true, 1)).toEqual({ title: 'One', body: '**One.** a\n- [ ] sub\n\nsecond paragraph' })
  expect(taskBody(text, true, 2)?.body).toBe('**Two.** b')
  expect(taskBody(text, false, 1)?.title).toBe('Old')
  expect(taskBody(text, true, 3)).toBeUndefined()
  expect(taskBody('', true, 1)).toBeUndefined()
})

const STAGES = '# План\n\n__NEXT__\n\n## Етапи\n\n### ВТ.0 — a\n\n### ВТ.1 — b\n\n### ВТ.2 — c\n\n### 1. Формула (не етап)\n'

test('a plan says how far it has got: the stages before the one «Далі» names are done', () => {
  const at = (next: string) => stageProgress(STAGES.replace('__NEXT__', next))
  expect(at('Далі: ВТ.0 — Виконання: сам')).toEqual({ done: 0, total: 3 })
  expect(at('Далі: ВТ.2 — Виконання: сам')).toEqual({ done: 2, total: 3 })
  expect(at('Далі: — план завершено (закрито 2026-01-01)')).toEqual({ done: 3, total: 3 })
  expect(at('Далі: плану більше немає (все зроблено)')).toEqual({ done: 3, total: 3 })
})

test('a plan with no «Далі» line, no stages, or a next stage it does not list says nothing', () => {
  expect(stageProgress(STAGES.replace('__NEXT__', 'без рядка'))).toBeUndefined()
  expect(stageProgress('Далі: ВТ.0\n\nбез етапів')).toBeUndefined()
  expect(stageProgress(STAGES.replace('__NEXT__', 'Далі: ХХ.9 — щось'))).toBeUndefined()
  expect(stageProgress('')).toBeUndefined()
})

test('a name is plain text: «&lt;» is «<» and the backticks of code go', () => {
  expect(taskTitle('Критичний поріг &lt; 60 %: попередження.')).toBe('Критичний поріг < 60 %: попередження')
  expect(taskTitle('**Ключі `a.b*` і `c`.** x')).toBe('Ключі a.b* і c')
  expect(taskTitle('**A &amp; B &gt; C.** x')).toBe('A & B > C')
})

test('the text under a task\'s name leaves the bold name out, and a text with none is given whole', () => {
  expect(bodyAfterTitle('**Name.** Де: x.\n- [ ] sub')).toBe('Де: x.\n- [ ] sub')
  expect(bodyAfterTitle('Plain first. Second.')).toBe('Plain first. Second.')
})

test('a name is cut into lines at spaces, none longer than the width, and a word longer than a line is cut', () => {
  expect(wrapTitle('one two three four', 9)).toEqual(['one two', 'three', 'four'])
  expect(wrapTitle('short', 40)).toEqual(['short'])
  expect(wrapTitle('x'.repeat(20), 8)).toEqual(['x'.repeat(8), 'x'.repeat(8), 'xxxx'])
  expect(wrapTitle('aa ' + 'b'.repeat(10), 8)).toEqual(['aa', 'b'.repeat(8), 'bb'])
  expect(wrapTitle('', 10)).toEqual([''])
  // what is cut is put together again by the spaces it was cut at
  const t = 'Буксири взаємно закривають ділянки, коли на одній лінії стали кілька составів'
  expect(wrapTitle(t, 20).join(' ')).toBe(t)
  expect(wrapTitle(t, 20).every(l => l.length <= 20)).toBe(true)
})

test('only <name>-plan.md files in a plain folder are plans', () => {
  expect(isPlanFile('fatigue-plan.md')).toBe(true)
  expect(isPlanFile('fatigue-steps.md')).toBe(false)
  expect(isPlanFile('README.md')).toBe(false)
  expect(isPlanFile('a b-plan.md')).toBe(false)
  expect(isPlanFile('../x-plan.md')).toBe(false)
  expect(isPlanFolder('city-ai')).toBe(true)
  expect(isPlanFolder('..')).toBe(false)
  expect(isPlanFolder('a/b')).toBe(false)
})

test('a plan says its title, its own «Статус» line, and how far it has got', () => {
  const text = '# План: втома персонажа\n\n**Статус: зроблено 2026-11-21 (ВТ.0–ВТ.5, план виконано; код не закомічено).** Шкала втоми.\n\nДалі: ВТ.1 — Виконання: сам\n\n### ВТ.0 — a\n\n### ВТ.1 — b\n\n### ВТ.2 — c\n'
  expect(planInfo('fatigue-plan.md', text)).toEqual({
    file: 'fatigue-plan.md',
    title: 'Втома персонажа',
    status: 'зроблено 2026-11-21 (ВТ.0–ВТ.5, план виконано; код не закомічено).',
    progress: { done: 1, total: 3 },
    // its status begins with «зроблено»: the plan is finished, whatever the «Далі» line says of the stages
    isDone: true,
  })
})

test('the status is what the bold part says after its colon, else what follows it, cut short; no line, no status', () => {
  expect(planInfo('a-plan.md', '# План\n\n**Статус (2026-11-22): виконано.** Решта тексту.\n').status).toBe('виконано.')
  expect(planInfo('a-plan.md', '# План\n\n**Статус:** узгоджено, коду немає.\n').status).toBe('узгоджено, коду немає.')
  expect(planInfo('a-plan.md', '# План\n\n**Статус: ' + 'слово '.repeat(60) + '**\n').status?.length).toBe(180)
  const none = planInfo('some-name_plan.md'.replace('_', '-'), '# Інше\n\nбез рядка\n')
  expect(none.status).toBeUndefined()
  expect(none.progress).toBeUndefined()
  expect(none.title).toBe('Інше')
})

test('a plan with no heading is named by its file', () => {
  expect(planInfo('coal-delivery-plan.md', 'без заголовка').title).toBe('Coal delivery')
})

const stages = (last: number, prefix = 'ЕЦ') => Array.from({ length: last + 1 }, (_, i) => `### ${prefix}.${i} — крок\n`).join('\n')

test('a plan is finished when it says so in the words it keeps to, and not when it says less', () => {
  const done = (status: string, body = '') => planInfo('a-plan.md', `# План\n\n**Статус: ${status}**\n\n${body}`).isDone === true
  // its own «Далі» line has no stage left
  expect(planInfo('a-plan.md', '# План\n\nДалі: — план завершено\n\n### АП.0 — a\n').isDone).toBe(true)
  // the status begins with the word, or says «план виконано»
  expect(done('зроблено 2026-11-10 (ОУ.0–ОУ.8).')).toBe(true)
  expect(done('виконано, МД.0–МД.9.')).toBe(true)
  expect(done('закрито 2026-11-18 висновком.')).toBe(true)
  expect(done('узгоджено 2026-10-31; план виконано: АП.0–АП.6.')).toBe(true)
  // «КОД.a–КОД.b зроблено» with КОД.b the last stage the plan lists
  expect(done('ЕЦ.0–ЕЦ.11 зроблено 2026-11-08 (тести).', stages(11))).toBe(true)
  expect(done('ЕЦ.0–ЕЦ.8 зроблено 2026-11-08.', stages(11))).toBe(false)
  expect(done('ЕЦ.0–ЕЦ.11 зроблено 2026-11-08.')).toBe(false)
  // less than that is not finished
  expect(done('узгоджено 2026-11-14.')).toBe(false)
  expect(done('у коді.')).toBe(false)
  expect(done('зробленоНе слово')).toBe(false)
  expect(done('відкладено (рішення користувача): план не виконується.')).toBe(false)
  expect(planInfo('a-plan.md', '# План\n\nбез статусу\n').isDone).toBeUndefined()
  expect(planInfo('a-plan.md', '# План\n\nДалі: ВТ.1 — x\n\n### ВТ.0 — a\n\n### ВТ.1 — b\n').isDone).toBeUndefined()
})

test('stages written as «## КОД.N …» count like «### КОД.N — …», and a longer code or a number does not', () => {
  const text = '# План\n\n**Статус: СС.0–СС.2 зроблено.** Усе.\n\n## Карта\n\n## СС.0 Канон\n\n## СС.1 Функція\n\n## СС.2 Закриття\n\n## СС.У.1 не етап\n\n## 3. Числа\n\n## Ризики\n'
  expect(planInfo('a-plan.md', text).isDone).toBe(true)
  // the last stage it lists is СС.2: a status that stops before it is not finished
  expect(planInfo('a-plan.md', text.replace('СС.0–СС.2 зроблено', 'СС.0–СС.1 зроблено')).isDone).toBeUndefined()
  expect(stageProgress('Далі: СС.1 — x\n\n## СС.0 Канон\n\n## СС.1 Функція\n\n## СС.2 Закриття\n')).toEqual({ done: 1, total: 3 })
  expect(stageProgress('Далі: — план завершено\n\n## ВТ.0: a\n\n### ВТ.1 — b\n')).toEqual({ done: 2, total: 2 })
  expect(stageProgress('Далі: СС.0\n\n## СС.0Канон\n\n#### СС.1 глибше\n')).toBeUndefined()
})

test('the rules of a plan say where it lies, how its stages are written, and the exact terms of its finish', () => {
  const all = PLAN_RULES.join('\n')
  expect(all).toContain('agents/architecture/<тека>/<назва>-plan.md')
  expect(all).toContain('## КОД.N')
  expect(all).toContain('### КОД.N — ')
  expect(all).toContain('Далі: — план завершено')
  for (const word of ['зроблено', 'виконано', 'реалізовано', 'закрито']) expect(all).toContain(word)
  expect(all).toContain('КОД.a–КОД.b зроблено')
  expect(all).toContain('ВИМОГИ ЗАВЕРШЕННЯ')
})

test('what is copied for a task is its name, its file with the number, and its plan, each with its path; for a plan, its name and file', () => {
  expect(taskCopyText('Назва', '/p/agents/tasks/task_a.md', 3, true, '/p/agents/architecture/x/y-plan.md')).toBe(
    'Задача: Назва\nФайл задач: /p/agents/tasks/task_a.md (відкрита, №3)\nПлан: /p/agents/architecture/x/y-plan.md',
  )
  expect(taskCopyText('Назва', '/p/agents/tasks/task_a.md', 1, false)).toBe('Задача: Назва\nФайл задач: /p/agents/tasks/task_a.md (закрита, №1)')
  expect(planCopyText('Втома', '/p/agents/architecture/character/fatigue-plan.md')).toBe('План: Втома\nФайл: /p/agents/architecture/character/fatigue-plan.md')
})

test('a session asked about a plan gets the ask, the plan as «copy» gives it, and each task that names the plan', () => {
  const task = taskCopyText('Назва', '/p/agents/tasks/task_a.md', 3, true)
  expect(planStatePrompt('Втома', '/p/agents/architecture/x/y-plan.md', [task], '/p/agents/tasks')).toBe(
    `${PLAN_STATE_ASK}\n\nПлан: Втома\nФайл: /p/agents/architecture/x/y-plan.md\n\nЗадача: Назва\nФайл задач: /p/agents/tasks/task_a.md (відкрита, №3)`,
  )
  expect(PLAN_STATE_ASK).toMatch(/^Проаналізуй поточний стан плану і його актуальність\./)
  expect(PLAN_STATE_ASK).toContain('Opus')
  // with no task known, it is told where the tasks are
  expect(planStatePrompt('Втома', '/p/y-plan.md', [], '/p/agents/tasks')).toMatch(/\n\nЗадачі, що посилаються на план, — у \/p\/agents\/tasks$/)
})
