import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyEvent,
  buildPending,
  collectProgress,
  commandInfo,
  DEFAULT_SETTINGS,
  formatBriefText,
  formatDuration,
  initialState,
  normalizeSettings,
  redact,
  viewOf,
} from '../lib/core.js'

function eventFactory(start = 0) {
  let seq = start
  return (type, data = {}, options = {}) => {
    seq += 1
    return {
      type,
      data,
      seq: options.seq ?? seq,
      time: options.time ?? seq * 1000,
    }
  }
}

function fold(events) {
  let state = initialState()
  for (const event of events) state = applyEvent(state, event)
  return state
}

function shellCall(e, callId, command, description, time) {
  return e('tool/call', {
    turn: 1,
    step: 1,
    callId,
    name: 'pwsh',
    arguments: JSON.stringify({ command, ...(description ? { description } : {}) }),
  }, { time })
}

function shellResult(e, callId, isError, text, time) {
  return e('tool/result', {
    turn: 1,
    step: 1,
    message: {
      source: { kind: 'tool', callId },
      isError,
      content: [{ type: 'text', text }],
    },
  }, { time })
}

function editCall(e, callId, path, time) {
  return e('tool/call', {
    turn: 1,
    step: 1,
    callId,
    name: 'edit',
    arguments: JSON.stringify({ file_path: path, old_string: 'a', new_string: 'b' }),
  }, { time })
}

function editResult(e, callId, isError, time) {
  return e('tool/result', {
    turn: 1,
    step: 1,
    message: {
      source: { kind: 'tool', callId },
      isError,
      content: [{ type: 'text', text: isError ? 'failed' : 'ok' }],
    },
  }, { time })
}

test('approval lifecycle: pending, decision outcome, open-turn cleanup after a crash', () => {
  const e = eventFactory()
  let state = fold([
    e('turn/start', {}, { time: 1000 }),
    e('approval/asked', { id: 'a1', toolName: 'bash', callId: 'c1', reason: 'push main' }, { time: 2000 }),
  ])
  assert.equal(viewOf(state).approvals.length, 1)
  assert.equal(viewOf(state).approvals[0].toolName, 'bash')

  state = applyEvent(state, e('approval/decided', { id: 'a1', outcome: 'allowed-once' }, { time: 3000 }))
  assert.equal(viewOf(state).approvals.length, 0)
  assert.deepEqual(viewOf(state).approvalOutcomes, [
    { outcome: 'allowed-once', toolName: 'bash', at: 3000, seq: 3 },
  ])

  let crashed = fold([
    e('turn/start', {}, { time: 1000 }),
    e('approval/asked', { id: 'a2', toolName: 'bash' }, { time: 2000 }),
    e('turn/end', { turn: 1, reason: { kind: 'interrupted' } }, { time: 4000 }),
  ])
  assert.equal(viewOf(crashed).approvals.length, 0)
  assert.equal(viewOf(crashed).lastTurnEnd.kind, 'interrupted')
  assert.equal(buildPending(viewOf(crashed), undefined).length, 0)
})

test('commands: fail streak resets on success or an intervening edit; preview keeps the last lines', () => {
  const e = eventFactory()
  let state = fold([
    e('turn/start', {}, { time: 1000 }),
    shellCall(e, 'c1', 'mvn test', 'Run tests', 1000),
    shellResult(e, 'c1', true, 'line one\nBUILD FAILURE\nMock missing', 2000),
    shellCall(e, 'c2', 'mvn test', 'Run tests', 3000),
    shellResult(e, 'c2', true, 'FAIL\nMock missing', 4000),
  ])
  let command = viewOf(state).commands[0]
  assert.equal(command.title, 'Run tests')
  assert.equal(command.total, 2)
  assert.equal(command.failures, 2)
  assert.equal(command.failStreak, 2)
  assert.match(command.preview, /Mock missing/)

  state = applyEvent(state, editCall(e, 'c3', 'OrderMapper.xml', 5000))
  state = applyEvent(state, editResult(e, 'c3', false, 6000))
  state = applyEvent(state, shellCall(e, 'c4', 'mvn test', 'Run tests', 7000))
  state = applyEvent(state, shellResult(e, 'c4', true, 'FAIL again', 8000))
  command = viewOf(state).commands[0]
  assert.equal(command.failStreak, 1)
  assert.equal(command.total, 3)

  state = applyEvent(state, shellCall(e, 'c5', 'mvn test', 'Run tests', 9000))
  state = applyEvent(state, shellResult(e, 'c5', false, 'Tests run: 42, Failures: 0', 10000))
  command = viewOf(state).commands[0]
  assert.equal(command.failStreak, 0)
  assert.equal(command.total, 4)
  assert.equal(command.failures, 3)
  assert.equal(viewOf(state).files.length, 1)
  assert.equal(viewOf(state).files[0].path, 'OrderMapper.xml')
})

