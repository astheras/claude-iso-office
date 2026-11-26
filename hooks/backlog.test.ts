import { expect, test } from 'claude-code/testing'

import { BACKLOG_RULES, bodyAfterTitle, isTaskFile, parseBacklog, planPathOf, stageProgress, taskBody, taskTitle, wrapTitle } from './backlog'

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
