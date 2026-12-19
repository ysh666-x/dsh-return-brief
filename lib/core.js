/**
 * dsh-return-brief · pure core.
 *
 * Everything here is deterministic and independent of DSH imports, so the fold
 * and the formatting rules can be tested with `node --test`. The client half
 * mirrors the pending/progress rules; `test/client.test.js` compares both.
 */

export const DEFAULT_SETTINGS = Object.freeze({
  awayMinutes: 10,
  pendingLimit: 3,
  progressLimit: 3,
})

/** Tool names whose `command` argument is recorded as a shell command group. */
export const SHELL_TOOLS = new Set(['bash', 'pwsh', 'exec_command'])
/** Tool names whose `file_path` argument is counted as an edit. */
export const EDIT_TOOLS = new Set(['write', 'edit'])
export const ASK_TOOL = 'ask_user_question'

const MAX_APPROVAL_OUTCOMES = 50
const MAX_ASK_CALLS = 50
const MAX_OPEN_CALLS = 50
const MAX_RUNS = 20

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const seqOf = (event, fallback) => (Number.isInteger(event && event.seq) ? event.seq : fallback)
const timeOf = (event, fallback) => (Number.isFinite(event && event.time) ? event.time : fallback)

/** Collapse whitespace and clip to `limit` characters, with a trailing ellipsis when clipped. */
export function clip(text, limit) {
  const source = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (limit === Infinity) return source
  if (limit <= 0) return ''
  if (source.length <= limit) return source
  if (limit === 1) return '…'
  return `${source.slice(0, limit - 1).trimEnd()}…`
}

/**
 * Best-effort secret redaction for quoted text. The original evidence stays in
 * the session log; only the brief's copies are masked.
 */