test('three consecutive failures without an edit become a stall item', () => {
  const e = eventFactory()
  const events = [e('turn/start')]
  for (let i = 1; i <= 3; i += 1) {
    events.push(shellCall(e, `c${i}`, 'mvn test', 'Run tests', i * 1000))
    events.push(shellResult(e, `c${i}`, true, 'FAIL', i * 1000 + 500))
  }
  const view = viewOf(fold(events))
  const progress = collectProgress(view)
  const stall = progress.find(item => item.kind === 'stall')
  assert.ok(stall)
  assert.equal(stall.failStreak, 3)
  assert.equal(progress.filter(item => item.kind === 'command').length, 0)
})

test('files count only successful edit adapters and aggregate by path', () => {
  const e = eventFactory()
  const state = fold([
    e('turn/start'),
    e('tool/call', { callId: 'w1', name: 'write', arguments: JSON.stringify({ file_path: 'a.txt', content: 'x' }) }),
    e('tool/result', { message: { source: { kind: 'tool', callId: 'w1' }, isError: false, content: [] } }),
    e('tool/call', { callId: 'e1', name: 'edit', arguments: JSON.stringify({ file_path: 'a.txt' }) }),
    e('tool/result', { message: { source: { kind: 'tool', callId: 'e1' }, isError: false, content: [] } }),
    e('tool/call', { callId: 'e2', name: 'edit', arguments: JSON.stringify({ file_path: 'b.txt' }) }),
    e('tool/result', { message: { source: { kind: 'tool', callId: 'e2' }, isError: true, content: [] } }),
    e('tool/call', { callId: 'x1', name: 'something_else', arguments: JSON.stringify({ file_path: 'c.txt' }) }),
    e('tool/result', { message: { source: { kind: 'tool', callId: 'x1' }, isError: false, content: [] } }),
  ])
  const view = viewOf(state)
  assert.deepEqual(view.files.map(file => [file.path, file.count]), [['a.txt', 2]])
})

test('open calls: running command is shown and its older completed group is suppressed', () => {
  const e = eventFactory()
  const state = fold([
    e('turn/start'),
    shellCall(e, 'c1', 'mvn test', 'Run tests', 1000),
    shellResult(e, 'c1', false, 'ok', 2000),
    shellCall(e, 'c2', 'mvn test', 'Run tests', 3000),
  ])
  const progress = collectProgress(viewOf(state))
  assert.equal(progress.filter(item => item.kind === 'running').length, 1)
  assert.equal(progress.filter(item => item.kind === 'command').length, 0)
})

test('ask_user_question: blocking call, active projection, continued state, options and intent', () => {
  const e = eventFactory()
  let state = fold([
    e('turn/start'),
    e('tool/call', {
      callId: 'q1',
      name: 'ask_user_question',
      arguments: JSON.stringify({
        questions: [{
          id: 'q',
          question: 'Push the branch?',
          intent: 'plan-review',
          options: [{ label: 'Yes' }, { label: 'No' }, { label: 'Later' }, { label: 'Never' }],
        }],
      }),
    }, { time: 1500 }),
  ])
  let view = viewOf(state)
  assert.equal(view.openCalls[0].kind, 'ask')
  assert.deepEqual(view.askCalls[0].options, ['Yes', 'No', 'Later'])
  assert.equal(view.askCalls[0].intent, 'plan-review')

  let pending = buildPending(view, undefined)
  assert.equal(pending.length, 1)
  assert.equal(pending[0].kind, 'question')
  assert.equal(pending[0].state, 'open')
  assert.deepEqual(pending[0].options, ['Yes', 'No', 'Later'])
  assert.equal(pending[0].intent, 'plan-review')

  state = applyEvent(state, e('tool/result', {
    message: { source: { kind: 'tool', callId: 'q1' }, isError: false, content: [] },
  }, { time: 5000 }))
  view = viewOf(state)
  pending = buildPending(view, {
    active: [{ callId: 'q1', state: 'continued', questions: [{ question: 'Push the branch?', options: [{ label: 'Yes' }, { label: 'No' }] }] }],
  })
  assert.equal(pending.length, 1)
  assert.equal(pending[0].state, 'continued')
  assert.equal(pending[0].since, 1500)
  assert.deepEqual(pending[0].options, ['Yes', 'No'])
})

