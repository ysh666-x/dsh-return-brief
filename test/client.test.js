import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as core from '../lib/core.js'

const clientSource = fs.readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

function loadClient() {
  let entry
  const fakeWindow = {
    __ModuleLoader__: {
      load(definition) {
        entry = definition
      },
    },
  }
  // Execute in this realm so returned objects/arrays share ordinary prototypes.
  new Function('window', clientSource)(fakeWindow)
  assert.ok(entry, 'client module registration was captured')
  const fakeReact = {}
  const exports = entry.factory(name => {
    assert.equal(name, 'react')
    return fakeReact
  })
  return { entry, exports }
}

const { entry, exports: client } = loadClient()
const pure = client.__test

test('client module registers the expected id and exports', () => {
  assert.equal(entry.id, 'dsh-return-brief')
  assert.equal(typeof client.apply, 'function')
  assert.deepEqual(client.inject, ['slots', 'locale'])
  assert.equal(typeof pure.buildPending, 'function')
  assert.equal(typeof pure.collectProgress, 'function')
})

test('client apply registers the input-dock card and the row settings page', () => {
  const registrations = []
  const fakeCtx = {
    locale: {
      register(namespace, dictionaries) {
        assert.equal(namespace, 'returnBrief')
        assert.equal(typeof dictionaries.zh, 'object')
        assert.equal(typeof dictionaries.en, 'object')
        return () => {}
      },
    },
    effect(callback) {
      callback()
    },
    get() {
      return undefined
    },
    slots: {
      inject(name, callback) {
        callback()
      },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
  }
  client.apply(fakeCtx)
  assert.equal(registrations.length, 2)
  assert.equal(registrations[0].options.name, 'conversation.input.dock')
  assert.equal(registrations[0].options.id, 'return-brief')
  assert.equal(registrations[0].options.order, 10)
  assert.equal(registrations[1].options.name, 'plugins.row.config')
  assert.equal(registrations[1].options.key, 'dsh-return-brief#return-brief')
  assert.equal(typeof registrations[0].component, 'function')
  assert.equal(typeof registrations[1].component, 'function')
})

test('locale dictionaries cover every literal and settings key used by the UI', () => {
  const keys = new Set()
  const literalPattern = /\bt\('([^']+)'/g
  let match
  while ((match = literalPattern.exec(clientSource)) !== null) keys.add(match[1])
  for (const field of pure.SETTING_FIELDS) {
    keys.add(field.label)
    keys.add(field.help)
    keys.add(field.unit)
  }
  for (const key of keys) {
    assert.ok(pure.LOCALES.zh[key], `zh dictionary is missing ${key}`)
    assert.ok(pure.LOCALES.en[key], `en dictionary is missing ${key}`)
  }
  assert.ok(keys.size > 40)
})

test('client and host produce the same pending and progress items', () => {
  const view = {
    headSeq: 20,
    turnOpen: false,
    approvals: [
      { id: 'a1', toolName: 'bash', callId: 'c1', reason: 'push the branch', at: 1000, seq: 2 },
    ],
    approvalOutcomes: [
      { outcome: 'allowed-once', toolName: 'bash', at: 500, seq: 1 },
      { outcome: 'rejected', toolName: 'edit', at: 1100, seq: 3 },
    ],
    openCalls: [
      { callId: 'c1', name: 'bash', kind: 'shell', title: 'Push branch', at: 900, seq: 4, key: 'bash\u0000git push' },
      { callId: 'q1', name: 'ask_user_question', kind: 'ask', title: 'Push now?', at: 950, seq: 5 },
    ],
    askCalls: [
      { callId: 'q1', at: 950, seq: 5, preview: 'Push now?', count: 1, options: ['Yes', 'No'], intent: 'plan-review' },
    ],
    lastHuman: { preview: 'Refactor the refund flow', at: 100, seq: 6 },
    lastTurnEnd: { kind: 'interrupted', at: 1200, seq: 7 },
    files: [
      { path: 'src/a.txt', count: 2, lastSeq: 8, at: 1300 },
      { path: 'src/b.txt', count: 1, lastSeq: 9, at: 1400 },
    ],
    commands: [
      {
        key: 'bash\u0000mvn test',
        tool: 'bash',
        title: 'Run tests',
        runs: [
          { seq: 10, at: 1450, ok: false },
          { seq: 11, at: 1460, ok: false },
          { seq: 12, at: 1470, ok: true },
        ],
        total: 3,
        failures: 2,
        failStreak: 0,
        lastFailSeq: 11,
        lastSeq: 12,
        at: 1470,
        preview: 'ok',
      },
      {
        key: 'bash\u0000loop',
        tool: 'bash',
        title: 'Loop',
        runs: [{ seq: 13, at: 1500, ok: false }],
        total: 3,
        failures: 3,
        failStreak: 3,
        lastFailSeq: 13,
        lastSeq: 13,
        at: 1500,
        preview: 'x',
      },
    ],
  }
  const userQuestions = {
    active: [
      { callId: 'q1', state: 'open', questions: [{ question: 'Push now?', options: [{ label: 'Yes' }, { label: 'No' }], intent: 'plan-review' }] },
      { callId: 'q2', state: 'continued', questions: [{ question: 'Old question' }] },
    ],
  }
  assert.deepEqual(pure.buildPending(view, userQuestions), core.buildPending(view, userQuestions))
  for (const anchor of [{ seenSeq: 9 }, { at: 1100 }, { seenSeq: 9, ignoreTurnEndAnchor: true }, {}]) {
    assert.deepEqual(pure.collectProgress(view, anchor), core.collectProgress(view, anchor))
  }
})

