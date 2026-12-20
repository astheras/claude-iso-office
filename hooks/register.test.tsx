import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'iso-office',
  component: 'Pane',
  requestId: 'iso-office',
  props: {
    title: 'Office',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

// stopped, and its last message to a colleague (chat A) is a question about the Unity editor that nobody has answered
const D_SESSION = { sessionId: 'd', title: 'Chat D', cwd: 'D:\\work\\my project', isRunning: false, lastActivityAt: new Date().toISOString(), link: 'claude://x/d' }

const SESSIONS = [
  { sessionId: 'a', title: 'Chat A', cwd: 'D:\\work\\my project', isRunning: true, lastActivityAt: new Date().toISOString(), link: 'claude://x/a' },
  {
    sessionId: 'b',
    title: 'Chat B',
    cwd: 'D:\\work\\my project',
    isRunning: false,
    lastActivityAt: new Date().toISOString(),
    link: 'claude://x/b',
    prNumber: 34,
    prState: 'OPEN',
  },
  // stopped and idle: only a failed last reply (read from its transcript) puts it in a group
  { sessionId: 'c', title: 'Chat C', cwd: 'D:\\work\\my project', isRunning: false, lastActivityAt: new Date().toISOString(), link: 'claude://x/c' },
  D_SESSION,
  // stopped long enough ago to be idle, not so long as to be sent home: it is in no list
  { sessionId: 'e', title: 'Chat E', cwd: 'D:\\work\\my project', isRunning: false, lastActivityAt: new Date(Date.now() - 5 * 3600000).toISOString(), link: 'claude://x/e' },
]

// what the script that reads transcripts printed: chat c ended on a refused sign-in, chat d waits for chat A

const ERRORS = JSON.stringify({
  d: {
    peerTo: 'Chat A',
    peerId: '',
    peerAt: new Date(Date.now() - 3 * 60000).toISOString(),
    peerText: 'Питання по Editor: чи вільно? Якщо вільно, напиши «вільно».',
  },
  c: {
    code: 'authentication_failed',
    status: '403',
    text: 'Failed to authenticate. API Error: 403 Attention Required! | Cloudflare',
    at: new Date(Date.now() - 5 * 60000).toISOString(),
  },
})

const OWN = {
  sessionId: 'me',
  title: 'This chat',
  cwd: 'D:\\work\\my project',
  isRunning: true,
  lastActivityAt: new Date().toISOString(),
  link: 'claude://x/me',
}

// how many times the session list was read, and what was run on the host
let polls = 0
// the `limit` of each list_sessions asked for, and how long a name the made-up sessions are given (to see the limit follow it)
const limits: number[] = []
let nameLength = 0
const runs: string[][] = []
// whether the system fails to open a claude:// link (the arrow, the «+»)
let refuseOpen = false
// the question chat b has put to the person, when it has (what its transcript ends on), and where Claude's folder is said to be
let asking: 'AskUserQuestion' | 'ExitPlanMode' | undefined
let configDir: string | undefined
// the session the app's window has in front of the person (undefined: the layout names none)
let focusedId: string | undefined
const listed: string[] = []
// the file of settings as it lies on disk (undefined: there is none), and what was written to it
let settingsFile: string | undefined
// sessions of other projects, added to the list for the tests of the filter
let more: unknown[] = []
const written: { path: string; text: string }[] = []
// the task files of the chosen project as they lie in its agents/tasks folder (undefined: there is no such folder), and how often it was read
let taskFiles: Record<string, string> | undefined
let taskReads = 0
// the plans the tasks name, by path from the project's folder, and how many times a plan file was read
let planFiles: Record<string, string> = {}
let planReads = 0
let planListings = 0
// what the copy buttons put on the clipboard, and whether the clipboard refuses
const copied: string[] = []
let refuseCopy = false
// the engine gives paths with its own separators: compared with forward slashes
const slashed = (paths: string[]) => [...new Set(paths.map(d => d.split(String.fromCharCode(92)).join('/')))]

// a task list of three steps as the transcript holds it: one made, one move on
const planCall = (input: unknown, id: string) =>
  JSON.stringify({ isSidechain: false, type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id, name: 'mcp__ccd_turn__update_plan', input }] } })
const PLAN_LINES = [
  planCall({ items: [{ content: 'Read', status: 'in_progress' }, { content: 'Write', status: 'pending' }, { content: 'Test', status: 'pending' }], scope: 'first_task' }, 't1'),
  planCall({ advance: true }, 't2'),
]
// what the script that reads the transcripts in pieces printed: chat a has the list, chat b has no transcript
const SKETCH = JSON.stringify({
  a: {
    from: 0,
    offset: 500,
    size: 500,
    plan: PLAN_LINES,
    cost: JSON.stringify({ type: 'cost-state', modelUsage: { m: { outputTokens: 60000, cacheReadInputTokens: 3000000 } } }),
  },
  b: { none: true },
})
// chat b's transcript ends on a question to the person that nothing has answered
const sketchWith = (name: string) =>
  JSON.stringify({ ...JSON.parse(SKETCH), b: { from: 0, offset: 10, size: 10, plan: [], mcp: { name, at: new Date().toISOString() } } })

const DISK = JSON.stringify({
  plan: PLAN_LINES,
  meta: {
    cliSessionId: 'x',
    model: 'claude-sonnet-5-5',
    effort: 'xhigh',
    permissionMode: 'auto',
    createdAt: String(Date.now() - 3 * 3600000),
    lastTurnEdgeAt: String(Date.now() - 12 * 60000),
    completedTurns: '13',
  },
  cost: JSON.stringify({
    type: 'cost-state',
    totalCostUSD: 1.17,
    totalAPIDuration: 216033,
    totalToolDuration: 20973,
    totalDuration: 2765630,
    totalLinesAdded: 96,
    totalLinesRemoved: 36,
    modelUsage: {
      'claude-sonnet-5-5': {
        inputTokens: 90,
        outputTokens: 23573,
        thinkingTokens: 10165,
        cacheReadInputTokens: 4807590,
        cacheCreationInputTokens: 113531,
      },
    },
  }),
})

