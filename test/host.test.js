import test from 'node:test'
import assert from 'node:assert/strict'
import * as plugin from '../lib/index.js'
import { applyEvent, initialState } from '../lib/core.js'

test('host Config defaults to 10/3/3 and accepts arbitrary non-negative integers', () => {
  assert.equal(plugin.name, 'return-brief')
  assert.deepEqual(plugin.inject, ['sessionProjections'])
  const defaults = plugin.Config({})
  assert.equal(defaults.awayMinutes.get(), 10)
  assert.equal(defaults.pendingLimit.get(), 3)
  assert.equal(defaults.progressLimit.get(), 3)
  const custom = plugin.Config({ awayMinutes: 0, pendingLimit: 999, progressLimit: 7 })
  assert.equal(custom.awayMinutes.get(), 0)
  assert.equal(custom.pendingLimit.get(), 999)
  assert.equal(custom.progressLimit.get(), 7)
  assert.throws(() => plugin.Config({ pendingLimit: -1 }))
  assert.throws(() => plugin.Config({ pendingLimit: 1.5 }))
})

test('host apply registers the projection and /brief command; the handler renders facts', async () => {
  let definition
  let command
  const session = { state: initialState() }
  const handle = { stateOf: () => session.state }
  const commands = {
    register(entry) {
      command = entry
      return () => {}
    },
  }
  const ctx = {
    sessionProjections: {
      async register(value) {
        definition = value
        return handle
      },
      snapshot(target, keys) {
        assert.equal(target, session)
        assert.equal(keys.length, 1)
        return { values: { [keys[0]]: keys[0] === 'userQuestions' ? { active: [] } : null } }
      },
    },
    inject(services, callback) {
      assert.deepEqual(services, ['commands'])
      callback({
        effect(fn) { return fn() },
        commands,
      })
    },
    logger: { warn() {} },
  }

  await plugin.apply(ctx, plugin.Config({}))
  assert.equal(definition.key, 'returnBrief')
  assert.equal(definition.stateVersion, 2)
  assert.equal(definition.wire.summary, false)
  assert.equal(typeof definition.wire.view, 'function')
  assert.equal(command.name, 'brief')
  assert.equal(command.recordInput, false)

  const events = [
    { type: 'turn/start', data: {}, seq: 1, time: 1000 },
    { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Refactor the order refund flow' }] }, seq: 2, time: 2000 },
    { type: 'approval/asked', data: { id: 'a1', toolName: 'bash', callId: 'c1', reason: 'push the branch' }, seq: 3, time: 3000 },
    { type: 'tool/call', data: { callId: 'c1', name: 'pwsh', arguments: JSON.stringify({ command: 'git push origin feature/order-refund', description: 'Push the branch' }) }, seq: 4, time: 2500 },
  ]
  for (const event of events) session.state = applyEvent(session.state, event)

  const result = command.handler({ agent: { session } })
  assert.equal(result.kind, 'success')
  assert.match(result.text, /回来简报 · 待决 1 项/)
  assert.match(result.text, /\[审批\] bash — Push the branch/)
  assert.match(result.text, /你上次说：Refactor the order refund flow/)
  assert.match(result.text, /seq 3/)

  const empty = command.handler({})
  assert.equal(empty.kind, 'error')
})

test('host projection state validator rejects corrupt checkpoints', () => {
  let definition
  const ctx = {
    sessionProjections: {
      async register(value) {
        definition = value
        return { stateOf: () => initialState() }
      },
    },
    inject() {},
    logger: { warn() {} },
  }
  return plugin.apply(ctx, plugin.Config({})).then(() => {
    assert.doesNotThrow(() => definition.stateSchema.parse(initialState()))
    assert.throws(() => definition.stateSchema.parse({}))
    assert.throws(() => definition.stateSchema.parse({ ...initialState(), headSeq: -1 }))
    const view = definition.wire.view(initialState())
    assert.equal(view.headSeq, 0)
    assert.deepEqual(view.approvals, [])
  })
})