test('client redaction matches the host helper and keeps descriptors clean', () => {
  const samples = [
    'plain text',
    'curl -H "Authorization: Bearer abc.def"',
    'curl "https://x.test/?token=ghp_123&x=1"',
    'password: "hunter2"',
    'export GITHUB_TOKEN=abc123',
    'https://user:s3cret@example.test/path',
  ]
  for (const sample of samples) {
    assert.equal(pure.redact(sample), core.redact(sample))
  }
  const descriptor = pure.describePending({
    kind: 'approval',
    id: 'approval:a1',
    title: 'bash',
    context: 'curl --token=ghp_secret',
    detail: 'password: "hunter2"',
    state: 'open',
    since: 1000,
    evidenceSeq: 4,
  }, (key, vars) => pure.interpolate(pure.LOCALES.en[key] ?? core.redact(key), vars), 2000)
  assert.equal(descriptor.title.includes('ghp_secret'), false)
  assert.equal(descriptor.meta.join(' ').includes('hunter2'), false)
  assert.equal(descriptor.preview.includes('hunter2'), false)
})

test('settings draft parsing accepts arbitrary non-negative integers and rejects invalid input', () => {
  assert.deepEqual(pure.draftFrom(undefined), { awayMinutes: '10', pendingLimit: '3', progressLimit: '3' })
  assert.deepEqual(pure.parseDraft({ awayMinutes: '0', pendingLimit: '999', progressLimit: '12' }), {
    values: { awayMinutes: 0, pendingLimit: 999, progressLimit: 12 },
    errors: {},
  })
  for (const draft of [
    { awayMinutes: '-1', pendingLimit: '3', progressLimit: '3' },
    { awayMinutes: '1.5', pendingLimit: '3', progressLimit: '3' },
    { awayMinutes: '', pendingLimit: '3', progressLimit: '3' },
    { awayMinutes: 'abc', pendingLimit: '3', progressLimit: '3' },
  ]) {
    const parsed = pure.parseDraft(draft)
    assert.ok(parsed.errors.awayMinutes, `expected invalid awayMinutes for ${JSON.stringify(draft)}`)
  }
  assert.deepEqual(pure.normalizeSettings({ awayMinutes: 0, pendingLimit: 500, progressLimit: 0 }), {
    awayMinutes: 0, pendingLimit: 500, progressLimit: 0,
  })
})

test('client duration strings use the selected dictionary', () => {
  const t = pure.makeT((key, vars) => pure.interpolate(pure.LOCALES.en[key] ?? key, vars))
  assert.equal(pure.durationText(3000, t), '3s')
  assert.equal(pure.durationText(41 * 60000, t), '41 min')
  assert.equal(pure.durationText(2 * 3600000 + 7 * 60000, t), '2h 7m')
  const tzh = pure.makeT((key, vars) => pure.interpolate(pure.LOCALES.zh[key] ?? key, vars))
  assert.equal(pure.durationText(41 * 60000, tzh), '41 分钟')
})