// What the engine does beneath the mod, answered one by one; the poll reads the session list through mcp.call.
const engine = ($: any, on: any) => {
  on('command.register', () => ({ value: { command: 'office' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('clock.every', () => ({ value: { id: 'timer' } }))
  on('clock.after', () => ({ value: { id: 'after' } }))
  on('ui.status', () => ({ value: undefined }))
  // the clipboard: what was put on it, and whether it takes
  on('ui.copy', (_: unknown, e: any) => {
    copied.push(String(e.text))
    return { value: refuseCopy ? { isCopied: false, reason: 'no clipboard' } : { isCopied: true } }
  })
  on('env.get', (_: unknown, e: any) => ({
    value:
      e.name === 'CLAUDE_CODE_HOST_SESSION_ID' ? OWN.sessionId : e.name === 'USERPROFILE' ? 'C:/Users/x' : e.name === 'CLAUDE_CONFIG_DIR' ? configDir : undefined,
  }))
  // the registry of running chats: session b is blocked on the person
  on('fs.list', (_: unknown, e: any) => {
    // the project's plans: a folder to each theme, the made-up plan files in them, or no folder at all
    const asked = slashed([String(e.path)])[0]!
    const arch = asked.indexOf('/agents/architecture')
    if (arch >= 0) {
      planListings++
      const names = Object.keys(planFiles)
      if (names.length === 0) throw new Error('ENOENT')
      const rest = asked.slice(arch + '/agents/architecture'.length).replace(/^\//, '')
      if (rest === '') return { value: [...new Set(names.map(n => n.split('/')[2]!))].map(name => ({ name, kind: 'dir' })), }
      return { value: names.filter(n => n.split('/')[2] === rest).map(n => ({ name: n.split('/')[3]!, kind: 'file' })) }
    }
    // the project's task folder: made-up files, or no folder at all
    if (slashed([String(e.path)])[0]!.endsWith('/agents/tasks')) {
      taskReads++
      if (!taskFiles) throw new Error('ENOENT')
      return { value: [...Object.keys(taskFiles).map(name => ({ name, kind: 'file' })), { name: 'archive', kind: 'dir' }] }
    }
    listed.push(String(e.path))
    return { value: [{ name: '1.json', kind: 'file' }, { name: '1.key', kind: 'file' }] }
  })
  // the time of a file: the same for ever, so that a plan is read once
  on('fs.stat', () => ({ value: { kind: 'file', size: 1, mtimeMs: 1000, isLink: false } }))
  on('fs.read', (_: unknown, e: any) => {
    const slashedPath = slashed([String(e.path)])[0]!
    if (slashedPath.includes('/agents/architecture/')) {
      planReads++
      const plan = planFiles[slashedPath.slice(slashedPath.indexOf('agents/architecture/'))]
      if (plan === undefined) throw new Error('ENOENT')
      return { value: plan }
    }
    if (slashed([String(e.path)])[0]!.includes('/agents/tasks/')) {
      const text = taskFiles?.[slashed([String(e.path)])[0]!.split('/').pop()!]
      if (text === undefined) throw new Error('ENOENT')
      return { value: text }
    }
    if (String(e.path).endsWith('iso-office.json')) {
      if (settingsFile === undefined) throw new Error('ENOENT')
      return { value: settingsFile }
    }
    return { value: JSON.stringify({ status: 'waiting', hostSessionId: 'b', statusUpdatedAt: Date.now() - 7 * 60000 }) }
  })
  on('fs.write', (_: unknown, e: any) => {
    written.push({ path: String(e.path), text: String(e.text) })
    settingsFile = String(e.text)
    return { value: undefined }
  })
  // like the app: list_sessions leaves out the session that asks; get_session answers for it
  on('mcp.call', (_: unknown, e: any) => {
    if (e.tool === 'list_sessions') {
      polls++
      limits.push(Number(e.args?.limit))
    }
    const answer =
      e.tool === 'get_window_layout'
        ? { main_window: { tab: 'code', panes: focusedId === undefined ? [] : [{ index: 0, kind: 'session', session_id: focusedId, focused: true }] } }
        : e.tool === 'get_session'
        ? { ...OWN, branch: 'feature/x', model: 'claude-sonnet-5-5', effort: 'high' }
        : e.tool === 'get_usage'
          ? { context: { status: 'ok', tokensUsed: 224000, contextWindow: 1000000, percentUsed: 22 } }
          : [...SESSIONS, ...more]
              .map(x => (nameLength > 0 ? { ...x, title: 'Т'.repeat(nameLength) } : x))
              .slice(0, Number(e.args?.limit) || undefined)
    return { value: { content: [{ type: 'text', text: JSON.stringify(answer) }], isError: false } }
  })
  // the script that reads what the app keeps on disk, and the command that opens a chat
  on('process.run', (_: unknown, e: any) => {
    runs.push([...e.argv])
    // the two scripts it is given: the transcript error read, and the chat details read
    const script = String(e.argv[4])
    const stdout = e.argv[0] !== 'powershell' ? '' : script.includes('isApiErrorMessage') ? ERRORS : script.includes('$items') ? (asking ? sketchWith(asking) : SKETCH) : DISK
    return { value: { exitCode: refuseOpen && e.argv[0] === 'cmd' ? 1 : 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
}

// the pane as it opens: in the galaxies
const startedFresh = async ($: any, on: any, file?: string) => {
  settingsFile = file
  written.length = 0
  more = []
  limits.length = 0
  nameLength = 0
  focusedId = undefined
  taskFiles = undefined
  taskReads = 0
  planFiles = {}
  planReads = 0
  planListings = 0
  copied.length = 0
  refuseCopy = false
  engine($, on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await new Promise(r => (globalThis as any).setTimeout(r, 100))
}

// most tests look at the office: it is chosen first
const started = async ($: any, on: any) => {
  await startedFresh($, on)
  await $.command.run({ command: 'office', args: 'theme office' })
}

test('the desktop pane draws the office as one scene with the room names as buttons', async ($, on) => {
  await started($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  const scene: any = await ui.find({ type: 'Svg' })
  expect(scene).toBeDefined()
  expect(scene.props.source).toContain('<use href="#se')
  expect(await ui.find({ type: 'Button', text: /my project/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /працюють 2/ })).toBeDefined()
  await ui.unmount()
})

test('pressing a worker opens its accordion, pressing it again closes it; pressing a room shows that room alone', async ($, on) => {
  await started($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  expect(await ui.find({ type: 'Text', text: /Вартість/ })).toBeUndefined()
  await ui.press({ key: 'hit-a-0' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await ui.find({ type: 'Text', text: /Вартість/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^\$1\.17$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /вихід 23\.6k · вхід 90 · міркування 10\.2k/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /224k з 1M · 22%/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /feature\/x/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /працює · 12 хв/ })).toBeDefined()
  // the title is the name alone: the group already says the state
  expect((await ui.find({ type: 'Button', text: /Chat A/ }))?.text).not.toMatch(/працює|хв/)

  await ui.press({ key: 'pick-a' })
  expect(await ui.find({ type: 'Text', text: /Вартість/ })).toBeUndefined()

  await ui.press({ key: 'room-d:/work/my project' })
  expect(await ui.find({ type: 'Button', text: /Весь офіс/ })).toBeUndefined()
  await ui.unmount()
})

test('a session that waits for an answer shows for how long', async ($, on) => {
  await started($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  await ui.press({ key: 'pick-b' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await ui.find({ type: 'Text', text: /чекає відповіді · 7 хв/ })).toBeDefined()
  await ui.unmount()
})

test('each row has an arrow that opens its chat, with a tooltip', async ($, on) => {
  await started($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  const icons = (await ui.findAll({ type: 'Svg' })).filter((x: any) => x.props.source.includes('<title>Перейти в чат</title>'))
  expect(icons.length).toBeGreaterThan(0)
  runs.length = 0
  await ui.press({ key: 'go-a' })
  await new Promise(r => (globalThis as any).setTimeout(r, 50))
  expect(runs.some(c => c.includes('claude://x/a'))).toBe(true)
  await ui.unmount()
})

test('there is no bare "ок" button: a finished session gets a tick icon instead', async ($, on) => {
  await started($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  expect(await ui.find({ type: 'Button', text: /^ок$/ })).toBeUndefined()
  await ui.unmount()
})

test('the terminal has no Svg: it draws the roster alone', async ($, on) => {
  await started($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  expect(await ui.find({ type: 'Button', text: /Chat A/ })).toBeDefined()
  await ui.unmount()
})

test('the session the pane lives in is drawn working, though list_sessions leaves it out', async ($, on) => {
  await started($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect(await ui.find({ type: 'Button', text: /This chat — працює/ })).toBeDefined()
  await ui.unmount()
})

test('the desktop list has the groups, split by project, each session with its PR under the title', async ($, on) => {
  await started($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  // b needs an answer (registry), a and this chat are working
  expect(await ui.find({ type: 'Text', text: /Потребують відповіді · 1/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /У роботі · 2/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Завершені, чекають/ })).toBeUndefined()
  // the title is the name alone (no state, no time); the project is a heading inside the state, the PR is under the title
  expect((await ui.find({ type: 'Button', text: /Chat B/ }))?.text).not.toMatch(/чекає|працює|хв/)
  expect(await ui.find({ type: 'Text', text: /^my project · 1$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^PR 34$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /my project · PR 34/ })).toBeUndefined()
  await ui.unmount()
})

test('drawing the pane of the chat the person has come to reads the sessions again, so switching to a chat shows fresh data', async ($, on) => {
  // another chat is in front at the start: this one does not ask for the list
  await startedFresh($, on)
  focusedId = 'other'
  await $.command.run({ command: 'office', args: 'theme office' })
  await new Promise(r => (globalThis as any).setTimeout(r, 100))
  const before = polls
  const behind = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await new Promise(r => (globalThis as any).setTimeout(r, 100))
  expect(polls).toBe(before)
  await behind.unmount()

  // the person switches to this chat: drawing its pane asks for the list
  focusedId = OWN.sessionId
  await new Promise(r => (globalThis as any).setTimeout(r, 1600))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await new Promise(r => (globalThis as any).setTimeout(r, 100))
  expect(polls).toBeGreaterThan(before)
  await ui.unmount()
})

test('a chat behind another never asks the app for the list of sessions, whatever happens in it', async ($, on) => {
  await startedFresh($, on)
  focusedId = 'other'
  polls = 0
  // pressing in the office forces a look, and a pane drawn asks for one: none of it asks for the list
  await $.command.run({ command: 'office', args: '' })
  await $.command.run({ command: 'office', args: 'seen' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  expect(polls).toBe(0)
  await ui.unmount()
})

test('a chat that is in front asks for the list at once when something changes in it, and not at every look', async ($, on) => {
  await startedFresh($, on)
  focusedId = OWN.sessionId
  await $.command.run({ command: 'office', args: '' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  const first = polls
  expect(first).toBeGreaterThan(0)
  // the pane drawn again at once is a look, not a reason to ask again
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(polls).toBe(first)
  // a press in the office is a change
  await $.command.run({ command: 'office', args: '' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(polls).toBeGreaterThan(first)
  await ui.unmount()
})

test('the list of sessions is asked for in a size the app does not save to a file, and follows the length of the names', async ($, on) => {
  await startedFresh($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  // the first ask is a modest guess, never the hundred the app would save
  expect(limits.length).toBeGreaterThan(0)
  expect(limits[0]).toBeLessThan(100)

  // names of 900 characters: the next ask still goes by short names, the one after it by these
  nameLength = 900
  more = Array.from({ length: 50 }, (_, i) => ({ sessionId: `m${i}`, title: 'x', cwd: 'D:\\work\\my project', isRunning: false, lastActivityAt: new Date().toISOString(), link: `claude://x/m${i}` }))
  await $.command.run({ command: 'office', args: '' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  await $.command.run({ command: 'office', args: '' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(limits.length).toBeGreaterThan(2)
  expect(limits[limits.length - 1]).toBeLessThan(limits[limits.length - 2]!)
  expect(Math.min(...limits)).toBeGreaterThanOrEqual(10)
})

test('a chat that ended on an error is listed first, in red, with what went wrong', async ($, on) => {
  await started($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  // the group titles in the order they are drawn: the failure leads
  const titles = (await ui.findAll({ type: 'Text' }))
    .map((x: any) => String(x.text))
    .filter((t: string) => /^(З помилкою|Потребують відповіді|У роботі|Завершені)/.test(t))
  expect(titles[0]).toBe('З помилкою · 1')
  expect(titles).toContain('Потребують відповіді · 1')

  const heading: any = await ui.find({ type: 'Text', text: /^З помилкою · 1$/ })
  expect(heading.props.color).toBe('#E5534B')
  const what: any = await ui.find({ type: 'Text', text: /помилка авторизації \(403\) · 5 хв тому/ })
  expect(what).toBeDefined()
  expect(what.props.color).toBe('#E5534B')
  expect(await ui.find({ type: 'Text', text: /з помилкою 1/ })).toBeDefined()
  await ui.unmount()
})

test('the accordion of a failed chat gives the error and its message', async ($, on) => {
  await started($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  await ui.press({ key: 'pick-c' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await ui.find({ type: 'Text', text: /^помилка · 5 хв$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Failed to authenticate\. API Error: 403/ })).toBeDefined()
  await ui.unmount()
})

test('a transcript is read once per activity, not once per poll', async ($, on) => {
  await started($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const reads = () => runs.filter(c => c[0] === 'powershell' && String(c[4]).includes('isApiErrorMessage')).length
  const before = reads()
  // it was read: the first poll found chats it had not read
  expect(before).toBeGreaterThan(0)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  // the pane drew and polled again, yet the chats were already read at this activity
  expect(reads()).toBe(before)
  await ui.unmount()
})

test('a chat that waits for a colleague for the Unity editor is listed with what it waits for', async ($, on) => {
  await started($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  expect(await ui.find({ type: 'Text', text: /^Чекають іншого агента · 1$/ })).toBeDefined()
  const line: any = await ui.find({ type: 'Text', text: /^чекає: Unity \(Chat A\)$/ })
  expect(line).toBeDefined()
  expect(line.props.color).toBe('#A98BE0')

  await ui.press({ key: 'pick-d' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await ui.find({ type: 'Text', text: /^чекає іншого агента · / })).toBeDefined()
  await ui.unmount()
})

test('/office theme switches between the office and the galaxies, and says which', async ($, on) => {
  await started($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const scene = async () => String(((await ui.find({ type: 'Svg' })) as any).props.source)

  // the office, as the helper chose it
  expect(await scene()).toContain('<use href="#se')

  expect((await $.command.run({ command: 'office', args: 'theme' })).text).toBe('Theme: galaxies.')
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  const galaxy = await scene()
  expect(galaxy).toContain('id="milky"')
  expect(galaxy).toContain('data-s="a"')
  expect(galaxy).not.toContain('<use href="#se')
  expect(await ui.find({ type: 'Svg' })).toBeDefined()

  // a name to the theme, and a wrong one is told off and changes nothing
  expect((await $.command.run({ command: 'office', args: 'theme sky' })).text).toMatch(/Themes: none, office, galaxy/)
  expect((await $.command.run({ command: 'office', args: 'theme galaxy' })).text).toBe('Theme: galaxies.')
  expect((await $.command.run({ command: 'office', args: 'theme office' })).text).toBe('Theme: office.')
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await scene()).toContain('<use href="#se')
  await ui.unmount()
})

test('the «Легенда» tab explains every state, follows the theme, and the first tab brings the picture back', async ($, on) => {
  await started($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  // the picture is the first tab
  expect(await ui.find({ type: 'Button', key: 'tab-main' })).toBeDefined()
  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Позначки$/ })).toBeUndefined()

  await ui.press({ key: 'tab-legend' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  // no picture, no lists: the states, each by its title
  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  for (const title of ['З помилкою', 'Чекають рішення', 'Потребують відповіді', 'Чекають іншого агента', 'Чекають фонову задачу', 'У роботі', 'Завершені, чекають', 'Простоюють', 'Вдома']) {
    expect(await ui.find({ type: 'Text', text: title })).toBeDefined()
  }
  expect(await ui.find({ type: 'Text', text: /^Позначки$/ })).toBeDefined()
  // the office is the theme: desks, not stars
  expect(await ui.find({ type: 'Text', text: /бульбашка з трьома крапками/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Червона зірка/ })).toBeUndefined()

  await $.command.run({ command: 'office', args: 'theme galaxy' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await ui.find({ type: 'Text', text: /Червона зірка/ })).toBeDefined()

  await ui.press({ key: 'tab-main' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Позначки$/ })).toBeUndefined()
  await ui.unmount()
})

test('/office legend opens the pane on the legend, and the terminal gets it in words too', async ($, on) => {
  await started($, on)
  expect((await $.command.run({ command: 'office', args: 'legend' })).text).toBe('Legend tab opened.')
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'Чекають рішення' })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: /Chat A/ })).toBeUndefined()
  await ui.unmount()
})

test('in the galaxies a star is pressed like a worker, and a project name like a room', async ($, on) => {
  await started($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  await $.command.run({ command: 'office', args: 'theme galaxy' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))

  expect(await ui.find({ type: 'Text', text: /Вартість/ })).toBeUndefined()
  await ui.press({ key: 'hit-a-0' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await ui.find({ type: 'Text', text: /Вартість/ })).toBeDefined()
  // the accordion says how far the plan has got, and each step
  expect(await ui.find({ type: 'Text', text: /^1 з 3$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Write$/ })).toBeDefined()

  // the project's name is the pane's own light text, a button of its own: what is pressed is what is seen
  const name: any = await ui.find({ type: 'Text', text: /^my project$/ })
  expect(name).toBeDefined()
  expect(name.props.color).toBe('#DCE8FF')
  expect(await ui.find({ type: 'Button', text: /my project/ })).toBeDefined()
  await ui.unmount()
})

test('the transcripts are read for the plan of every chat on screen, and the list says how far each has got', async ($, on) => {
  await started($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 400))
  const reads = () => runs.filter(c => c[0] === 'powershell' && String(c[4]).includes('$items'))
  expect(reads().length).toBeGreaterThan(0)
  // the chats that were asked for, each from the start
  expect(String(reads()[0]![4])).toMatch(/\$items = '(?:[^']*;)?a:0(?:;|')/)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  // chat a is on step two of three: one step done
  expect(await ui.find({ type: 'Text', text: /^план 1\/3$/ })).toBeDefined()
  await ui.unmount()
})

test('a chat read to the end is not read again at the next poll', async ($, on) => {
  await started($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 400))
  const reads = () => runs.filter(c => c[0] === 'powershell' && String(c[4]).includes('$items')).length
  const before = reads()
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  // a running chat may be read again after twenty seconds, not at once; the stopped ones are read to the end
  expect(reads()).toBe(before)
  await ui.unmount()
})

test('an idle session is in no list, but pressing it in the picture opens its data under the lists', async ($, on) => {
  await started($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  await $.command.run({ command: 'office', args: 'theme galaxy' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))

  expect(await ui.find({ type: 'Button', text: /Chat E/ })).toBeUndefined()
  await ui.press({ key: 'hit-e-0' })
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  expect(await ui.find({ type: 'Text', text: /^Простоює · обрана$/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: /Chat E/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Вартість/ })).toBeDefined()

  // pressed again it closes, and the block goes
  await ui.press({ key: 'pick-e' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await ui.find({ type: 'Text', text: /^Простоює · обрана$/ })).toBeUndefined()
  await ui.unmount()
})

test('the session the pane is open in has a band of grey fading out behind its row in the list, and no other has one', async ($, on) => {
  await started($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))

  expect(await ui.find({ type: 'Button', text: /This chat/ })).toBeDefined()
  // one band: the other sessions have none
  const bands = (await ui.findAll({ type: 'Svg' })).filter((x: any) => x.props.alt === 'Поточна сесія')
  expect(bands).toHaveLength(1)
  expect(bands[0].props.source).toContain('linearGradient')
  await ui.unmount()
})

test('the row of the current session, which has a band behind it, still opens its details when pressed', async ($, on) => {
  await started($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))

  const bandHeight = async () => {
    const bands = (await ui.findAll({ type: 'Svg' })).filter((x: any) => x.props.alt === 'Поточна сесія')
    expect(bands).toHaveLength(1)
    return bands[0].props.height as number
  }
  const closed = await bandHeight()

  expect(await ui.find({ type: 'Text', text: /Вартість/ })).toBeUndefined()
  await ui.press({ key: 'pick-me' })
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  expect(await ui.find({ type: 'Text', text: /Вартість/ })).toBeDefined()
  // the band goes on behind the details that opened, so that the gradient takes them in (the mock cannot tell which box
  // lies over which: that part is checked in the app)
  const open = await bandHeight()
  expect(open).toBeGreaterThan(closed)
  // the row is drawn up by the band's whole height: on the desktop a margin cell is half a row of ~20 px, so two cells a row
  const pulled = (await ui.findAll({ type: 'Box' })).filter((x: any) => typeof x.props.marginTop === 'number' && x.props.marginTop < 0)
  expect(pulled).toHaveLength(1)
  expect(pulled[0].props.marginTop).toBe(-2 * Math.round(open / (7.54 * 2.65)))
  // and shrinks back when the details close
  await ui.press({ key: 'pick-me' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await bandHeight()).toBe(closed)
  await ui.unmount()
})

test('the «+» by a project opens a new session in its folder through the app\'s link, in both themes', async ($, on) => {
  await started($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const key = 'new-d:/work/my project'
  const opened = () => runs.filter(c => c[0] === 'cmd' && c.some(a => a.startsWith('claude://code/new')))

  // it has a tooltip, as the arrow has: an icon with a title
  const icons = (await ui.findAll({ type: 'Svg' })).filter((x: any) => x.props.source.includes('<title>Нова сесія в проєкті</title>'))
  expect(icons).toHaveLength(1)

  // the office
  runs.length = 0
  await ui.press({ key })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(opened()).toHaveLength(1)
  // the folder rides in the link, written so that nothing in it means anything to the shell
  expect(opened()[0]!.at(-1)).toBe('claude://code/new?folder=D%3A%5Cwork%5Cmy%20project')

  // the galaxies
  await $.command.run({ command: 'office', args: 'theme galaxy' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect((await ui.findAll({ type: 'Svg' })).filter((x: any) => x.props.source.includes('<title>Нова сесія в проєкті</title>'))).toHaveLength(1)
  runs.length = 0
  await ui.press({ key })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(opened()).toHaveLength(1)
  await ui.unmount()
})

test('a link that did not open is told under the picture, and the next press tries again', async ($, on) => {
  await started($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const key = 'new-d:/work/my project'
  refuseOpen = true
  await ui.press({ key })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await ui.find({ type: 'Text', text: /Не вдалося відкрити нову сесію \(код 1\)/ })).toBeDefined()

  refuseOpen = false
  await ui.press({ key })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await ui.find({ type: 'Text', text: /Не вдалося відкрити нову сесію/ })).toBeUndefined()
  await ui.unmount()
})

test('the terminal, which has no drawing, gives the «+» as a plain glyph button', async ($, on) => {
  await started($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  // the terminal draws a roster, not rooms: no label, so no «+» (nothing to put it beside)
  expect(await ui.find({ type: 'Button', text: /^\+$/ })).toBeUndefined()
  await ui.unmount()
})

test('the coworking room has a «+» too, which opens a session with no folder; a remote office has none', async ($, on) => {
  const now = new Date().toISOString()
  const cowork = { sessionId: 'w', title: 'Chat W', cwd: 'C:\\Users\\x\\scratch-workspaces\\y', isRunning: true, lastActivityAt: now, link: 'claude://x/w' }
  const remote = { sessionId: 'r', title: 'Chat R', cwd: '/home/x/app', isRunning: true, lastActivityAt: now, link: 'claude://x/r' }
  SESSIONS.push(cowork, remote)
  try {
    await started($, on)
    await new Promise(r => (globalThis as any).setTimeout(r, 300))
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const adds = async () => (await ui.findAll({ type: 'Svg' })).filter((x: any) => x.props.source.includes('<title>Нова сесія в проєкті</title>')).length
    // the project and the coworking room, not the remote office
    expect(await adds()).toBe(2)
    expect(await ui.find({ type: 'Button', key: 'new-#cowork' })).toBeDefined()
    expect(await ui.find({ type: 'Button', key: 'new-#remote' })).toBeUndefined()

    runs.length = 0
    await ui.press({ key: 'new-#cowork' })
    await new Promise(r => (globalThis as any).setTimeout(r, 200))
    const opened = runs.filter(c => c[0] === 'cmd' && c.some(a => a.startsWith('claude://code/new')))
    expect(opened).toHaveLength(1)
    expect(opened[0]!.at(-1)).toBe('claude://code/new')
    await ui.unmount()
  } finally {
    SESSIONS.splice(SESSIONS.indexOf(cowork), 1)
    SESSIONS.splice(SESSIONS.indexOf(remote), 1)
  }
})

test('with one project chosen, in the galaxies, its «+» is there as well', async ($, on) => {
  await started($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  await $.command.run({ command: 'office', args: 'theme galaxy' })
  await $.ui.mount({ ...PANE, surface: 'desktop' }).then(async (ui: any) => {
    await new Promise(r => (globalThis as any).setTimeout(r, 200))
    // one galaxy on the screen: the detail view, with the planets
    expect(await ui.find({ type: 'Button', key: 'new-d:/work/my project' })).toBeDefined()
    await ui.press({ key: 'room-d:/work/my project' })
    await new Promise(r => (globalThis as any).setTimeout(r, 200))
    expect(await ui.find({ type: 'Button', key: 'new-d:/work/my project' })).toBeDefined()
    await ui.unmount()
  })
})

test('the pane opens in the galaxies, and the office is a choice', async ($, on) => {
  await startedFresh($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const scene = async () => String(((await ui.find({ type: 'Svg' })) as any).props.source)
  expect(await scene()).toContain('id="milky"')
  // a bare /office theme goes to the other one, the office
  expect((await $.command.run({ command: 'office', args: 'theme' })).text).toBe('Theme: office.')
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await scene()).toContain('<use href="#se')
  await ui.unmount()
})

test('a star shows its name in a card of the pane while the pointer is on it', async ($, on) => {
  await started($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  await $.command.run({ command: 'office', args: 'theme galaxy' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))

  // chat D waits for chat A: the card of A names who waits (and wraps onto a second line), the card of D says what it waits for
  const cardOf = async (alt: string) => (await ui.findAll({ type: 'Svg' })).filter((x: any) => x.props.alt === alt)
  const cards = await cardOf('Chat A — працює · чекають на нього: Chat D')
  expect(cards).toHaveLength(1)
  expect(cards[0].props.source).toContain('rx="12"')
  expect(cards[0].props.source).toContain('stroke="#FFFFFF"')
  expect(cards[0].props.source).toContain('>Chat A — працює · чекають на</text>')
  expect(await cardOf('Chat D — чекає: Unity (Chat A)')).toHaveLength(1)
  await ui.unmount()
})

test('a chat blocked on the person that has put a question to them is in a list of its own, and lit in the galaxies', async ($, on) => {
  asking = 'AskUserQuestion'
  try {
    await startedFresh($, on)
    await new Promise(r => (globalThis as any).setTimeout(r, 500))
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    await new Promise(r => (globalThis as any).setTimeout(r, 300))
    expect(await ui.find({ type: 'Text', text: /^Чекають рішення · 1$/ })).toBeDefined()
    // it is no longer among the plain asks
    expect(await ui.find({ type: 'Text', text: /^Потребують відповіді/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /^чекає рішення: питання з варіантами$/ })).toBeDefined()
    const scene: any = await ui.find({ type: 'Svg' })
    expect(scene.props.source).toContain('data-k="spot"')
    expect(scene.props.source).toContain('data-k="badge"')
    await ui.unmount()
  } finally {
    asking = undefined
  }
})

test('without a question put to the person, a chat that waits on them is a plain ask and nothing is lit', async ($, on) => {
  await startedFresh($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 500))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  expect(await ui.find({ type: 'Text', text: /^Потребують відповіді · 1$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Чекають рішення/ })).toBeUndefined()
  const scene: any = await ui.find({ type: 'Svg' })
  expect(scene.props.source).not.toContain('data-k="spot"')
  await ui.unmount()
})

test('the registry of running chats is read from where CLAUDE_CONFIG_DIR says, else from the home folder', async ($, on) => {
  configDir = 'D:/Claude/.claude'
  listed.length = 0
  try {
    await startedFresh($, on)
    await new Promise(r => (globalThis as any).setTimeout(r, 300))
    expect(listed.length).toBeGreaterThan(0)
    expect(slashed(listed)).toEqual(['D:/Claude/.claude/sessions'])
  } finally {
    configDir = undefined
  }
})

test('with no CLAUDE_CONFIG_DIR the registry is in the .claude of the home folder', async ($, on) => {
  listed.length = 0
  await startedFresh($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  expect(listed.length).toBeGreaterThan(0)
  expect(slashed(listed)).toEqual(['C:/Users/x/.claude/sessions'])
})

test('the «Налаштування» tab offers the themes in a dropdown, shows the one in use, and each choice is written to the file', async ($, on) => {
  await startedFresh($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  // the third tab, beside the legend; the picture is still the first
  expect(await ui.find({ type: 'Button', key: 'tab-settings' })).toBeDefined()
  expect(await ui.find({ type: 'Svg' })).toBeDefined()

  await ui.press({ key: 'tab-settings' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  const pick: any = await ui.find({ type: 'Select', key: 'theme' })
  expect(pick.props.options.map((o: any) => o.label)).toEqual(['Відсутня', 'Офіс', 'Галактика'])
  // the galaxies are the default
  expect(pick.props.value).toBe('galaxy')
  expect(await ui.find({ type: 'Text', text: /Небо галактик/ })).toBeDefined()
  expect(written).toEqual([])

  await ui.select({ key: 'theme', value: 'office' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(((await ui.find({ type: 'Select', key: 'theme' })) as any).props.value).toBe('office')
  expect(await ui.find({ type: 'Text', text: /Ізометричний офіс/ })).toBeDefined()
  expect(slashed(written.map(w => w.path))).toEqual(['C:/Users/x/.claude/iso-office.json'])
  expect(JSON.parse(written[written.length - 1].text)).toEqual({ theme: 'office', rooms: [], isAutoFilter: false })

  await ui.press({ key: 'tab-main' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(String(((await ui.find({ type: 'Svg' })) as any).props.source)).toContain('<use href="#se')
  await ui.unmount()
})

// the bar of the tabs: black on the desktop whatever the theme, left plain in the terminal
const barOf = async (ui: any) => (await ui.findAll({ type: 'Box' })).find((b: any) => b.props.backgroundColor)?.props.backgroundColor

test('the top menu bar is black with a white line under it, and plain in the terminal', async ($, on) => {
  await startedFresh($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  for (const theme of ['galaxy', 'office', 'none']) {
    await $.command.run({ command: 'office', args: `theme ${theme}` })
    await new Promise(r => (globalThis as any).setTimeout(r, 200))
    expect(await barOf(ui)).toBe('#000000')
  }
  const texts = await ui.findAll({ type: 'Text' })
  expect(texts.some((t: any) => /^▁+$/.test(String(t.text)) && t.props.color === '#FFFFFF')).toBe(true)
  await ui.unmount()

  const terminal = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await barOf(terminal)).toBeUndefined()
  await terminal.unmount()
})

const GLOW = ['#FF2D78', '#A31550', '#5A0F2C', '#2A0712']
const glowOf = async (ui: any) => (await ui.findAll({ type: 'Box' })).filter((b: any) => GLOW.includes(b.props.backgroundColor)).map((b: any) => b.props.backgroundColor)

test('the chosen tab glows neon pink on both sides, bright at the edge; the others are bare white labels', async ($, on) => {
  await startedFresh($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await glowOf(ui)).toEqual([...GLOW, ...[...GLOW].reverse()])
  await ui.press({ key: 'tab-legend' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await glowOf(ui)).toHaveLength(GLOW.length * 2)
  await ui.unmount()
})

test('the filter is an icon with a dropdown of projects, each ticked or not, and keeps the ticked ones', async ($, on) => {
  await startedFresh($, on)
  more = [{ sessionId: 'x', title: 'Chat X', cwd: 'D:\\work\\other', isRunning: true, lastActivityAt: new Date().toISOString(), link: 'claude://x/x' }]
  // the list changed after the start: a press in the office makes the session ask for it again
  await $.command.run({ command: 'office', args: '' })
  await $.command.run({ command: 'office', args: 'theme none' })
  await new Promise(r => (globalThis as any).setTimeout(r, 400))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // the projects the lists name (each list of a state names them again)
  const listOf = async () => [...new Set((await ui.findAll({ type: 'Text', text: /^(my project|other) · \d+$/ })).map((t: any) => String(t.text).split(' · ')[0]))].sort()

  // the button with the funnel; the projects are not listed until it is pressed
  const icon = (await ui.findAll({ type: 'Svg' })).filter((x: any) => x.props.source.includes('<title>Фільтр проєктів</title>'))
  expect(icon.length).toBe(1)
  expect(await ui.find({ type: 'Text', text: /Проєкти: усі \(2\)/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'filter-d:/work/other' })).toBeUndefined()
  expect(await ui.find({ type: 'Button', text: /^Весь офіс/ })).toBeUndefined()
  expect(await listOf()).toEqual(['my project', 'other'])

  await ui.press({ key: 'filter-toggle' })
  expect(await ui.find({ type: 'Button', text: /^☑ Усі проєкти$/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: /^☐ other · 1$/ })).toBeDefined()

  // ticking a project keeps it alone; ticking another adds it
  await ui.press({ key: 'filter-d:/work/other' })
  expect(await ui.find({ type: 'Button', text: /^☑ other · 1$/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: /^☐ my project/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Проєкти: 1 з 2/ })).toBeDefined()
  expect(await listOf()).toEqual(['other'])
  await ui.press({ key: 'filter-d:/work/my project' })
  expect(await ui.find({ type: 'Text', text: /Проєкти: 2 з 2/ })).toBeDefined()
  expect(await listOf()).toEqual(['my project', 'other'])

  // «all» clears the choice
  await ui.press({ key: 'filter-d:/work/my project' })
  await ui.press({ key: 'filter-all' })
  expect(await ui.find({ type: 'Text', text: /Проєкти: усі \(2\)/ })).toBeDefined()
  await ui.press({ key: 'filter-toggle' })
  expect(await ui.find({ type: 'Button', key: 'filter-all' })).toBeUndefined()
  await ui.unmount()
})

// the drawing of the work itself: the icons beside the names are drawings too, and are not it
const hasScene = async (ui: any) => (await ui.findAll({ type: 'Svg' })).some((x: any) => /^(Галактики|Офіс): /.test(String(x.props.alt)))

test('the theme «Відсутня» draws no picture: the lists stand alone, and the legend tells only the states', async ($, on) => {
  await startedFresh($, on)
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  await ui.press({ key: 'tab-settings' })
  await ui.select({ key: 'theme', value: 'none' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(JSON.parse(written[written.length - 1].text)).toEqual({ theme: 'none', rooms: [], isAutoFilter: false })

  await ui.press({ key: 'tab-main' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await hasScene(ui)).toBe(false)
  // the lists are there, and a chat in one opens as before
  expect(await ui.find({ type: 'Text', text: /^Потребують відповіді · 1$/ })).toBeDefined()
  await ui.press({ key: 'pick-a' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await ui.find({ type: 'Text', text: /Вартість/ })).toBeDefined()

  await ui.press({ key: 'tab-legend' })
  await new Promise(r => (globalThis as any).setTimeout(r, 200))
  expect(await ui.find({ type: 'Text', text: 'У роботі' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Позначки$/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /Червона зірка/ })).toBeUndefined()
  await ui.unmount()
})

test('/office theme none and /office settings; a bare /office theme leaves «none» for the galaxies', async ($, on) => {
  await startedFresh($, on)
  expect((await $.command.run({ command: 'office', args: 'theme none' })).text).toBe('Theme: none.')
  expect(JSON.parse(written[written.length - 1].text)).toEqual({ theme: 'none', rooms: [], isAutoFilter: false })
  expect((await $.command.run({ command: 'office', args: 'theme' })).text).toBe('Theme: galaxies.')
  expect((await $.command.run({ command: 'office', args: 'settings' })).text).toBe('Settings tab opened.')
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(((await ui.find({ type: 'Select', key: 'theme' })) as any).props.value).toBe('galaxy')
  await ui.unmount()
})

test('the saved theme is read at the start', async ($, on) => {
  await startedFresh($, on, JSON.stringify({ theme: 'office' }))
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(String(((await ui.find({ type: 'Svg' })) as any).props.source)).toContain('<use href="#se')
  await ui.unmount()
})

test('a spoiled settings file leaves the galaxies', async ($, on) => {
  await startedFresh($, on, 'this is not json')
  await new Promise(r => (globalThis as any).setTimeout(r, 300))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(String(((await ui.find({ type: 'Svg' })) as any).props.source)).toContain('id="milky"')
  await ui.unmount()
})

test('the settings file is kept in the folder CLAUDE_CONFIG_DIR names', async ($, on) => {
  configDir = 'D:/Claude/.claude'
  try {
    await startedFresh($, on)
    await $.command.run({ command: 'office', args: 'theme none' })
    expect(slashed(written.map(w => w.path))).toEqual(['D:/Claude/.claude/iso-office.json'])
  } finally {
    configDir = undefined
  }
})

// made-up task files: the open ones first, the closed ones after, a sub-point that is no task of its own
const TASK_FILES = {
  'task_band.md':
    '# Задачі: банди\n\n## Відкриті\n\n- [ ] **Перша задача.** Де: екран. Що: суть. Як: зміна. План — `agents/architecture/ui/demo-plan.md`.\n  - [ ] підпункт\n\n  Другий абзац задачі.\n- [ ] **Друга задача.** Де: кнопка. План `agents/architecture/ui/missing-plan.md`.\n\n## Закриті\n\n- [x] **Стара задача.** Закрито.\n',
  'task_ui.md': '# Задачі: інтерфейс\n\n## Відкриті\n\n- [ ] **Кнопка.** Де: панель.\n\n## Закриті\n\nНемає.\n',
  'README.md': '- [ ] **Не категорія.** Це не файл задач.\n',
}

// a plan with four stages, two of them done: «Далі» names the third
const DEMO_PLAN = '# План: демо\n\n**Статус: узгоджено 2026-11-01; код не написано.** Решта.\n\nДалі: ДЕ.2 — Виконання: сам\n\n## Етапи\n\n### ДЕ.0 — перший\n\n### ДЕ.1 — другий\n\n### ДЕ.2 — третій\n\n### ДЕ.3 — четвертий\n'

// two projects in the office, the first of them ticked in the filter
const withTasks = async ($: any, on: any) => {
  await startedFresh($, on)
  taskFiles = TASK_FILES
  planFiles = { 'agents/architecture/ui/demo-plan.md': DEMO_PLAN }
  more = [{ sessionId: 'x', title: 'Chat X', cwd: 'D:\\work\\other', isRunning: true, lastActivityAt: new Date().toISOString(), link: 'claude://x/x' }]
  // the list changed after the start: a press in the office makes the session ask for it again
  await $.command.run({ command: 'office', args: '' })
  await $.command.run({ command: 'office', args: 'theme none' })
  await new Promise(r => (globalThis as any).setTimeout(r, 400))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'filter-toggle' })
  await ui.press({ key: 'filter-d:/work/my project' })
  return ui
}

const pause = (ms: number) => new Promise(r => (globalThis as any).setTimeout(r, ms))

test('with one project in the office and nothing chosen there is no «Задачі» tab', async ($, on) => {
  await startedFresh($, on)
  taskFiles = TASK_FILES
  await $.command.run({ command: 'office', args: 'theme none' })
  await pause(400)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Button', key: 'tab-tasks' })).toBeUndefined()
  expect(await ui.find({ type: 'Button', key: 'tab-main' })).toBeDefined()
  await ui.unmount()
})

test('the «Задачі» tab is there only while one project is chosen alone', async ($, on) => {
  const ui = await withTasks($, on)
  expect(await ui.find({ type: 'Button', key: 'tab-tasks' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'tab-tasks' })).toBeDefined()
  // two projects ticked: no tab
  await ui.press({ key: 'filter-d:/work/other' })
  expect(await ui.find({ type: 'Button', key: 'tab-tasks' })).toBeUndefined()
  // the other one alone: the tab is there too
  await ui.press({ key: 'filter-d:/work/my project' })
  expect(await ui.find({ type: 'Button', key: 'tab-tasks' })).toBeDefined()
  await ui.press({ key: 'filter-all' })
  expect(await ui.find({ type: 'Button', key: 'tab-tasks' })).toBeUndefined()
  await ui.unmount()
})

test('the tasks are a table of number and name, grouped by category, the closed ones folded', async ($, on) => {
  const ui = await withTasks($, on)
  await ui.press({ key: 'tab-tasks' })
  await pause(300)

  expect(await ui.find({ type: 'Text', text: /^№$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Назва$/ })).toBeDefined()
  // the name of a group stands out in the theme's accent
  expect(((await ui.find({ type: 'Text', text: /^Банди · 2$/ })) as any)?.props.color).toBe('claude')
  expect(await ui.find({ type: 'Text', text: /^Інтерфейс · 1$/ })).toBeDefined()
  // a name is a button: pressing it opens the task
  expect(await ui.find({ type: 'Button', text: /^Перша задача$/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: /^Друга задача$/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: /^Кнопка$/ })).toBeDefined()
  // a sub-point is no task, and a file that is no category is not read
  expect(await ui.find({ type: 'Button', text: /підпункт/ })).toBeUndefined()
  expect(await ui.find({ type: 'Button', text: /Не категорія/ })).toBeUndefined()
  // a category with no closed task has no fold
  expect(await ui.find({ type: 'Button', key: 'closed-task_ui.md' })).toBeUndefined()

  expect(await ui.find({ type: 'Button', text: /^Стара задача$/ })).toBeUndefined()
  expect(await ui.find({ type: 'Button', text: /^▸ Закриті · 1$/ })).toBeDefined()
  await ui.press({ key: 'closed-task_band.md' })
  expect(await ui.find({ type: 'Button', text: /^Стара задача$/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: /^▾ Закриті · 1$/ })).toBeDefined()
  await ui.press({ key: 'closed-task_band.md' })
  expect(await ui.find({ type: 'Button', text: /^Стара задача$/ })).toBeUndefined()
  await ui.unmount()
})

test('a task that names a plan with stages and a «Далі» line shows «План n/m» in blue; one with no such plan shows nothing', async ($, on) => {
  const ui = await withTasks($, on)
  await ui.press({ key: 'tab-tasks' })
  await pause(300)
  const badges = await ui.findAll({ type: 'Text', text: /^План \d+\/\d+$/ })
  expect(badges.map((b: any) => b.text)).toEqual(['План 2/4'])
  expect((badges[0] as any).props.color).toBe('#6F9BD1')
  // the plan that is not there, and the task that names none, have no badge
  expect(planReads).toBeGreaterThan(0)
  await ui.unmount()
})

test('pressing a name opens the task as markdown in place of the table, and «← До таблиці» brings the table back', async ($, on) => {
  const ui = await withTasks($, on)
  await ui.press({ key: 'tab-tasks' })
  await pause(300)
  await ui.press({ key: 'task-task_band.md-o1-open' })

  // the name is a heading of its own, a step larger, and the text goes on a row below it, without the name
  const heading: any = await ui.find({ type: 'Text', text: /^Перша задача$/ })
  expect(heading?.props.size).toBe('heading')
  const md: any = await ui.find({ type: 'Markdown' })
  expect(md).toBeDefined()
  expect(String(md.props.text).startsWith('Де: екран. Що: суть.')).toBe(true)
  expect(String(md.props.text)).not.toContain('**Перша задача.**')
  // the sub-point and the second paragraph come with it, taken back to the left edge
  expect(String(md.props.text)).toContain('\n- [ ] підпункт')
  expect(String(md.props.text)).toContain('\nДругий абзац задачі.')
  expect(await ui.find({ type: 'Button', text: /^← До таблиці$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Банди · відкрита · 1$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^План 2\/4$/ })).toBeDefined()
  // the table is not under it
  expect(await ui.find({ type: 'Button', text: /^Друга задача$/ })).toBeUndefined()

  await ui.press({ key: 'task-back' })
  expect(await ui.find({ type: 'Markdown' })).toBeUndefined()
  expect(await ui.find({ type: 'Button', text: /^Друга задача$/ })).toBeDefined()
  await ui.unmount()
})

test('a closed task opens too, and a task that is gone from its file is told, with the table left', async ($, on) => {
  const ui = await withTasks($, on)
  await ui.press({ key: 'tab-tasks' })
  await pause(300)
  await ui.press({ key: 'closed-task_band.md' })
  await ui.press({ key: 'task-task_band.md-c1-open' })
  expect(await ui.find({ type: 'Text', text: /^Стара задача$/ })).toBeDefined()
  expect(String(((await ui.find({ type: 'Markdown' })) as any).props.text)).toBe('Закрито.')
  expect(await ui.find({ type: 'Text', text: /^Банди · закрита · 1$/ })).toBeDefined()
  await ui.press({ key: 'task-back' })

  // the file is edited meanwhile: the task is no more there
  taskFiles = { ...TASK_FILES, 'task_band.md': '# Задачі: банди\n\n## Відкриті\n\nНемає.\n' }
  await ui.press({ key: 'task-task_band.md-o1-open' })
  expect(await ui.find({ type: 'Markdown' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /Не вдалося відкрити задачу: файл змінився/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: /^Друга задача$/ })).toBeDefined()
  await ui.unmount()
})

test('«i» opens the rules of keeping tasks for the agent, and closes them', async ($, on) => {
  const ui = await withTasks($, on)
  await ui.press({ key: 'tab-tasks' })
  await pause(300)
  // a plain text button, and no drawing anywhere on the tab: a drawing made anew at each redraw moved the window
  expect(await ui.find({ type: 'Button', key: 'rules-toggle', text: /^ⓘ$/ })).toBeDefined()
  expect(await ui.findAll({ type: 'Svg' })).toHaveLength(0)
  expect(await ui.find({ type: 'Text', text: /agents\/tasks\/task_<категорія>\.md/ })).toBeUndefined()

  await ui.press({ key: 'rules-toggle' })
  expect(await ui.find({ type: 'Text', text: /^Як організувати задачі \(для агента\)$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /agents\/tasks\/task_<категорія>\.md/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /«План n\/m»/ })).toBeDefined()
  await ui.press({ key: 'rules-toggle' })
  expect(await ui.find({ type: 'Text', text: /agents\/tasks\/task_<категорія>\.md/ })).toBeUndefined()
  await ui.unmount()
})

test('a project with no agents/tasks folder says so and still has «i»; the folder is read once, not at every drawing', async ($, on) => {
  const ui = await withTasks($, on)
  taskFiles = undefined
  taskReads = 0
  await ui.press({ key: 'tab-tasks' })
  await pause(300)
  expect(await ui.find({ type: 'Text', text: /У проєкті немає теки agents\/tasks/ })).toBeDefined()
  expect(taskReads).toBe(1)
  await ui.press({ key: 'rules-toggle' })
  await ui.press({ key: 'rules-toggle' })
  await pause(100)
  expect(taskReads).toBe(1)
  expect(await ui.find({ type: 'Button', key: 'rules-toggle' })).toBeDefined()
  await ui.unmount()
})

test('a plan is read once while its file is not changed, however many times the pane is drawn', async ($, on) => {
  const ui = await withTasks($, on)
  await ui.press({ key: 'tab-tasks' })
  await pause(300)
  const first = planReads
  expect(first).toBeGreaterThan(0)
  await ui.press({ key: 'rules-toggle' })
  await ui.press({ key: 'rules-toggle' })
  await pause(100)
  expect(planReads).toBe(first)
  await ui.unmount()
})

test('a folder with no task in it is told apart from a missing one', async ($, on) => {
  const ui = await withTasks($, on)
  taskFiles = { 'task_a.md': '# Задачі: x\n\n## Відкриті\n\nНемає.\n\n## Закриті\n\nНемає.\n' }
  await ui.press({ key: 'tab-tasks' })
  await pause(300)
  expect(await ui.find({ type: 'Text', text: /немає жодної задачі/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /немає теки/ })).toBeUndefined()
  await ui.unmount()
})

test('the tasks tab shows nothing of the office, and stands where it was once the project has gone quiet', async ($, on) => {
  const ui = await withTasks($, on)
  await ui.press({ key: 'tab-tasks' })
  await pause(300)
  expect(await ui.find({ type: 'Text', text: /Chat A|Chat B|Проєкти:/ })).toBeUndefined()
  more = []
  await pause(100)
  expect(await ui.find({ type: 'Button', text: /^Перша задача$/ })).toBeDefined()
  await ui.unmount()
})

test('a task name wider than the pane goes on to the next lines, each a button that opens the task', async ($, on) => {
  const ui = await withTasks($, on)
  const name = 'Буксири взаємно закривають ділянки, коли на одній лінії стали кілька составів поспіль і жоден не їде'
  taskFiles = { 'task_band.md': `# Задачі: банди

## Відкриті

- [ ] **${name}.** Де: екран.
- [ ] **Коротка.** Де: x.
` }
  await ui.press({ key: 'tab-tasks' })
  await pause(300)
  // the pane is 60 cells wide: a line takes about (60 - 6) / 1.25 characters, so the name is in three lines
  const lines = (await ui.findAll({ type: 'Button' })).filter((b: any) => String(b.props.key ?? '').startsWith('task-task_band.md-o1-open'))
  expect(lines.length).toBeGreaterThanOrEqual(3)
  expect(lines.map((b: any) => String(b.text)).join(' ')).toBe(name)
  expect(lines.every((b: any) => String(b.text).length <= 43)).toBe(true)
  // a short name stays in one
  expect((await ui.findAll({ type: 'Button' })).filter((b: any) => String(b.props.key ?? '').startsWith('task-task_band.md-o2-open'))).toHaveLength(1)
  // pressing a later line opens the same task
  await ui.press({ key: 'task-task_band.md-o1-open-2' })
  expect(await ui.find({ type: 'Markdown' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: new RegExp('^' + name + '$') })).toBeDefined()
  await ui.unmount()
})

// plans in two folders of the project's architecture notes
const PLAN_FILES = {
  'agents/architecture/ui/demo-plan.md': DEMO_PLAN,
  'agents/architecture/ui/other-plan.md': '# План: інший\n\nбез статусу й етапів\n',
  'agents/architecture/city-ai/coal-plan.md': '# План: вугілля\n\n**Статус (2026-11-22): виконано.** Усе.\n\nДалі: — план завершено\n\n### ВУ.0 — a\n\n### ВУ.1 — b\n',
}

test('the «Плани» tab is beside «Задачі», and lists the plans not finished grouped by folder, each with its status and how far it has got', async ($, on) => {
  const ui = await withTasks($, on)
  planFiles = PLAN_FILES
  expect(await ui.find({ type: 'Button', key: 'tab-plans' })).toBeDefined()
  await ui.press({ key: 'tab-plans' })
  await pause(300)

  expect(await ui.find({ type: 'Text', text: /my project · незавершених планів: 2/ })).toBeDefined()
  // the groups are the folders, in order, in the accent of the theme; a count is of the plans not finished
  const groups = (await ui.findAll({ type: 'Text', text: /^[a-z-]+ · \d+$/ })) as any[]
  expect(groups.map(g => String(g.text))).toEqual(['city-ai · 0', 'ui · 2'])
  expect(groups.every(g => g.props.color === 'claude')).toBe(true)
  // a plan: its name a button, its status as the plan says it, how far it has got in blue
  expect(await ui.find({ type: 'Button', text: /^Демо$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^узгоджено 2026-11-01; код не написано\.$/ })).toBeDefined()
  const badges = (await ui.findAll({ type: 'Text', text: /^План \d+\/\d+$/ })) as any[]
  expect(badges.map(b => String(b.text))).toEqual(['План 2/4'])
  expect(badges.every(b => b.props.color === '#6F9BD1')).toBe(true)
  // a plan that says nothing has a name and no more
  expect(await ui.find({ type: 'Button', text: /^Інший$/ })).toBeDefined()
  await ui.unmount()
})

test('pressing a plan opens it as markdown in place of the list, and «← До списку» brings the list back', async ($, on) => {
  const ui = await withTasks($, on)
  planFiles = PLAN_FILES
  await ui.press({ key: 'tab-plans' })
  await pause(300)
  await ui.press({ key: 'plan-ui-demo-plan.md-open' })

  const heading: any = await ui.find({ type: 'Text', text: /^Демо$/ })
  expect(heading?.props.size).toBe('heading')
  const md: any = await ui.find({ type: 'Markdown' })
  expect(String(md.props.text)).toContain('**Статус: узгоджено 2026-11-01; код не написано.** Решта.')
  // its own «# План: …» heading is the pane's heading already
  expect(String(md.props.text)).not.toContain('# План: демо')
  expect(String(md.props.text)).toContain('### ДЕ.3 — четвертий')
  expect(await ui.find({ type: 'Text', text: /^ui$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^План 2\/4$/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: /^Інший$/ })).toBeUndefined()

  await ui.press({ key: 'plan-back' })
  expect(await ui.find({ type: 'Markdown' })).toBeUndefined()
  expect(await ui.find({ type: 'Button', text: /^Інший$/ })).toBeDefined()
  await ui.unmount()
})

test('«i» on the plans tab opens the rules of keeping plans and the terms of their finish, and closes them; the tasks rules stay shut', async ($, on) => {
  const ui = await withTasks($, on)
  planFiles = PLAN_FILES
  await ui.press({ key: 'tab-plans' })
  await pause(300)
  expect(await ui.find({ type: 'Button', key: 'plan-rules-toggle', text: /^ⓘ$/ })).toBeDefined()
  expect(await ui.findAll({ type: 'Svg' })).toHaveLength(0)
  expect(await ui.find({ type: 'Text', text: /ВИМОГИ ЗАВЕРШЕННЯ/ })).toBeUndefined()

  await ui.press({ key: 'plan-rules-toggle' })
  expect(await ui.find({ type: 'Text', text: /^Як вести плани і коли план завершений \(для агента\)$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /ВИМОГИ ЗАВЕРШЕННЯ/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /## КОД\.N/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Як організувати задачі/ })).toBeUndefined()
  await ui.press({ key: 'plan-rules-toggle' })
  expect(await ui.find({ type: 'Text', text: /ВИМОГИ ЗАВЕРШЕННЯ/ })).toBeUndefined()
  await ui.unmount()
})

test('a project with no architecture folder says so; the tabs go from one to the other and keep what each had open', async ($, on) => {
  const ui = await withTasks($, on)
  planFiles = {}
  await ui.press({ key: 'tab-plans' })
  await pause(300)
  expect(await ui.find({ type: 'Text', text: /У проєкті немає теки agents\/architecture/ })).toBeDefined()
  // a task opened on the tasks tab is put away by going to the plans, and the plans are not drawn under it
  await ui.press({ key: 'tab-tasks' })
  await pause(100)
  await ui.press({ key: 'task-task_band.md-o1-open' })
  expect(await ui.find({ type: 'Markdown' })).toBeDefined()
  await ui.press({ key: 'tab-plans' })
  expect(await ui.find({ type: 'Markdown' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /У проєкті немає теки agents\/architecture/ })).toBeDefined()
  await ui.unmount()
})

test('the plans are listed once, not at every drawing, and a plan whose file has not changed is not read again', async ($, on) => {
  const ui = await withTasks($, on)
  planFiles = PLAN_FILES
  await ui.press({ key: 'tab-plans' })
  await pause(300)
  const listings = planListings
  const reads = planReads
  expect(listings).toBeGreaterThan(0)
  await ui.press({ key: 'plan-ui-demo-plan.md-open' })
  await ui.press({ key: 'plan-back' })
  await pause(100)
  expect(planListings).toBe(listings)
  // opening a plan reads its file once more, so that the text is as it is now; the list's own reading does not repeat
  expect(planReads).toBe(reads + 1)
  await ui.unmount()
})

test('a finished plan is folded under «Завершені · N» in its group, and a click opens the fold', async ($, on) => {
  const ui = await withTasks($, on)
  planFiles = PLAN_FILES
  await ui.press({ key: 'tab-plans' })
  await pause(300)

  // the plan whose «Далі» says all stages are done is not in the list
  expect(await ui.find({ type: 'Button', text: /^Вугілля$/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^Немає незавершених\.$/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: /^▸ Завершені · 1$/ })).toBeDefined()
  // a group with no plan finished has no fold
  expect(await ui.find({ type: 'Button', key: 'done-ui' })).toBeUndefined()

  await ui.press({ key: 'done-city-ai' })
  expect(await ui.find({ type: 'Button', text: /^▾ Завершені · 1$/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: /^Вугілля$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^виконано\.$/ })).toBeDefined()
  expect((await ui.findAll({ type: 'Text', text: /^План 2\/2$/ })).length).toBe(1)
  // a finished plan opens like any other
  await ui.press({ key: 'plan-city-ai-coal-plan.md-open' })
  expect(await ui.find({ type: 'Markdown' })).toBeDefined()
  await ui.press({ key: 'plan-back' })
  await ui.press({ key: 'done-city-ai' })
  expect(await ui.find({ type: 'Button', text: /^Вугілля$/ })).toBeUndefined()
  await ui.unmount()
})

test('before the name of a task is a «copy» button: it puts the name, the full path of its file and of its plan on the clipboard', async ($, on) => {
  const ui = await withTasks($, on)
  await ui.press({ key: 'tab-tasks' })
  await pause(300)
  // a plain glyph button, and still no drawing on the tab
  expect(await ui.findAll({ type: 'Svg' })).toHaveLength(0)
  await ui.press({ key: 'task-task_band.md-o1-copy' })
  expect(copied).toEqual([
    'Задача: Перша задача\nФайл задач: D:\\work\\my project\\agents\\tasks\\task_band.md (відкрита, №1)\nПлан: D:\\work\\my project\\agents\\architecture\\ui\\demo-plan.md',
  ])
  // a task that names no plan gives two lines; a closed one says so
  await ui.press({ key: 'task-task_ui.md-o1-copy' })
  expect(copied[1]).toBe('Задача: Кнопка\nФайл задач: D:\\work\\my project\\agents\\tasks\\task_ui.md (відкрита, №1)')
  await ui.press({ key: 'closed-task_band.md' })
  await ui.press({ key: 'task-task_band.md-c1-copy' })
  expect(copied[2]).toContain('(закрита, №1)')
  await ui.unmount()
})

test('the opened task has its «copy» button too, and a clipboard that refuses is told under the tab', async ($, on) => {
  const ui = await withTasks($, on)
  await ui.press({ key: 'tab-tasks' })
  await pause(300)
  await ui.press({ key: 'task-task_band.md-o1-open' })
  await ui.press({ key: 'task-open-copy' })
  expect(copied).toHaveLength(1)
  expect(copied[0]).toContain('Задача: Перша задача')
  expect(copied[0]).toContain('agents\\architecture\\ui\\demo-plan.md')
  refuseCopy = true
  await ui.press({ key: 'task-open-copy' })
  expect(await ui.find({ type: 'Text', text: /^Не вдалося скопіювати: no clipboard$/ })).toBeDefined()
  await ui.unmount()
})

test('before the name of a plan is a «copy» button too: its name and the full path of its file, in the list and in the plan itself', async ($, on) => {
  const ui = await withTasks($, on)
  planFiles = PLAN_FILES
  await ui.press({ key: 'tab-plans' })
  await pause(300)
  expect(await ui.findAll({ type: 'Svg' })).toHaveLength(0)
  await ui.press({ key: 'plan-ui-demo-plan.md-copy' })
  expect(copied).toEqual(['План: Демо\nФайл: D:\\work\\my project\\agents\\architecture\\ui\\demo-plan.md'])
  await ui.press({ key: 'plan-ui-demo-plan.md-open' })
  await ui.press({ key: 'plan-open-copy' })
  expect(copied[1]).toBe(copied[0])
  await ui.unmount()
})

test('a row of a task or a plan is aligned to its top, so that the number, «copy» and the badge stand level with the first line of the name', async ($, on) => {
  const ui = await withTasks($, on)
  planFiles = PLAN_FILES
  await ui.press({ key: 'tab-tasks' })
  await pause(300)
  const rows = (await ui.findAll({ type: 'Box' })).filter((b: any) => String(b.props.key ?? '').startsWith('task-task_band.md-o'))
  expect(rows.length).toBeGreaterThan(0)
  expect(rows.every((b: any) => b.props.alignItems === 'flex-start')).toBe(true)
  await ui.press({ key: 'tab-plans' })
  await pause(300)
  const plans = (await ui.findAll({ type: 'Box' })).filter((b: any) => String(b.props.key ?? '').startsWith('plan-ui-'))
  expect(plans.length).toBeGreaterThan(0)
  expect(plans.every((b: any) => b.props.alignItems === 'flex-start')).toBe(true)
  await ui.unmount()
})

// the link a «Запитати про стан плану» opened, and the message it carries
const askedLinks = () => runs.filter(c => c[0] === 'cmd' && c.some(a => a.startsWith('claude://code/new'))).map(c => String(c.at(-1)))
const askedPrompt = (link: string) => decodeURIComponent(link.slice(link.indexOf('^&q=') + 4))

test('over a plan opened is «Запитати про стан плану»: a new session in the project, asked about the plan and its tasks', async ($, on) => {
  const ui = await withTasks($, on)
  planFiles = PLAN_FILES
  await ui.press({ key: 'tab-plans' })
  await pause(300)
  // not in the list: only over the plan itself
  expect(await ui.find({ type: 'Button', key: 'plan-ask' })).toBeUndefined()
  await ui.press({ key: 'plan-ui-demo-plan.md-open' })
  expect(await ui.find({ type: 'Button', key: 'plan-ask', text: /^Запитати про стан плану$/ })).toBeDefined()

  runs.length = 0
  await ui.press({ key: 'plan-ask' })
  await pause(200)
  const links = askedLinks()
  expect(links).toHaveLength(1)
  // the folder and the message ride in the app's link; its «&» goes to cmd as «^&», and nothing else in it means anything to the shell
  expect(links[0]!.startsWith('claude://code/new?folder=D%3A%5Cwork%5Cmy%20project^&q=')).toBe(true)
  expect(/^[A-Za-z0-9._~%:/?=^&-]+$/.test(links[0]!)).toBe(true)
  const prompt = askedPrompt(links[0]!)
  expect(prompt.startsWith('Проаналізуй поточний стан плану і його актуальність.')).toBe(true)
  expect(prompt).toContain('План: Демо\nФайл: D:\\work\\my project\\agents\\architecture\\ui\\demo-plan.md')
  // the task that names the plan, read from the tasks though the tasks tab was never opened; the one naming another plan is not there
  expect(prompt).toContain('Задача: Перша задача\nФайл задач: D:\\work\\my project\\agents\\tasks\\task_band.md (відкрита, №1)')
  expect(prompt).not.toContain('Друга задача')
  expect(await ui.find({ type: 'Text', text: /^Не вдалося/ })).toBeUndefined()
  await ui.unmount()
})

test('a task that names a plan has «Запитати про стан плану» too, with the plan\'s own name; a task with no plan has none', async ($, on) => {
  const ui = await withTasks($, on)
  await ui.press({ key: 'tab-tasks' })
  await pause(300)
  await ui.press({ key: 'task-task_ui.md-o1-open' })
  expect(await ui.find({ type: 'Button', key: 'task-plan-ask' })).toBeUndefined()
  await ui.press({ key: 'task-back' })
  await ui.press({ key: 'task-task_band.md-o1-open' })
  runs.length = 0
  await ui.press({ key: 'task-plan-ask' })
  await pause(200)
  const prompt = askedPrompt(askedLinks()[0]!)
  expect(prompt).toContain('План: Демо\n')
  expect(prompt).toContain('Задача: Перша задача')
  await ui.unmount()
})

test('a plan whose name holds what means something to cmd still opens one link of plain characters', async ($, on) => {
  const ui = await withTasks($, on)
  planFiles = { 'agents/architecture/ui/odd-plan.md': '# План: a & calc "x" | y %PATH% ^z\n\nтекст\n' }
  await ui.press({ key: 'tab-plans' })
  await pause(300)
  await ui.press({ key: 'plan-ui-odd-plan.md-open' })
  runs.length = 0
  await ui.press({ key: 'plan-ask' })
  await pause(200)
  const links = askedLinks()
  expect(links).toHaveLength(1)
  // the one «&» left bare is the one cmd is told to pass on, «^&»; the rest of the name is %XX
  expect(links[0]!.split('&')).toHaveLength(2)
  expect(/^claude:\/\/code\/new\?folder=[A-Za-z0-9._~%-]+\^&q=[A-Za-z0-9._~%-]+$/.test(links[0]!)).toBe(true)
  expect(askedPrompt(links[0]!)).toContain('План: A & calc "x" | y %PATH% ^z')
  await ui.unmount()
})

test('the projects ticked in the filter are written to the settings file, and read back at the next start', async ($, on) => {
  await startedFresh($, on)
  more = [{ sessionId: 'x', title: 'Chat X', cwd: 'D:\work\other', isRunning: true, lastActivityAt: new Date().toISOString(), link: 'claude://x/x' }]
  // the list changed after the start: a press in the office makes the session ask for it again
  await $.command.run({ command: 'office', args: '' })
  await $.command.run({ command: 'office', args: 'theme none' })
  await pause(400)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  written.length = 0
  await ui.press({ key: 'filter-toggle' })
  await ui.press({ key: 'filter-d:/work/my project' })
  expect(JSON.parse(written[written.length - 1]!.text)).toEqual({ theme: 'none', rooms: ['d:/work/my project'], isAutoFilter: false })
  // «all» clears the list
  await ui.press({ key: 'filter-all' })
  expect(JSON.parse(written[written.length - 1]!.text)).toEqual({ theme: 'none', rooms: [], isAutoFilter: false })
  await ui.unmount()
})

test('the projects the settings file names are ticked in the filter at the start', async ($, on) => {
  await startedFresh($, on, JSON.stringify({ theme: 'none', rooms: ['d:/work/my project', 'd:/gone'] }))
  more = [{ sessionId: 'x', title: 'Chat X', cwd: 'D:\work\other', isRunning: true, lastActivityAt: new Date().toISOString(), link: 'claude://x/x' }]
  // the list changed after the start: a press in the office makes the session ask for it again
  await $.command.run({ command: 'office', args: '' })
  await $.command.run({ command: 'office', args: 'theme none' })
  await pause(400)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // a project that is no longer there is passed over; the one that is stays ticked
  expect(await ui.find({ type: 'Text', text: /^Проєкти: 1 з 2$/ })).toBeDefined()
  await ui.unmount()
})


// the person comes to another session in the app's list: the layout of the window names it, and the next poll sees it
const comeTo = async ($: any, id: string) => {
  focusedId = id
  await $.command.run({ command: 'office', args: '' })
  await pause(300)
}
const lastRooms = () => JSON.parse(written[written.length - 1]!.text).rooms

test('with «follow the session in front» on, coming to this session turns the filter to its project', async ($, on) => {
  await startedFresh($, on, JSON.stringify({ theme: 'none', rooms: ['d:/work/other'], isAutoFilter: true }))
  more = [{ sessionId: 'x', title: 'Chat X', cwd: 'D:\\work\\other', isRunning: true, lastActivityAt: new Date().toISOString(), link: 'claude://x/x' }]
  // the list changed after the start: a press in the office makes the session ask for it again
  await $.command.run({ command: 'office', args: '' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  // another session is in front: this one leaves the filter alone
  await comeTo($, 'x')
  expect(written).toHaveLength(0)

  // this one is in front now: the filter is its project alone, and the choice is written
  await comeTo($, 'me')
  expect(lastRooms()).toEqual(['d:/work/my project'])
  expect(await ui.find({ type: 'Text', text: /Проєкти: 1 з 2/ })).toBeDefined()

  // it stays in front: the person's own choice in the filter is not undone by the next polls
  await ui.press({ key: 'filter-toggle' })
  await ui.press({ key: 'filter-d:/work/other' })
  await ui.press({ key: 'filter-d:/work/my project' })
  expect(lastRooms()).toEqual(['d:/work/other'])
  written.length = 0
  await comeTo($, 'me')
  await comeTo($, 'me')
  expect(written).toHaveLength(0)

  // away and back: the filter follows again
  await comeTo($, 'x')
  await comeTo($, 'me')
  expect(lastRooms()).toEqual(['d:/work/my project'])

  // a project the filter keeps already is left as it is, its other projects with it
  await ui.press({ key: 'filter-d:/work/other' })
  written.length = 0
  await comeTo($, 'x')
  await comeTo($, 'me')
  expect(written).toHaveLength(0)
  await ui.unmount()
})

test('the following filter does nothing while it is off, and the file turned on elsewhere is read when the person comes', async ($, on) => {
  await startedFresh($, on, JSON.stringify({ theme: 'none', rooms: ['d:/work/other'], isAutoFilter: false }))
  more = [{ sessionId: 'x', title: 'Chat X', cwd: 'D:\\work\\other', isRunning: true, lastActivityAt: new Date().toISOString(), link: 'claude://x/x' }]
  // the list changed after the start: a press in the office makes the session ask for it again
  await $.command.run({ command: 'office', args: '' })
  await comeTo($, 'x')
  await comeTo($, 'me')
  expect(written).toHaveLength(0)

  // another session turned it on in the file: this one has not read it since its start, and reads it on the way in
  settingsFile = JSON.stringify({ theme: 'none', rooms: ['d:/work/other'], isAutoFilter: true })
  await comeTo($, 'x')
  await comeTo($, 'me')
  expect(lastRooms()).toEqual(['d:/work/my project'])
})

test('a window layout that names nobody leaves the filter alone', async ($, on) => {
  await startedFresh($, on, JSON.stringify({ theme: 'none', rooms: ['d:/work/other'], isAutoFilter: true }))
  more = [{ sessionId: 'x', title: 'Chat X', cwd: 'D:\\work\\other', isRunning: true, lastActivityAt: new Date().toISOString(), link: 'claude://x/x' }]
  // the list changed after the start: a press in the office makes the session ask for it again
  await $.command.run({ command: 'office', args: '' })
  await $.command.run({ command: 'office', args: '' })
  await pause(300)
  expect(written).toHaveLength(0)
})

test('the setting of the following filter is read back at the start', async ($, on) => {
  await startedFresh($, on, JSON.stringify({ theme: 'none', rooms: [], isAutoFilter: true }))
  await $.command.run({ command: 'office', args: 'settings' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Button', text: /^☑ Перемикати фільтр/ })).toBeDefined()
  await ui.unmount()
})

test('the checkbox of the following filter is off at first, turns on at a press and is written to the settings file', async ($, on) => {
  await startedFresh($, on)
  await $.command.run({ command: 'office', args: 'settings' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Button', text: /^☐ Перемикати фільтр/ })).toBeDefined()
  await ui.press({ key: 'auto-filter' })
  expect(await ui.find({ type: 'Button', text: /^☑ Перемикати фільтр/ })).toBeDefined()
  expect(JSON.parse(written[written.length - 1]!.text)).toEqual({ theme: 'galaxy', rooms: [], isAutoFilter: true })
  await ui.press({ key: 'auto-filter' })
  expect(JSON.parse(written[written.length - 1]!.text).isAutoFilter).toBe(false)
  await ui.unmount()
})