test('pending sort: open decisions by wait time, continued after open', () => {
  const e = eventFactory()
  const view = {
    approvals: [
      { id: 'a', toolName: 'bash', at: 2000, seq: 2 },
      { id: 'b', toolName: 'edit', at: 1000, seq: 1 },
    ],
    openCalls: [],
    askCalls: [],
    approvalOutcomes: [],
    files: [],
    commands: [],
    lastTurnEnd: null,
    turnOpen: true,
  }
  const pending = buildPending(view, {
    active: [
      { callId: 'q2', state: 'continued', questions: [{ question: 'Old question' }] },
      { callId: 'q1', state: 'open', questions: [{ question: 'New question' }] },
    ],
  })
  // The question has no recorded start time (no askCalls entry), so it sorts after
  // the timed decisions; the continued question sorts after every open item.
  assert.deepEqual(pending.map(item => item.title), ['edit', 'bash', 'New question', 'Old question'])
})

test('task anchor: only human user messages update lastHuman', () => {
  const e = eventFactory()
  const state = fold([
    e('user/message', { source: { kind: 'user' }, content: [{ type: 'text', text: '  Refactor   the order refund flow  ' }] }, { time: 1000 }),
    e('user/message', { source: { kind: 'system' }, content: [{ type: 'text', text: 'injected' }] }, { time: 2000 }),
    e('user/message', { source: { kind: 'user' }, content: [{ type: 'text', text: 'second prompt' }] }, { time: 3000 }),
  ])
  assert.equal(viewOf(state).lastHuman.preview, 'second prompt')
  assert.equal(viewOf(state).lastHuman.seq, 3)
})