export function redact(text) {
  let value = String(text ?? '')
  if (value === '') return value
  value = value.replace(/(["']?authorization["']?\s*[:=]\s*)(["'])([^"']*)\2/gi, '$1$2…$2')
  value = value.replace(/(["']?authorization["']?\s*[:=]\s*)(?:(?:bearer|basic)\s+)?[^\s"',;]+/gi, '$1…')
  value = value.replace(/(\bBearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1…')
  value = value.replace(/(["']?(?:(?:access[_-]?)?token|secret|password|passwd|api[_-]?key|access[_-]?key|private[_-]?key)["']?\s*[:=]\s*)(["'])([^"']*)\2/gi, '$1$2…$2')
  value = value.replace(/(["']?(?:(?:access[_-]?)?token|secret|password|passwd|api[_-]?key|access[_-]?key|private[_-]?key)["']?\s*[:=]\s*)([^\s"'&,;]+)/gi, '$1…')
  value = value.replace(/([A-Za-z0-9_]*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_KEY|APIKEY|ACCESS_KEY|PRIVATE_KEY)[A-Za-z0-9_]*=)([^\s"'&,;]+)/g, '$1…')
  value = value.replace(/(\/\/[^:/@\s]+:)([^@\s]+)(@)/g, '$1…$3')
  return value
}

export function safeArgs(raw) {
  if (isObject(raw)) return raw
  if (typeof raw !== 'string') return {}
  try {
    const parsed = JSON.parse(raw)
    return isObject(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function blocksText(content) {
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (block && block.type === 'text' && typeof block.text === 'string') parts.push(block.text)
  }
  return parts.join('\n')
}

/** Task-anchor style preview: space-joined text blocks, whitespace collapsed, clipped. */
export function textPreview(content, limit = 80) {
  return clip(redact(blocksText(content)), limit)
}

/** Result excerpt: up to three non-empty lines, clipped to 200 characters. */
export function previewFromMessage(message) {
  const text = blocksText(message && message.content)
  if (text === '') return ''
  const lines = text
    .split(/\r?\n/)
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  let tail = redact(lines.slice(-3).join('\n'))
  if (tail.length > 200) tail = `${tail.slice(0, 199).trimEnd()}…`
  return tail
}

/** Stable, non-reversible command-group key: the raw command is not sent to the client. */
function hashCommand(name, command) {
  const input = `${name}\u0000${command}`
  let hash = 2166136261
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return `${name}:${(hash >>> 0).toString(16).padStart(8, '0')}`
}

/** Normalize the shell command and return its key plus a human title. */
export function commandInfo(name, args) {
  if (!SHELL_TOOLS.has(name)) return null
  const rawCommand = typeof args.command === 'string'
    ? args.command
    : (typeof args.cmd === 'string' ? args.cmd : '')
  const command = rawCommand.replace(/\s+/g, ' ').trim()
  if (command === '') return null
  const description = typeof args.description === 'string'
    ? args.description.split(/\r?\n/)[0].replace(/\s+/g, ' ').trim()
    : ''
  const title = description !== '' ? clip(redact(description), 60) : clip(redact(command), 80)
  return { key: hashCommand(name, command), title, command }
}

/** Return the edited file path for an edit adapter, or null. */
export function editInfo(name, args) {
  if (!EDIT_TOOLS.has(name)) return null
  const path = typeof args.file_path === 'string' ? args.file_path : ''
  return path !== '' ? { path } : null
}

function optionLabels(options) {
  if (!Array.isArray(options)) return []
  const labels = []
  for (const option of options) {
    const label = typeof option === 'string'
      ? option
      : (option && typeof option.label === 'string' ? option.label : '')
    if (label !== '') labels.push(clip(redact(label), 40))
    if (labels.length === 3) break
  }
  return labels
}

/** Parse an ask_user_question call into a display preview and read-only options. */
export function askInfo(args) {
  const questions = Array.isArray(args.questions) ? args.questions : []
  const first = questions[0] && typeof questions[0] === 'object' ? questions[0] : {}
  const preview = clip(redact(typeof first.question === 'string' ? first.question : ''), 80)
  const options = optionLabels(first.options)
  const intent = typeof first.intent === 'string' && first.intent !== '' ? clip(redact(first.intent), 40) : undefined
  return { preview, count: questions.length, options, intent }
}

export function initialState() {
  return {
    headSeq: 0,
    turnOpen: false,
    approvals: [],
    approvalOutcomes: [],
    openCalls: [],
    askCalls: [],
    lastHuman: null,
    lastTurnEnd: null,
    files: [],
    commands: [],
    editSeq: 0,
  }
}

function withHead(state, seq) {
  return seq > state.headSeq ? seq : state.headSeq
}

function upsertBy(list, keyOf, record) {
  const index = list.findIndex(item => keyOf(item) === keyOf(record))
  if (index === -1) return [...list, record]
  const next = list.slice()
  next[index] = record
  return next
}

/**
 * Fold one committed session event into the state. Uninteresting events return
 * the same reference so the projection registry's Object.is gates stay quiet.
 */
export function applyEvent(state, event) {
  if (!event || typeof event.type !== 'string') return state
  const seq = seqOf(event, state.headSeq)
  const at = timeOf(event, 0)

  switch (event.type) {
    case 'turn/start':
      return {
        ...state,
        turnOpen: true,
        approvals: [],
        openCalls: [],
        headSeq: withHead(state, seq),
      }

    case 'turn/end': {
      const reason = isObject(event.data && event.data.reason) ? event.data.reason : {}
      const kind = typeof reason.kind === 'string' ? reason.kind : 'unknown'
      let code
      if (kind === 'error' && isObject(reason.error) && typeof reason.error.code === 'string' && reason.error.code !== '') {
        code = reason.error.code
      }
      return {
        ...state,
        turnOpen: false,
        approvals: [],
        openCalls: [],
        lastTurnEnd: { kind, ...(code ? { code } : {}), at, seq },
        headSeq: withHead(state, seq),
      }
    }

    case 'user/message': {
      const data = event.data || {}
      if (!isObject(data.source) || data.source.kind !== 'user') return state
      const preview = textPreview(data.content, 80)
      if (preview === '') return state
      return {
        ...state,
        lastHuman: { preview, at, seq },
        headSeq: withHead(state, seq),
      }
    }

    case 'tool/call': {
      const data = event.data || {}
      const callId = data.callId === undefined || data.callId === null ? '' : String(data.callId)
      const name = typeof data.name === 'string' ? data.name : ''
      const args = safeArgs(data.arguments)
      let kind = 'other'
      let title = name
      let extra = {}
      let askCalls = state.askCalls

      if (SHELL_TOOLS.has(name)) {
        const info = commandInfo(name, args)
        if (info) {
          kind = 'shell'
          title = info.title
          extra = { key: info.key }
        }
      } else if (name === ASK_TOOL) {
        const info = askInfo(args)
        kind = 'ask'
        title = info.preview !== '' ? info.preview : ASK_TOOL
        if (callId !== '') {
          const record = {
            callId,
            at,
            seq,
            preview: info.preview,
            count: info.count,
            ...(info.options.length > 0 ? { options: info.options } : {}),
            ...(info.intent !== undefined ? { intent: info.intent } : {}),
          }
          askCalls = [...state.askCalls.filter(item => item.callId !== callId), record].slice(-MAX_ASK_CALLS)
        }
      } else if (EDIT_TOOLS.has(name)) {
        const info = editInfo(name, args)
        if (info) {
          kind = 'edit'
          title = info.path
          extra = { path: info.path }
        }
      }

      const openCall = { callId, name, kind, title, at, seq, ...extra }
      const openCalls = [...state.openCalls.filter(item => item.callId !== callId), openCall].slice(-MAX_OPEN_CALLS)
      return { ...state, openCalls, askCalls, headSeq: withHead(state, seq) }
    }

    case 'tool/result': {
      const data = event.data || {}
      const message = data.message || {}
      const source = message.source || {}
      const callId = source.callId !== undefined
        ? String(source.callId)
        : (message.toolCallId !== undefined ? String(message.toolCallId) : (data.callId !== undefined ? String(data.callId) : ''))
      const openCall = state.openCalls.find(item => item.callId === callId)
      if (openCall === undefined) return state

      const openCalls = state.openCalls.filter(item => item.callId !== callId)
      const isError = message.isError === true
      let files = state.files
      let commands = state.commands
      let editSeq = state.editSeq

      if (openCall.kind === 'edit' && !isError && typeof openCall.path === 'string' && openCall.path !== '') {
        const existing = files.find(item => item.path === openCall.path)
        const next = existing === undefined
          ? { path: openCall.path, count: 1, lastSeq: seq, at }
          : { ...existing, count: existing.count + 1, lastSeq: seq, at }
        files = [...files.filter(item => item.path !== openCall.path), next]
        editSeq = seq
        // A successful edit is progress: a command that was merely retrying is
        // no longer a loop, so its streak clears immediately.
        commands = commands.map(item => (item.failStreak > 0 ? { ...item, failStreak: 0 } : item))
      } else if (openCall.kind === 'shell' && typeof openCall.key === 'string') {
        const existing = commands.find(item => item.key === openCall.key)
        const base = existing === undefined
          ? {
              key: openCall.key,
              tool: openCall.name,
              title: openCall.title,
              runs: [],
              total: 0,
              failures: 0,
              failStreak: 0,
              lastFailSeq: 0,
              lastSeq: 0,
              at: 0,
              preview: '',
            }
          : existing
        const run = { seq, at, ok: !isError }
        const runs = [...base.runs, run].slice(-MAX_RUNS)
        let failStreak = base.failStreak
        let lastFailSeq = base.lastFailSeq
        if (isError) {
          failStreak = editSeq > lastFailSeq ? 1 : failStreak + 1
          lastFailSeq = seq
        } else {
          failStreak = 0
        }
        const updated = {
          ...base,
          tool: openCall.name,
          title: openCall.title !== '' ? openCall.title : base.title,
          runs,
          total: base.total + 1,
          failures: base.failures + (isError ? 1 : 0),
          failStreak,
          lastFailSeq,
          lastSeq: seq,
          at,
          preview: previewFromMessage(message),
        }
        commands = upsertBy(commands, item => item.key, updated)
      }

      return { ...state, openCalls, files, commands, editSeq, headSeq: withHead(state, seq) }
    }

    case 'approval/asked': {
      const data = event.data || {}
      if (data.id === undefined || data.id === null) return state
      const id = String(data.id)
      const record = {
        id,
        toolName: typeof data.toolName === 'string' ? data.toolName : '',
        ...(data.callId !== undefined && data.callId !== null ? { callId: String(data.callId) } : {}),
        ...(typeof data.reason === 'string' && data.reason !== '' ? { reason: clip(redact(data.reason), 400) } : {}),
        at,
        seq,
      }
      const approvals = [...state.approvals.filter(item => item.id !== id), record]
      return { ...state, approvals, headSeq: withHead(state, seq) }
    }

    case 'approval/decided': {
      const data = event.data || {}
      const id = data.id === undefined || data.id === null ? '' : String(data.id)
      const outcome = typeof data.outcome === 'string' ? data.outcome : 'unknown'
      const asked = state.approvals.find(item => item.id === id)
      const record = {
        outcome,
        ...(asked && asked.toolName ? { toolName: asked.toolName } : {}),
        at,
        seq,
      }
      const approvalOutcomes = [...state.approvalOutcomes, record].slice(-MAX_APPROVAL_OUTCOMES)
      const approvals = state.approvals.filter(item => item.id !== id)
      return { ...state, approvals, approvalOutcomes, headSeq: withHead(state, seq) }
    }

    default:
      return state
  }
}

/** Client-visible materialized view. Absolute timestamps only; no relative text. */
export function viewOf(state) {
  return {
    headSeq: state.headSeq,
    turnOpen: state.turnOpen,
    approvals: state.approvals,
    approvalOutcomes: state.approvalOutcomes,
    openCalls: state.openCalls,
    askCalls: state.askCalls,
    lastHuman: state.lastHuman,
    lastTurnEnd: state.lastTurnEnd,
    files: state.files,
    commands: state.commands,
  }
}

export function normalizeSettings(raw) {
  const source = isObject(raw) ? raw : {}
  const pick = (value, fallback) => (Number.isInteger(value) && value >= 0 ? value : fallback)
  return {
    awayMinutes: pick(source.awayMinutes, DEFAULT_SETTINGS.awayMinutes),
    pendingLimit: pick(source.pendingLimit, DEFAULT_SETTINGS.pendingLimit),
    progressLimit: pick(source.progressLimit, DEFAULT_SETTINGS.progressLimit),
  }
}

/** Merge approvals, user questions, and blocking ask calls into one decision list. */
export function buildPending(view, userQuestions) {
  const items = []
  const active = Array.isArray(userQuestions && userQuestions.active) ? userQuestions.active : []
  const askCalls = Array.isArray(view && view.askCalls) ? view.askCalls : []
  const openCalls = Array.isArray(view && view.openCalls) ? view.openCalls : []
  const byCall = new Map(askCalls.map(item => [item.callId, item]))

  for (const approval of (view && Array.isArray(view.approvals) ? view.approvals : [])) {
    const call = approval.callId !== undefined
      ? openCalls.find(item => item.callId === approval.callId)
      : undefined
    items.push({
      kind: 'approval',
      id: `approval:${approval.id}`,
      title: approval.toolName !== '' ? approval.toolName : 'approval',
      context: call && typeof call.title === 'string' && call.title !== '' ? redact(call.title) : undefined,
      detail: typeof approval.reason === 'string' && approval.reason !== '' ? clip(redact(approval.reason), 120) : undefined,
      state: 'open',
      since: approval.at,
      evidenceSeq: approval.seq,
    })
  }

  const questionCalls = new Set()
  for (const question of active) {
    if (!question || question.callId === undefined || questionCalls.has(question.callId)) continue
    questionCalls.add(question.callId)
    const meta = byCall.get(question.callId)
    const first = Array.isArray(question.questions) && question.questions[0] && typeof question.questions[0] === 'object'
      ? question.questions[0]
      : {}
    const options = Array.isArray(first.options) ? optionLabels(first.options) : (meta && meta.options ? meta.options : [])
    const title = clip(redact(typeof first.question === 'string' ? first.question : (meta ? meta.preview : '')), 80)
    const intent = typeof first.intent === 'string' && first.intent !== ''
      ? clip(redact(first.intent), 40)
      : (meta && meta.intent)
    items.push({
      kind: 'question',
      id: `question:${question.callId}`,
      title: title !== '' ? title : 'question',
      options,
      questionCount: meta && meta.count > 1 ? meta.count : (Array.isArray(question.questions) ? question.questions.length : 1),
      ...(intent ? { intent } : {}),
      state: question.state === 'continued' ? 'continued' : 'open',
      since: meta ? meta.at : undefined,
      evidenceSeq: meta ? meta.seq : undefined,
      callId: question.callId,
    })
  }

  for (const call of openCalls) {
    if (!call || call.kind !== 'ask' || questionCalls.has(call.callId)) continue
    const meta = byCall.get(call.callId)
    items.push({
      kind: 'question',
      id: `question:${call.callId}`,
      title: call.title !== '' ? redact(call.title) : (meta ? redact(meta.preview) : 'question'),
      options: meta && Array.isArray(meta.options) ? meta.options : [],
      questionCount: meta && meta.count > 1 ? meta.count : 1,
      ...(meta && meta.intent ? { intent: meta.intent } : {}),
      state: 'open',
      since: call.at,
      evidenceSeq: call.seq,
      callId: call.callId,
    })
  }

  const group = item => (item.state === 'continued' ? 1 : 0)
  const since = item => (Number.isFinite(item.since) ? item.since : Infinity)
  items.sort((left, right) => (group(left) - group(right))
    || (since(left) - since(right))
    || left.id.localeCompare(right.id))
  return items
}

/**
 * Collect every currently displayable progress item and sort it by urgency.
 *
 * `anchor.seenSeq` filters by seq when present; `anchor.at` filters by time for
 * the first automatic card; both absent means "show everything in the view".
 * Pending decisions, running calls, and stalls are current state and unfiltered.
 */
export function collectProgress(view, anchor = {}) {
  const seenSeq = Number.isFinite(anchor.seenSeq) ? anchor.seenSeq : null
  const seenAt = Number.isFinite(anchor.at) ? anchor.at : null
  const ignoreTurnEndAnchor = anchor.ignoreTurnEndAnchor === true
  const passes = (seq, at) => {
    if (seenSeq !== null) return Number.isFinite(seq) && seq > seenSeq
    if (seenAt !== null) return Number.isFinite(at) && at > seenAt
    return true
  }

  const items = []
  const commands = Array.isArray(view && view.commands) ? view.commands : []
  const files = Array.isArray(view && view.files) ? view.files : []
  const openCalls = Array.isArray(view && view.openCalls) ? view.openCalls : []
  const outcomes = Array.isArray(view && view.approvalOutcomes) ? view.approvalOutcomes : []
  const lastTurnEnd = view && view.lastTurnEnd
  const runningKeys = new Set()

  if (lastTurnEnd && !view.turnOpen && lastTurnEnd.kind !== 'completed' && lastTurnEnd.kind !== 'forked') {
    if (ignoreTurnEndAnchor || passes(lastTurnEnd.seq, lastTurnEnd.at)) {
      items.push({
        kind: 'turn-end',
        id: 'turn-end',
        reasonKind: lastTurnEnd.kind,
        ...(lastTurnEnd.code ? { code: lastTurnEnd.code } : {}),
        at: lastTurnEnd.at,
        seq: lastTurnEnd.seq,
      })
    }
  }

  for (const call of openCalls) {
    if (!call || call.kind !== 'shell') continue
    if (typeof call.key === 'string' && call.key !== '') runningKeys.add(call.key)
    items.push({
      kind: 'running',
      id: `running:${call.callId}`,
      title: call.title !== '' ? call.title : call.name,
      tool: call.name,
      at: call.at,
      seq: call.seq,
    })
  }

  for (const command of commands) {
    if (!command || typeof command.key !== 'string') continue
    if (command.failStreak >= 3) {
      items.push({
        kind: 'stall',
        id: `stall:${command.key}`,
        key: command.key,
        title: command.title,
        tool: command.tool,
        failStreak: command.failStreak,
        at: command.at,
        seq: Number.isFinite(command.lastFailSeq) ? command.lastFailSeq : command.lastSeq,
      })
      continue
    }
    if (runningKeys.has(command.key)) continue
    if (!passes(command.lastSeq, command.at)) continue

    const hasAnchor = seenSeq !== null || seenAt !== null
    const completeRuns = Number.isFinite(command.total)
      && Array.isArray(command.runs)
      && command.total === command.runs.length
    const runs = completeRuns && hasAnchor
      ? command.runs.filter(run => passes(run.seq, run.at))
      : (Array.isArray(command.runs) ? command.runs : [])
    const count = completeRuns && hasAnchor ? runs.length : (Number.isFinite(command.total) ? command.total : runs.length)
    const lastRun = Array.isArray(command.runs) && command.runs.length > 0
      ? command.runs[command.runs.length - 1]
      : null
    items.push({
      kind: 'command',
      id: `command:${command.key}`,
      key: command.key,
      title: command.title,
      tool: command.tool,
      total: Number.isFinite(command.total) ? command.total : runs.length,
      failures: Number.isFinite(command.failures) ? command.failures : 0,
      count,
      ok: lastRun ? lastRun.ok === true : null,
      at: command.at,
      seq: command.lastSeq,
      preview: command.preview,
    })
  }

  const visibleOutcomes = outcomes.filter(outcome => passes(outcome.seq, outcome.at))
  if (visibleOutcomes.length > 0) {
    const counts = { approved: 0, rejected: 0, cancelled: 0, unavailable: 0 }
    for (const outcome of visibleOutcomes) {
      if (outcome.outcome === 'allowed-once') counts.approved += 1
      else if (outcome.outcome === 'rejected') counts.rejected += 1
      else if (outcome.outcome === 'cancelled') counts.cancelled += 1
      else if (outcome.outcome === 'unavailable') counts.unavailable += 1
    }
    const last = visibleOutcomes[visibleOutcomes.length - 1]
    items.push({
      kind: 'approval-summary',
      id: 'approval-summary',
      counts,
      at: last.at,
      seq: last.seq,
    })
  }

  const visibleFiles = files
    .filter(file => file && passes(file.lastSeq, file.at))
    .slice()
    .sort((left, right) => (right.lastSeq - left.lastSeq) || (right.at - left.at))
  if (visibleFiles.length > 0) {
    items.push({
      kind: 'files',
      id: 'files',
      files: visibleFiles,
      count: visibleFiles.length,
      at: visibleFiles[0].at,
      seq: visibleFiles[0].lastSeq,
    })
  }

  const order = {
    'turn-end': 0,
    stall: 1,
    running: 2,
    'approval-summary': 3,
    files: 4,
    command: 5,
  }
  items.sort((left, right) => (order[left.kind] - order[right.kind])
    || ((right.seq || 0) - (left.seq || 0)))
  return items
}

/** "共 1 分 5 秒" style duration for the command text. */
export function formatDuration(ms) {
  const seconds = Math.max(0, Math.floor(Number(ms) / 1000))
  if (seconds < 60) return `${seconds} 秒`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} 分钟`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} 小时${minutes % 60 > 0 ? ` ${minutes % 60} 分` : ''}`
  return `${Math.floor(hours / 24)} 天`
}

function turnEndText(kind, code) {
  switch (kind) {
    case 'interrupted': return '上一轮被进程中断'
    case 'error': return `上一轮失败（错误码 ${code || 'UNKNOWN'}）`
    case 'aborted': return '上一轮被取消'
    case 'blocked': return '上一轮被阻塞'
    case 'max-tokens': return '上一轮达到输出上限'
    default: return `上一轮结束：${kind}`
  }
}

/**
 * Plain-text command rendering for `/brief`.
 * @param view - ReturnBriefView
 * @param userQuestions - the userQuestions projection view, when available
 * @param goal - the goal projection view, when available
 * @param rawSettings - awayMinutes / pendingLimit / progressLimit
 * @param now - epoch ms
 */
export function formatBriefText(view, userQuestions, goal, rawSettings, now = Date.now()) {
  const settings = normalizeSettings(rawSettings)
  if (settings.pendingLimit === 0 && settings.progressLimit === 0) {
    return '回来简报已关闭：两个显示上限都为 0。'
  }

  const pending = buildPending(view, userQuestions)
  const lastHumanSeq = view && view.lastHuman && Number.isFinite(view.lastHuman.seq) ? view.lastHuman.seq : null
  const progress = collectProgress(view, { seenSeq: lastHumanSeq, ignoreTurnEndAnchor: true })

  const pendingShown = settings.pendingLimit > 0 ? pending.slice(0, settings.pendingLimit) : []
  const progressShown = settings.progressLimit > 0 ? progress.slice(0, settings.progressLimit) : []
  const pendingFolded = settings.pendingLimit > 0 ? Math.max(0, pending.length - pendingShown.length) : 0
  const progressFolded = settings.progressLimit > 0 ? Math.max(0, progress.length - progressShown.length) : 0

  const lines = []
  const headline = pending.length > 0 ? `待决 ${pending.length} 项` : '无待决项'
  lines.push(settings.pendingLimit > 0 ? `回来简报 · ${headline}` : '回来简报')

  const objective = goal && goal.goal && typeof goal.goal === 'object'
    && goal.goal.phase !== 'complete'
    && typeof goal.goal.objective === 'string' && goal.goal.objective !== ''
    ? clip(redact(goal.goal.objective), 80)
    : null
  if (objective) lines.push(`目标：${objective}`)
  else if (view && view.lastHuman && view.lastHuman.preview) lines.push(`你上次说：${redact(view.lastHuman.preview)}`)

  if (pendingShown.length > 0) {
    lines.push('', '待决')
    for (const item of pendingShown) {
      const evidence = Number.isFinite(item.evidenceSeq) ? ` · seq ${item.evidenceSeq}` : ''
      if (item.kind === 'approval') {
        const waited = Number.isFinite(item.since) ? ` · 已等 ${formatDuration(Math.max(0, now - item.since))}` : ''
        lines.push(`- [审批] ${redact(item.title)}${item.context ? ` — ${redact(item.context)}` : ''}${waited}${evidence}`)
        if (item.detail) lines.push(`  ${redact(item.detail)}`)
      } else {
        const state = item.state === 'continued' ? '已超时，仍可回答' : '等待回答'
        const waited = Number.isFinite(item.since) ? ` · 已等 ${formatDuration(Math.max(0, now - item.since))}` : ''
        const intent = item.intent === 'plan-review' ? ' · 方案审阅' : (item.intent ? ` · ${redact(item.intent)}` : '')
        lines.push(`- [提问]${intent} ${redact(item.title)} · ${state}${waited}${evidence}`)
        if (item.options && item.options.length > 0) lines.push(`  选项：${item.options.map(option => redact(option)).join(' / ')}`)
      }
    }
    if (pendingFolded > 0) lines.push(`- 另有 ${pendingFolded} 项待决`)
  }

  if (progressShown.length > 0) {
    lines.push('', '进展')
    for (const item of progressShown) {
      const evidence = Number.isFinite(item.seq) ? ` · seq ${item.seq}` : ''
      switch (item.kind) {
        case 'turn-end':
          lines.push(`- ${turnEndText(item.reasonKind, item.code)}${evidence}`)
          break
        case 'stall':
          lines.push(`- 疑似打转：${redact(item.title)} 连败 ${item.failStreak} 次（未改动文件）${evidence}`)
          break
        case 'running':
          lines.push(`- 正在执行：${redact(item.title)}（已运行 ${formatDuration(Math.max(0, now - item.at))}）${evidence}`)
          break
        case 'approval-summary': {
          const c = item.counts
          const parts = []
          if (c.approved > 0) parts.push(`批准 ${c.approved}`)
          if (c.rejected > 0) parts.push(`拒绝 ${c.rejected}`)
          if (c.cancelled > 0) parts.push(`取消 ${c.cancelled}`)
          if (c.unavailable > 0) parts.push(`不可用 ${c.unavailable}`)
          lines.push(`- 审批结果：${parts.join('、')}${evidence}`)
          break
        }
        case 'files': {
          const names = item.files.slice(0, 2).map(file => redact(file.path)).join(' ')
          const more = item.files.length > 2 ? ` +${item.files.length - 2}` : ''
          lines.push(`- 编辑 ${item.files.length} 个文件（${names}${more}）${evidence}`)
          break
        }
        case 'command': {
          const status = item.ok === null ? '末次状态未知' : (item.ok ? '末次通过' : '末次失败')
          const failures = item.failures > 0 ? `，其中失败 ${item.failures} 次` : ''
          const countText = item.count !== item.total
            ? `本次 ${item.count} 次（累计 ${item.total} 次）`
            : `运行 ${item.count} 次`
          lines.push(`- ${redact(item.title)}：${countText}，${status}${failures}${evidence}`)
          break
        }
        default:
          break
      }
    }
    if (progressFolded > 0) lines.push(`- 另有 ${progressFolded} 项进展`)
  }

  if (pendingShown.length === 0 && progressShown.length === 0) {
    return '没有需要你处理的事。'
  }
  return lines.join('\n')
}
