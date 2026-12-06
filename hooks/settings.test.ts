import { expect, test } from 'claude-code/testing'

import { DEFAULT_SETTINGS, parseSettings, serializeSettings, settingsPath, THEMES } from './settings'

test('a saved theme is read back, in the three the pane offers', () => {
  expect(THEMES.map(t => t.key)).toEqual(['none', 'office', 'galaxy'])
  for (const theme of ['none', 'office', 'galaxy'] as const) {
    expect(parseSettings(serializeSettings({ theme, rooms: [], isAutoFilter: false }))).toEqual({ theme, rooms: [], isAutoFilter: false })
  }
})

test('what is missing, wrong or not JSON is the default, and other keys do no harm', () => {
  expect(DEFAULT_SETTINGS.theme).toBe('galaxy')
  expect(parseSettings('')).toEqual(DEFAULT_SETTINGS)
  expect(parseSettings('not json')).toEqual(DEFAULT_SETTINGS)
  expect(parseSettings('null')).toEqual(DEFAULT_SETTINGS)
  expect(parseSettings('[]')).toEqual(DEFAULT_SETTINGS)
  expect(parseSettings('{}')).toEqual(DEFAULT_SETTINGS)
  expect(parseSettings('{"theme":"sky"}')).toEqual(DEFAULT_SETTINGS)
  expect(parseSettings('{"theme":3}')).toEqual(DEFAULT_SETTINGS)
  expect(parseSettings('{"theme":"office","other":1}')).toEqual({ theme: 'office', rooms: [], isAutoFilter: false })
})

test('the projects the filter keeps are read back; what is not a list of plain keys is none', () => {
  const rooms = ['d:/work/my project', 'd:/work/other']
  expect(parseSettings(serializeSettings({ theme: 'office', rooms, isAutoFilter: false }))).toEqual({ theme: 'office', rooms, isAutoFilter: false })
  // a file of an older version has no list: the whole office
  expect(parseSettings('{"theme":"none"}').rooms).toEqual([])
  expect(parseSettings('{"rooms":"d:/x"}').rooms).toEqual([])
  expect(parseSettings('{"rooms":{"a":1}}').rooms).toEqual([])
  // a key that is no text, is empty or is absurdly long is dropped, the rest stand
  expect(parseSettings(JSON.stringify({ rooms: ['a', 3, null, '', 'x'.repeat(501), 'b'] })).rooms).toEqual(['a', 'b'])
  expect(parseSettings(JSON.stringify({ rooms: Array.from({ length: 300 }, (_, i) => `k${i}`) })).rooms).toHaveLength(200)
})

test('the file is indented and ends with a newline, so that it is easy to edit by hand', () => {
  expect(serializeSettings({ theme: 'office' })).toBe('{\n  "theme": "office"\n}\n')
})

test('the file lies in the folder of Claude', () => {
  expect(settingsPath('D:/Claude/.claude')).toBe('D:/Claude/.claude/iso-office.json')
})