test('turn-end reasons and progress filtering', () => {
  const e = eventFactory()
  const interrupted = fold([
    e('turn/start', {}, { time: 1000 }),
    e('turn/end', { turn: 1, reason: { kind: 'error', error: { code: 'E_TOOL', message: 'boom' } } }, { time: 2000 }),
  ])
  assert.deepEqual(viewOf(interrupted).lastTurnEnd, { kind: 'error', code: 'E_TOOL', at: 2000, seq: 2 })
  let progress = collectProgress(viewOf(interrupted))
  assert.equal(progress[0].kind, 'turn-end')
  assert.equal(progress[0].reasonKind, 'error')

  const completed = fold([
    e('turn/start'),
    e('turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ])
  assert.equal(collectProgress(viewOf(completed)).filter(item => item.kind === 'turn-end').length, 0)

  const fork = fold([
    e('turn/start'),
    e('turn/end', { turn: 1, reason: { kind: 'forked' } }),
  ])
  assert.equal(collectProgress(viewOf(fork)).filter(item => item.kind === 'turn-end').length, 0)

  // An old error is hidden while a new turn is open.
  let open = applyEvent(interrupted, e('turn/start'))
  assert.equal(collectProgress(viewOf(open)).filter(item => item.kind === 'turn-end').length, 0)
  // ...and filtered by the anchor once that error was already seen.
  progress = collectProgress(viewOf(interrupted), { seenSeq: 99 })
  assert.equal(progress.filter(item => item.kind === 'turn-end').length, 0)
  // /brief ignores the turn-end anchor.
  progress = collectProgress(viewOf(interrupted), { seenSeq: 99, ignoreTurnEndAnchor: true })
  assert.equal(progress.filter(item => item.kind === 'turn-end').length, 1)
})

test('approval outcomes aggregate by category and respect the anchor', () => {
  const e = eventFactory()
  let state = initialState()
  for (const [index, outcome] of ['allowed-once', 'allowed-once', 'rejected', 'cancelled', 'unavailable'].entries()) {
    state = applyEvent(state, e('approval/asked', { id: `a${index}`, toolName: 'bash' }, { time: index * 1000 }))
    state = applyEvent(state, e('approval/decided', { id: `a${index}`, outcome }, { time: index * 1000 + 100 }))
  }
  const items = collectProgress(viewOf(state))
  const summary = items.find(item => item.kind === 'approval-summary')
  assert.deepEqual(summary.counts, { approved: 2, rejected: 1, cancelled: 1, unavailable: 1 })
  assert.equal(collectProgress(viewOf(state), { seenSeq: summary.seq }).filter(item => item.kind === 'approval-summary').length, 0)
})

test('progress ordering: turn-end, stall, running, approval summary, files, commands', () => {
  const e = eventFactory()
  const state = fold([
    e('turn/start'),
    e('turn/end', { turn: 1, reason: { kind: 'interrupted' } }),
    shellCall(e, 'c1', 'mvn test', 'Run tests', 1000),
    shellResult(e, 'c1', true, 'fail', 2000),
    shellCall(e, 'c2', 'mvn test', 'Run tests', 3000),
    shellResult(e, 'c2', true, 'fail', 4000),
    shellCall(e, 'c3', 'mvn test', 'Run tests', 5000),
    shellResult(e, 'c3', true, 'fail', 6000),
    editCall(e, 'e1', 'a.txt', 6200),
    editResult(e, 'e1', false, 6300),
    shellCall(e, 'c4', 'mvn test', 'Run tests', 6400),
    shellResult(e, 'c4', true, 'fail', 6500),
    shellCall(e, 'c5', 'mvn test', 'Run tests', 6600),
    shellResult(e, 'c5', true, 'fail', 6700),
    shellCall(e, 'c6', 'mvn test', 'Run tests', 6800),
    shellResult(e, 'c6', true, 'fail', 6900),
    shellCall(e, 'r1', 'sleep 10', 'Wait', 7000),
  ])
  const kinds = collectProgress(viewOf(state)).map(item => item.kind)
  assert.deepEqual(kinds.slice(0, 2), ['turn-end', 'stall'])
  assert.ok(kinds.includes('running'))
  assert.ok(kinds.includes('files'))
})

test('a successful edit clears an existing stall immediately', () => {
  const e = eventFactory()
  const state = fold([
    e('turn/start'),
    shellCall(e, 'c1', 'mvn test', 'Run tests', 1000),
    shellResult(e, 'c1', true, 'fail', 2000),
    shellCall(e, 'c2', 'mvn test', 'Run tests', 3000),
    shellResult(e, 'c2', true, 'fail', 4000),
    shellCall(e, 'c3', 'mvn test', 'Run tests', 5000),
    shellResult(e, 'c3', true, 'fail', 6000),
  ])
  assert.ok(collectProgress(viewOf(state)).some(item => item.kind === 'stall'))
  let after = applyEvent(state, editCall(e, 'e1', 'a.txt', 7000))
  after = applyEvent(after, editResult(e, 'e1', false, 8000))
  assert.equal(collectProgress(viewOf(after)).some(item => item.kind === 'stall'), false)
  const command = viewOf(after).commands[0]
  assert.equal(command.failStreak, 0)
})

test('settings normalization accepts arbitrary non-negative integers and rejects the rest', () => {
  assert.deepEqual(normalizeSettings({}), DEFAULT_SETTINGS)
  assert.deepEqual(normalizeSettings({ awayMinutes: 0, pendingLimit: 999, progressLimit: 12 }), {
    awayMinutes: 0, pendingLimit: 999, progressLimit: 12,
  })
  assert.deepEqual(normalizeSettings({ awayMinutes: -1, pendingLimit: 1.5, progressLimit: '3' }), DEFAULT_SETTINGS)
})

test('duration formatting keeps minutes/hours readable', () => {
  assert.equal(formatDuration(5000), '5 秒')
  assert.equal(formatDuration(41 * 60000 + 3000), '41 分钟')
  assert.equal(formatDuration(2 * 3600000 + 7 * 60000), '2 小时 7 分')
  assert.equal(formatDuration(3 * 86400000), '3 天')
})

test('redaction masks obvious secrets but leaves ordinary text alone', () => {
  assert.equal(redact('plain text'), 'plain text')
  assert.equal(redact('curl -H "Authorization: Bearer abc.def"').includes('abc.def'), false)
  assert.equal(redact('curl "https://x.test/?token=ghp_123&x=1"').includes('ghp_123'), false)
  assert.equal(redact('password: "hunter2"').includes('hunter2'), false)
  assert.equal(redact('export GITHUB_TOKEN=abc123').includes('abc123'), false)
  assert.equal(redact('https://user:s3cret@example.test/path').includes('s3cret'), false)
})

test('command groups hash their key, keep the title human and redact the title text', () => {
  const withDescription = commandInfo('bash', {
    command: 'curl https://example.test/?token=ghp_secret',
    description: 'Call the API',
  })
  assert.equal(withDescription.title, 'Call the API')
  assert.equal(withDescription.key.includes('ghp_secret'), false)
  assert.equal(withDescription.key.includes('curl'), false)

  const withoutDescription = commandInfo('bash', { command: 'echo --password=hunter2' })
  assert.equal(withoutDescription.title.includes('hunter2'), false)
  assert.match(withoutDescription.title, /…/)

  const same = commandInfo('bash', { command: 'mvn   test' })
  const again = commandInfo('bash', { command: 'mvn test', description: 'Run tests' })
  assert.equal(same.key, again.key)
})

test('folded state stores redacted quoted text and hashed command keys', () => {
  const e = eventFactory()
  const state = fold([
    e('turn/start'),
    e('approval/asked', { id: 'a1', toolName: 'bash', reason: 'push with token=ghp_secret' }, { time: 1000 }),
    e('user/message', { source: { kind: 'user' }, content: [{ type: 'text', text: 'use password=hunter2 please' }] }, { time: 2000 }),
    e('tool/call', { callId: 'c1', name: 'bash', arguments: JSON.stringify({ command: 'curl https://x/?token=ghp_abc' }) }, { time: 3000 }),
    e('tool/result', { message: { source: { kind: 'tool', callId: 'c1' }, isError: false, content: [{ type: 'text', text: 'ok\nAuthorization: Bearer tok123\nGITHUB_TOKEN=abc' }] } }, { time: 4000 }),
  ])
  const view = viewOf(state)
  assert.equal(view.approvals[0].reason.includes('ghp_secret'), false)
  assert.equal(view.lastHuman.preview.includes('hunter2'), false)
  assert.equal(view.commands[0].title.includes('ghp_abc'), false)
  assert.equal(view.commands[0].key.includes('curl'), false)
  assert.equal(view.commands[0].preview.includes('tok123'), false)
  assert.equal(view.commands[0].preview.includes('abc'), false)
})

test('formatBriefText includes the anchor, decisions, options, states, folded counts and evidence', () => {
  const e = eventFactory()
  let state = fold([
    e('turn/start', {}, { time: 1000 }),
    e('user/message', { source: { kind: 'user' }, content: [{ type: 'text', text: 'Refactor the order refund flow' }] }, { time: 2000 }),
    e('approval/asked', { id: 'a1', toolName: 'bash', callId: 'c1', reason: 'push order refund' }, { time: 3000 }),
    shellCall(e, 'c1', 'git push origin feature/order-refund', 'Push the branch', 2500),
    shellCall(e, 'c2', 'mvn test', 'Run tests', 4000),
    shellResult(e, 'c2', false, 'Tests run: 42, Failures: 0', 5000),
  ])
  const view = viewOf(state)
  const now = 41 * 60000 + 5000
  const text = formatBriefText(view, undefined, null, { awayMinutes: 10, pendingLimit: 3, progressLimit: 3 }, now)
  assert.match(text, /回来简报 · 待决 1 项/)
  assert.match(text, /你上次说：Refactor the order refund flow/)
  assert.match(text, /\[审批\] bash — Push the branch/)
  assert.match(text, /已等 41 分钟/)
  assert.match(text, /Run tests：运行 1 次，末次通过/)
  assert.match(text, /seq 6/)

  const goal = { goal: { objective: 'Ship the refund feature', phase: 'active' } }
  assert.match(formatBriefText(view, undefined, goal, { pendingLimit: 1, progressLimit: 0 }, now), /目标：Ship the refund feature/)

  const clipped = formatBriefText(view, undefined, null, { pendingLimit: 0, progressLimit: 0 }, now)
  assert.equal(clipped, '回来简报已关闭：两个显示上限都为 0。')
})

test('formatBriefText folds decisions and progress and handles the empty state', () => {
  const e = eventFactory()
  let state = initialState()
  const view = viewOf(state)
  assert.equal(formatBriefText(view, undefined, null, {}, Date.now()), '没有需要你处理的事。')

  state = fold([
    e('turn/start'),
    e('approval/asked', { id: 'a1', toolName: 'bash' }, { time: 1000 }),
    e('approval/asked', { id: 'a2', toolName: 'edit' }, { time: 2000 }),
    e('user/message', { source: { kind: 'user' }, content: [{ type: 'text', text: 'go' }] }, { time: 500 }),
    shellCall(e, 'c1', 'mvn test', 'Run tests', 3000),
    shellResult(e, 'c1', false, 'ok', 4000),
  ])
  const text = formatBriefText(viewOf(state), undefined, null, { pendingLimit: 1, progressLimit: 1 }, 60000)
  assert.match(text, /另有 1 项待决/)
  assert.match(text, /seq 6/)
})
