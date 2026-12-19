/**
 * dsh-return-brief · browser half.
 *
 * Registers:
 *  - the full-width return-brief card in `conversation.input.dock` (above the
 *    composer), plus its compact "pending" marker;
 *  - the three-field settings page in `plugins.row.config` for the row
 *    `dsh-return-brief#return-brief`.
 *
 * All facts come from the Host `returnBrief` projection and the existing
 * `userQuestions` / `goal` projections. The browser observes only page
 * visibility, focus, and input timestamps; it never reads session content from
 * the DOM. No model calls are made.
 */
window.__ModuleLoader__.load({
  id: 'dsh-return-brief',
  factory(require) {
    const module = { exports: {} }
    const exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    let React = null
    try {
      React = require('react')
    } catch (error) {
      try {
        if (typeof console !== 'undefined' && console && typeof console.warn === 'function') {
          console.warn('[dsh-return-brief] React is unavailable:', error)
        }
      } catch {
        /* logging must never throw */
      }
    }

    const PKG = 'dsh-return-brief'
    const ROW_ID = 'return-brief'
    const NS = 'returnBrief'
    const CHANNEL_NAME = 'dsh-return-brief'
    const TAB_ID = Math.random().toString(36).slice(2) + Date.now().toString(36)
    const LOCK_KEY = 'dsh-return-brief:lock'
    const LOCK_TTL_MS = 5000
    const HEARTBEAT_MS = 30000
    const DEFAULTS = Object.freeze({ awayMinutes: 10, pendingLimit: 3, progressLimit: 3 })
    const MAX_RUNS = 20

    const LOCALES = {
      zh: {
        'a11y.summary': '回来简报：待决 {n} 项',
        'a11y.summaryNone': '回来简报：无待决项',
        'headline.title': '回来简报',
        'headline.away': '距离你上次查看 {t}',
        'headline.pending': '有 {n} 项等待你决定',
        'headline.pendingCount': '待决 {n} 项',
        'headline.noPending': '无待决项',
        'task.goal': '目标：{text}',
        'task.lastHuman': '你上次说：{text}',
        'section.pending': '待你决定',
        'section.progress': '进展',
        'kind.approval': '审批',
        'kind.question': '提问',
        'kind.stall': '停滞',
        'kind.running': '运行中',
        'kind.files': '文件',
        'kind.command': '命令',
        'kind.approvalSummary': '审批',
        'question.waiting': '等待回答',
        'question.timeout': '已超时，仍可回答',
        'question.options': '选项：{list}',
        'question.count': '共 {n} 个问题',
        'waited': '已等 {t}',
        'intent.planReview': '方案审阅',
        'action.evidence': '证据',
        'action.locate': '定位',
        'action.copy': '复制',
        'action.copied': '已复制',
        'action.copyFailed': '复制失败',
        'action.settings': '设置',
        'action.close': '关闭',
        'fold.more': '另有 {n} 项',
        'fold.less': '收起',
        'chip.pending': '回来简报 · 待决 {n}',
        'turnEnd.interrupted': '上一轮被进程中断',
        'turnEnd.error': '上一轮失败（错误码 {code}）',
        'turnEnd.aborted': '上一轮被取消',
        'turnEnd.blocked': '上一轮被阻塞',
        'turnEnd.maxTokens': '上一轮达到输出上限',
        'turnEnd.unknown': '上一轮结束：{kind}',
        'stall': '疑似打转：{title} 连败 {n} 次（未改动文件）',
        'running': '正在执行：{title}（已运行 {t}）',
        'approvalSummary': '审批结果：{list}',
        'approvalSummary.approved': '批准 {n}',
        'approvalSummary.rejected': '拒绝 {n}',
        'approvalSummary.cancelled': '取消 {n}',
        'approvalSummary.unavailable': '不可用 {n}',
        'files': '编辑 {n} 个文件（{names}）',
        'file.editLabel': '编辑工具口径',
        'command': '{title}：{count}，{status}',
        'command.count': '运行 {n} 次',
        'command.countDetail': '本次 {n} 次（累计 {total} 次）',
        'command.ok': '末次通过',
        'command.fail': '末次失败',
        'command.unknown': '末次状态未知',
        'command.failures': '，其中失败 {n} 次',
        'duration.seconds': '{n} 秒',
        'duration.minutes': '{n} 分钟',
        'duration.hours': '{n} 小时 {m} 分',
        'duration.days': '{n} 天',
        'evidence.seq': 'seq {seq}',
        'evidence.copyLabel': 'seq {seq} · {title}',
        'copy.header': '回来简报 · 待决 {n} 项',
        'copy.pending': '待决',
        'copy.progress': '进展',
        'copy.foldPending': '另有 {n} 项待决',
        'copy.foldProgress': '另有 {n} 项进展',
        'settings.summary': '离开后回来时显示待决、进展与停滞；三个数值都可自定义。',
        'settings.away.label': '离开多久算离开（分钟）',
        'settings.away.help': '超过这个间隔回到会话时才显示简报；0 表示每次回来都算。',
        'settings.pending.label': '待决显示上限',
        'settings.pending.help': '最多显示几条待决；0 表示不显示待决区。',
        'settings.progress.label': '进展显示上限',
        'settings.progress.help': '最多显示几条进展；0 表示不显示进展区。',
        'settings.preview': '离开 {away} 分钟后回来，最多显示 {pending} 项待决、{progress} 条进展。',
        'settings.disabled': '两个上限都为 0：卡片不会出现。',
        'settings.save': '保存',
        'settings.saving': '保存中…',
        'settings.reset': '恢复默认',
        'settings.saved': '已保存，立即生效。',
        'settings.savedReset': '已恢复默认值。',
        'settings.invalid': '需要非负整数（0、1、2…）。',
        'settings.refused': '保存被拒绝（值非法或已被其他窗口修改），请重试。',
        'settings.failed': '保存失败，请稍后重试。',
        'settings.readonly': '当前 profile 不可写。',
        'settings.unavailable': '设置服务不可用，使用默认值 10 / 3 / 3。',
        'settings.unsaved': '有未保存的修改。',
        'settings.awayUnit': '分钟',
        'settings.pendingUnit': '项',
        'settings.progressUnit': '条',
      },
      en: {
        'a11y.summary': 'Return brief: {n} pending',
        'a11y.summaryNone': 'Return brief: nothing pending',
        'headline.title': 'Return brief',
        'headline.away': 'You were away for {t}',
        'headline.pending': '{n} item(s) waiting for you',
        'headline.pendingCount': '{n} pending',
        'headline.noPending': 'nothing pending',
        'task.goal': 'Goal: {text}',
        'task.lastHuman': 'You last said: {text}',
        'section.pending': 'Decide',
        'section.progress': 'Progress',
        'kind.approval': 'Approval',
        'kind.question': 'Question',
        'kind.stall': 'Loop',
        'kind.running': 'Running',
        'kind.files': 'Files',
        'kind.command': 'Command',
        'kind.approvalSummary': 'Approvals',
        'question.waiting': 'waiting for an answer',
        'question.timeout': 'timed out, still answerable',
        'question.options': 'Options: {list}',
        'question.count': '{n} questions',
        'waited': 'waiting {t}',
        'intent.planReview': 'plan review',
        'action.evidence': 'Evidence',
        'action.locate': 'Locate',
        'action.copy': 'Copy',
        'action.copied': 'Copied',
        'action.copyFailed': 'Copy failed',
        'action.settings': 'Settings',
        'action.close': 'Close',
        'fold.more': '{n} more',
        'fold.less': 'Collapse',
        'chip.pending': 'Return brief · {n} pending',
        'turnEnd.interrupted': 'Last turn was interrupted by a process exit',
        'turnEnd.error': 'Last turn failed (code {code})',
        'turnEnd.aborted': 'Last turn was cancelled',
        'turnEnd.blocked': 'Last turn was blocked',
        'turnEnd.maxTokens': 'Last turn reached the output limit',
        'turnEnd.unknown': 'Last turn ended: {kind}',
        'stall': 'Possible loop: {title} failed {n} times without a file edit',
        'running': 'Running: {title} ({t})',
        'approvalSummary': 'Approvals: {list}',
        'approvalSummary.approved': 'approved {n}',
        'approvalSummary.rejected': 'rejected {n}',
        'approvalSummary.cancelled': 'cancelled {n}',
        'approvalSummary.unavailable': 'unavailable {n}',
        'files': 'Edited {n} file(s) ({names})',
        'file.editLabel': 'edit-tool scope',
        'command': '{title}: {count}, {status}',
        'command.count': '{n} run(s)',
        'command.countDetail': '{n} this look (total {total})',
        'command.ok': 'last run passed',
        'command.fail': 'last run failed',
        'command.unknown': 'last run unknown',
        'command.failures': ', {n} failed',
        'duration.seconds': '{n}s',
        'duration.minutes': '{n} min',
        'duration.hours': '{n}h {m}m',
        'duration.days': '{n} d',
        'evidence.seq': 'seq {seq}',
        'evidence.copyLabel': 'seq {seq} · {title}',
        'copy.header': 'Return brief · {n} pending',
        'copy.pending': 'Decide',
        'copy.progress': 'Progress',
        'copy.foldPending': '{n} more pending',
        'copy.foldProgress': '{n} more progress items',
        'settings.summary': 'Shows pending decisions, progress, and stalls when you return; all three numbers are configurable.',
        'settings.away.label': 'Away threshold (minutes)',
        'settings.away.help': 'Only show the brief after returning after this long; 0 means every return.',
        'settings.pending.label': 'Pending display limit',
        'settings.pending.help': 'How many pending items to show; 0 hides the pending section.',
        'settings.progress.label': 'Progress display limit',
        'settings.progress.help': 'How many progress items to show; 0 hides the progress section.',
        'settings.preview': 'Returning after {away} min shows up to {pending} pending items and {progress} progress items.',
        'settings.disabled': 'Both limits are 0: the card will not appear.',
        'settings.save': 'Save',
        'settings.saving': 'Saving…',
        'settings.reset': 'Restore defaults',
        'settings.saved': 'Saved and applied.',
        'settings.savedReset': 'Defaults restored.',
        'settings.invalid': 'A non-negative integer (0, 1, 2…) is required.',
        'settings.refused': 'The save was refused (invalid value or changed elsewhere). Try again.',
        'settings.failed': 'Save failed. Try again.',
        'settings.readonly': 'This profile is read-only.',
        'settings.unavailable': 'Settings service unavailable; using defaults 10 / 3 / 3.',
        'settings.unsaved': 'Unsaved changes.',
        'settings.awayUnit': 'min',
        'settings.pendingUnit': 'items',
        'settings.progressUnit': 'items',
      },
    }

    const CSS = `
.rb-card{box-sizing:border-box;width:100%;margin:0 0 8px;padding:12px 14px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.28));border-radius:12px;background:var(--dsw-alias-bg-module-platform,#fff);color:var(--dsw-alias-label-primary,inherit);font-size:13px;line-height:20px}
.rb-head{display:flex;align-items:flex-start;gap:8px;flex-wrap:wrap}
.rb-title{flex:1 1 auto;min-width:0;font-weight:600}
.rb-actions{display:flex;align-items:center;gap:4px;flex:0 0 auto;flex-wrap:wrap}
.rb-actions .rb-btn:last-child{min-width:24px}
.rb-btn{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-tertiary,#666);font:inherit;font-size:12px;line-height:18px;padding:2px 6px;border-radius:6px;cursor:pointer}
.rb-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));color:var(--dsw-alias-label-primary,inherit)}
.rb-btn:disabled{opacity:.5;cursor:default}
.rb-anchor{margin-top:4px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#666);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rb-section{margin-top:10px}
.rb-section-title{margin:0 0 2px;font-size:12px;line-height:18px;font-weight:500;color:var(--dsw-alias-label-tertiary,#666)}
.rb-item{padding:4px 0;border-top:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.12))}
.rb-item:first-of-type{border-top:0}
.rb-item-title{font-weight:500;overflow-wrap:anywhere}
.rb-meta{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#666);overflow-wrap:anywhere}
.rb-options{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#666);overflow-wrap:anywhere}
.rb-tag{display:inline-block;margin-right:6px;padding:0 6px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.28));border-radius:999px;font-size:11px;line-height:18px;font-weight:400;color:var(--dsw-alias-label-tertiary,#666);vertical-align:1px}
.rb-link{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-tertiary,#666);font:inherit;font-size:12px;line-height:18px;padding:0;margin-left:6px;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.rb-link:hover{color:var(--dsw-alias-label-primary,inherit)}
.rb-pill{display:inline-flex;align-items:center;gap:6px;box-sizing:border-box;max-width:100%;min-height:26px;margin:0 0 6px;padding:2px 10px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.28));border-radius:999px;background:var(--dsw-alias-bg-module-platform,#fff);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12px;line-height:18px;cursor:pointer}
.rb-pill:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}
.rb-dot{flex:0 0 auto;width:6px;height:6px;border-radius:50%;background:currentColor;opacity:.45}
.rb-fold{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-tertiary,#666);font:inherit;font-size:12px;line-height:18px;padding:2px 0;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.rb-note{margin-top:6px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#666)}
.rb-settings{box-sizing:border-box;max-width:640px;color:var(--dsw-alias-label-primary,inherit)}
.rb-row{display:flex;flex-direction:column;gap:4px;padding:12px 0;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.12))}
.rb-label{font-size:14px;line-height:22px}
.rb-help{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#666)}
.rb-field{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.rb-input{box-sizing:border-box;width:120px;height:32px;padding:0 8px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.28));border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:13px}
.rb-input:focus{outline:2px solid var(--dsw-alias-border-l1,rgba(127,127,127,.55));outline-offset:1px}
.rb-unit{font-size:12px;color:var(--dsw-alias-label-tertiary,#666)}
.rb-error{font-size:12px;line-height:18px;font-weight:600}
.rb-form-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:14px}
.rb-primary{appearance:none;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.4));background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:13px;line-height:20px;padding:6px 14px;border-radius:8px;cursor:pointer}
.rb-primary:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.18))}
.rb-primary:disabled{opacity:.5;cursor:default}
.rb-message{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#666)}
`

    // ---------------------------------------------------------------------
    // Pure helpers. Keep in step with lib/core.js; test/client.test.js compares
    // them against the host implementation on the same synthetic views.
    // ---------------------------------------------------------------------

    const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

    function clip(text, limit) {
      const source = String(text ?? '').replace(/\s+/g, ' ').trim()
      if (!Number.isFinite(limit)) return source
      if (limit <= 0) return ''
      if (source.length <= limit) return source
      if (limit === 1) return '…'
      return `${source.slice(0, limit - 1).trimEnd()}…`
    }

    function redact(text) {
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

    function normalizeSettings(raw) {
      const source = isObject(raw) ? raw : {}
      const pick = (value, fallback) => (Number.isInteger(value) && value >= 0 ? value : fallback)
      return {
        awayMinutes: pick(source.awayMinutes, DEFAULTS.awayMinutes),
        pendingLimit: pick(source.pendingLimit, DEFAULTS.pendingLimit),
        progressLimit: pick(source.progressLimit, DEFAULTS.progressLimit),
      }
    }

    function optionLabels(options) {
      if (!Array.isArray(options)) return []
      const labels = []
      for (const option of options) {
        const label = typeof option === 'string'
          ? option
          : (option && typeof option.label === 'string' ? option.label : '')
        if (label !== '') labels.push(clip(label, 40))
        if (labels.length === 3) break
      }
      return labels
    }

    function buildPending(view, userQuestions) {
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
          context: call && typeof call.title === 'string' && call.title !== '' ? call.title : undefined,
          detail: typeof approval.reason === 'string' && approval.reason !== '' ? clip(approval.reason, 120) : undefined,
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
        const title = clip(typeof first.question === 'string' ? first.question : (meta ? meta.preview : ''), 80)
        const intent = typeof first.intent === 'string' && first.intent !== ''
          ? clip(first.intent, 40)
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
          title: call.title !== '' ? call.title : (meta ? meta.preview : 'question'),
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

    function collectProgress(view, anchor = {}) {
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

    function interpolate(template, vars) {
      if (!vars) return template
      return String(template).replace(/\{(\w+)\}/g, (match, name) => (
        vars[name] === undefined || vars[name] === null ? match : String(vars[name])
      ))
    }

    function makeT(tProp) {
      if (typeof tProp === 'function') return tProp
      return (key, vars) => interpolate(LOCALES.zh[key] ?? LOCALES.en[key] ?? key, vars)
    }

    function durationText(ms, t) {
      const seconds = Math.max(0, Math.floor(Number(ms) / 1000))
      if (seconds < 60) return t('duration.seconds', { n: seconds })
      const minutes = Math.floor(seconds / 60)
      if (minutes < 60) return t('duration.minutes', { n: minutes })
      const hours = Math.floor(minutes / 60)
      if (hours < 24) return t('duration.hours', { n: hours, m: minutes % 60 })
      return t('duration.days', { n: Math.floor(hours / 24) })
    }

    function basename(path) {
      const parts = String(path).split(/[\\/]/)
      return parts[parts.length - 1] || String(path)
    }

    function turnEndLabel(item, t) {
      switch (item.reasonKind) {
        case 'interrupted': return t('turnEnd.interrupted')
        case 'error': return t('turnEnd.error', { code: redact(item.code || 'UNKNOWN') })
        case 'aborted': return t('turnEnd.aborted')
        case 'blocked': return t('turnEnd.blocked')
        case 'max-tokens': return t('turnEnd.maxTokens')
        default: return t('turnEnd.unknown', { kind: redact(item.reasonKind) })
      }
    }

    function describePending(item, t, now) {
      if (item.kind === 'approval') {
        const title = redact(item.title)
        const context = item.context ? redact(item.context) : ''
        const detail = item.detail ? redact(item.detail) : ''
        const meta = []
        if (context) meta.push(context)
        if (detail) meta.push(detail)
        if (Number.isFinite(item.since)) meta.push(t('waited', { t: durationText(Math.max(0, now - item.since), t) }))
        return {
          key: item.id,
          tag: t('kind.approval'),
          title,
          meta,
          options: [],
          preview: [context, detail].filter(Boolean).join('\n'),
          evidenceSeq: item.evidenceSeq,
        }
      }
      const meta = []
      meta.push(item.state === 'continued' ? t('question.timeout') : t('question.waiting'))
      if (Number.isFinite(item.since)) meta.push(t('waited', { t: durationText(Math.max(0, now - item.since), t) }))
      if (item.questionCount > 1) meta.push(t('question.count', { n: item.questionCount }))
      const intent = item.intent === 'plan-review'
        ? t('intent.planReview')
        : (item.intent ? redact(item.intent) : '')
      const options = (item.options || []).map(option => redact(option))
      return {
        key: item.id,
        tag: intent ? `${t('kind.question')} · ${intent}` : t('kind.question'),
        title: redact(item.title),
        meta,
        options,
        preview: `${options.join(' / ')}\n${meta.join(' · ')}`.trim(),
        evidenceSeq: item.evidenceSeq,
        callId: item.callId,
      }
    }

    function describeProgress(item, t, now) {
      switch (item.kind) {
        case 'turn-end':
          return {
            key: item.id,
            tag: '',
            title: turnEndLabel(item, t),
            meta: [],
            preview: '',
            evidenceSeq: item.seq,
          }
        case 'stall': {
          const title = redact(item.title)
          return {
            key: item.id,
            tag: t('kind.stall'),
            title: t('stall', { title, n: item.failStreak }),
            meta: [],
            preview: title,
            evidenceSeq: item.seq,
          }
        }
        case 'running': {
          const title = redact(item.title)
          return {
            key: item.id,
            tag: t('kind.running'),
            title: t('running', { title, t: durationText(Math.max(0, now - item.at), t) }),
            meta: [],
            preview: title,
            evidenceSeq: item.seq,
          }
        }
        case 'approval-summary': {
          const counts = item.counts
          const parts = []
          if (counts.approved > 0) parts.push(t('approvalSummary.approved', { n: counts.approved }))
          if (counts.rejected > 0) parts.push(t('approvalSummary.rejected', { n: counts.rejected }))
          if (counts.cancelled > 0) parts.push(t('approvalSummary.cancelled', { n: counts.cancelled }))
          if (counts.unavailable > 0) parts.push(t('approvalSummary.unavailable', { n: counts.unavailable }))
          return {
            key: item.id,
            tag: t('kind.approvalSummary'),
            title: t('approvalSummary', { list: parts.join(' · ') }),
            meta: [],
            preview: parts.join(' · '),
            evidenceSeq: item.seq,
          }
        }
        case 'files': {
          const names = item.files.slice(0, 2).map(file => redact(basename(file.path))).join(' ')
          const more = item.files.length > 2 ? ` +${item.files.length - 2}` : ''
          return {
            key: item.id,
            tag: t('kind.files'),
            title: t('files', { n: item.files.length, names: `${names}${more}`.trim() }),
            meta: [t('file.editLabel')],
            preview: item.files.map(file => redact(file.path)).join('\n'),
            evidenceSeq: item.seq,
          }
        }
        case 'command': {
          const status = item.ok === null
            ? t('command.unknown')
            : (item.ok ? t('command.ok') : t('command.fail'))
          const countText = item.count !== item.total
            ? t('command.countDetail', { n: item.count, total: item.total })
            : t('command.count', { n: item.count })
          const failures = item.failures > 0 ? t('command.failures', { n: item.failures }) : ''
          const title = redact(item.title)
          return {
            key: item.id,
            tag: t('kind.command'),
            title: t('command', { title, count: countText, status: `${status}${failures}` }),
            meta: [],
            preview: redact(item.preview || item.title),
            evidenceSeq: item.seq,
          }
        }
        default:
          return null
      }
    }

    // ---------------------------------------------------------------------
    // Browser state helpers (localStorage only; no content is persisted).
    // ---------------------------------------------------------------------

    function createSessionStore(sessionId) {
      const prefix = `dsh-return-brief:${sessionId}:`
      const storage = () => {
        try {
          return typeof localStorage !== 'undefined' ? localStorage : null
        } catch {
          return null
        }
      }
      const getNum = key => {
        try {
          const raw = storage()?.getItem(prefix + key)
          if (raw === null || raw === undefined || raw === '') return null
          const value = Number(raw)
          return Number.isFinite(value) ? value : null
        } catch {
          return null
        }
      }
      const setNum = (key, value) => {
        try { storage()?.setItem(prefix + key, String(value)) } catch { /* storage may be disabled */ }
      }
      const getBool = key => {
        try { return storage()?.getItem(prefix + key) === '1' } catch { return false }
      }
      const setBool = (key) => {
        try { storage()?.setItem(prefix + key, '1') } catch { /* storage may be disabled */ }
      }
      return {
        getSeenSeq: () => getNum('seenSeq'),
        setSeenSeq: value => setNum('seenSeq', value),
        getLastSeenAt: () => getNum('lastSeenAt'),
        setLastSeenAt: value => setNum('lastSeenAt', value),
        getLastActivityAt: () => getNum('lastActivityAt'),
        setLastActivityAt: value => setNum('lastActivityAt', value),
        getDismissedSeq: () => getNum('dismissedSeq'),
        setDismissedSeq: value => setNum('dismissedSeq', value),
        getShownBefore: () => getBool('shownBefore'),
        setShownBefore: () => setBool('shownBefore'),
      }
    }

    function claimTab(sessionId) {
      try {
        const storage = typeof localStorage !== 'undefined' ? localStorage : null
        if (!storage) return true
        const now = Date.now()
        const key = `${LOCK_KEY}:${sessionId}`
        let lock = null
        try {
          const raw = storage.getItem(key)
          if (raw) lock = JSON.parse(raw)
        } catch {
          lock = null
        }
        if (lock && lock.id !== TAB_ID && Number.isFinite(lock.at) && now - lock.at < LOCK_TTL_MS) return false
        storage.setItem(key, JSON.stringify({ id: TAB_ID, at: now }))
        let check = null
        try {
          const raw = storage.getItem(key)
          if (raw) check = JSON.parse(raw)
        } catch {
          check = null
        }
        return !check || check.id === TAB_ID
      } catch {
        return true
      }
    }

    function isEditableFocused() {
      try {
        if (typeof document === 'undefined' || !document) return false
        const active = document.activeElement
        if (!active) return false
        const tag = active.tagName
        return tag === 'INPUT' || tag === 'TEXTAREA' || active.isContentEditable === true
      } catch {
        return false
      }
    }

    function useStore(store) {
      if (React && typeof React.useSyncExternalStore === 'function') {
        return React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
      }
      const [, force] = React.useState(0)
      React.useEffect(() => {
        if (!store || typeof store.subscribe !== 'function') return undefined
        return store.subscribe(() => force(value => value + 1))
      }, [store])
      return store && typeof store.getSnapshot === 'function' ? store.getSnapshot() : undefined
    }

    // ---------------------------------------------------------------------
    // Card component
    // ---------------------------------------------------------------------

    function createReturnBriefSlot(settingsStore, getPluginNav, getQuestionPanels) {
      function ReturnBriefSlot(props) {
        if (!React) return null
        const sessionId = props && props.sessionId
        if (typeof sessionId !== 'string' || sessionId === '') return null
        return React.createElement(ReturnBriefInner, {
          key: sessionId,
          sessionId,
          useProjection: props.useProjection,
          t: props.t,
          settingsStore,
          getPluginNav,
          getQuestionPanels,
        })
      }
      return ReturnBriefSlot
    }

    function ReturnBriefInner(props) {
      const { sessionId, useProjection, settingsStore, getPluginNav, getQuestionPanels } = props
      const t = makeT(props.t)
      const pluginNav = typeof getPluginNav === 'function' ? getPluginNav() : undefined
      const questionPanels = typeof getQuestionPanels === 'function' ? getQuestionPanels() : undefined
      const view = useProjection('returnBrief')
      const userQuestions = useProjection('userQuestions')
      const goal = useProjection('goal')
      const settingsSnapshot = useStore(settingsStore)
      const settings = React.useMemo(
        () => normalizeSettings(settingsSnapshot && settingsSnapshot.value),
        [settingsSnapshot],
      )
      const pendingAll = React.useMemo(
        () => buildPending(view, userQuestions),
        [view, userQuestions],
      )

      const store = React.useMemo(() => createSessionStore(sessionId), [sessionId])
      const [now, setNow] = React.useState(() => Date.now())
      const [cardOpen, setCardOpen] = React.useState(false)
      const [shownFilter, setShownFilter] = React.useState(null)
      const [expanded, setExpanded] = React.useState({ pending: false, progress: false })
      const [hasShown, setHasShown] = React.useState(() => store.getShownBefore())
      const [copyStatus, setCopyStatus] = React.useState(null)
      const copyTimer = React.useRef(null)

      const viewRef = React.useRef(view)
      const pendingRef = React.useRef(pendingAll)
      const settingsRef = React.useRef(settings)
      const cardOpenRef = React.useRef(cardOpen)
      const tRef = React.useRef(t)
      viewRef.current = view
      pendingRef.current = pendingAll
      settingsRef.current = settings
      cardOpenRef.current = cardOpen
      tRef.current = t

      const initializedRef = React.useRef(false)
      const deferredRef = React.useRef(false)
      const firstOpenHeadlineRef = React.useRef(false)
      const lastActivityTickRef = React.useRef(0)
      const heartbeatRef = React.useRef(Date.now())
      const channelRef = React.useRef(null)
      const lastHumanSeqRef = React.useRef(view && view.lastHuman ? view.lastHuman.seq : null)
      const evaluateRef = React.useRef(() => {})

      const showCard = React.useCallback((options = {}) => {
        if (cardOpenRef.current) return 'open'
        const currentView = viewRef.current
        if (!currentView) return 'empty'
        const pending = pendingRef.current
        const currentSettings = settingsRef.current
        if (currentSettings.pendingLimit === 0 && currentSettings.progressLimit === 0) return 'empty'

        const firstOpen = options.firstOpen === true || firstOpenHeadlineRef.current
        const storedSeen = store.getSeenSeq()
        const storedLast = store.getLastSeenAt()
        const pendingVisible = currentSettings.pendingLimit > 0 && pending.length > 0
        let progress = []
        if (!firstOpen && currentSettings.progressLimit > 0) {
          progress = collectProgress(currentView, {
            seenSeq: storedSeen,
            at: storedSeen === null ? storedLast : null,
            ignoreTurnEndAnchor: false,
          })
        }
        const progressVisible = !firstOpen && currentSettings.progressLimit > 0 && progress.length > 0
        if (!pendingVisible && !progressVisible) {
          if (firstOpen) firstOpenHeadlineRef.current = false
          return 'empty'
        }

        if (!options.force && !firstOpen) {
          const dismissed = store.getDismissedSeq()
          if (dismissed !== null && dismissed >= currentView.headSeq) return 'empty'
        }
        // Never hide a pending decision just because the composer (or a
        // question's input) has focus: that is exactly when the user needs it.
        // Progress-only cards still wait for focus to leave the editable.
        if (!options.force && !options.ignoreFocus && isEditableFocused() && !pendingVisible) {
          deferredRef.current = true
          return 'deferred'
        }
        if (!claimTab(sessionId)) return 'deferred'

        const nowMs = Date.now()
        const hadLastSeen = !firstOpen && storedLast !== null
        setShownFilter({
          seenSeq: storedSeen,
          at: storedSeen === null ? storedLast : null,
          hadLastSeen,
          leftMs: hadLastSeen ? Math.max(0, nowMs - storedLast) : null,
          firstOpen,
          shownAt: nowMs,
        })
        setExpanded({ pending: false, progress: false })
        cardOpenRef.current = true
        deferredRef.current = false
        setCardOpen(true)
        firstOpenHeadlineRef.current = false
        store.setSeenSeq(currentView.headSeq)
        store.setLastSeenAt(nowMs)
        store.setLastActivityAt(nowMs)
        store.setShownBefore(true)
        setHasShown(true)
        setNow(nowMs)
        setCopyStatus(null)
        try {
          if (channelRef.current) {
            channelRef.current.postMessage({
              type: 'shown',
              sessionId,
              tabId: TAB_ID,
              seenSeq: currentView.headSeq,
              lastSeenAt: nowMs,
            })
          }
        } catch {
          /* channel is best effort */
        }
        return 'shown'
      }, [store, sessionId])

      evaluateRef.current = () => {
        if (cardOpenRef.current) return
        const storedLast = store.getLastSeenAt()
        if (storedLast === null) return
        const storedActivity = store.getLastActivityAt()
        const nowMs = Date.now()
        const gap = nowMs - Math.max(storedLast, storedActivity === null ? 0 : storedActivity)
        const threshold = settingsRef.current.awayMinutes * 60000
        if (gap < threshold) return
        if (isEditableFocused()) {
          deferredRef.current = true
          return
        }
        const result = showCard()
        if (result === 'empty') {
          store.setLastSeenAt(nowMs)
          store.setLastActivityAt(nowMs)
        }
      }

      // First data arrival: initialize the per-session baseline, or treat a
      // remount/session switch as a return when the gap qualifies.
      React.useEffect(() => {
        if (!view || initializedRef.current) return
        initializedRef.current = true
        const nowMs = Date.now()
        if (store.getLastSeenAt() === null) {
          firstOpenHeadlineRef.current = true
          store.setLastSeenAt(nowMs)
          store.setLastActivityAt(nowMs)
          if (pendingRef.current.length > 0) showCard({ firstOpen: true })
          else firstOpenHeadlineRef.current = false
        } else {
          evaluateRef.current()
        }
      }, [view, store, showCard])

      // A human message sent while the card was deferred (composer still
      // focused): show after the send, as specified for the typing case.
      const lastHumanSeq = view && view.lastHuman ? view.lastHuman.seq : null
      React.useEffect(() => {
        if (lastHumanSeq === lastHumanSeqRef.current) return
        lastHumanSeqRef.current = lastHumanSeq
        if (!deferredRef.current) return
        deferredRef.current = false
        const result = showCard({ ignoreFocus: true })
        if (result === 'empty') {
          const nowMs = Date.now()
          store.setLastSeenAt(nowMs)
          store.setLastActivityAt(nowMs)
        }
      }, [lastHumanSeq, showCard, store])

      // Presence, return triggers, multi-tab coordination, and heartbeat.
      React.useEffect(() => {
        if (typeof window === 'undefined' || typeof document === 'undefined') return undefined
        let disposed = false

        const markSeen = () => {
          const nowMs = Date.now()
          store.setLastSeenAt(nowMs)
          store.setLastActivityAt(nowMs)
        }

        const resumeDeferred = () => {
          if (!deferredRef.current || cardOpenRef.current) return
          deferredRef.current = false
          const result = showCard()
          if (result === 'empty') markSeen()
          else if (result === 'deferred') deferredRef.current = true
        }

        const onVisibility = () => {
          if (document.visibilityState === 'hidden') {
            store.setLastSeenAt(Date.now())
          } else {
            heartbeatRef.current = Date.now()
            setNow(Date.now())
            if (deferredRef.current) resumeDeferred()
            else evaluateRef.current()
            if (cardOpenRef.current) setNow(Date.now())
          }
        }

        const onFocus = () => {
          if (deferredRef.current) resumeDeferred()
          else evaluateRef.current()
        }

        const onBlur = () => {
          store.setLastSeenAt(Date.now())
        }

        const onActivity = () => {
          const nowMs = Date.now()
          if (nowMs - lastActivityTickRef.current < 1000) return
          lastActivityTickRef.current = nowMs
          const storedLast = store.getLastSeenAt()
          if (storedLast === null) return
          const storedActivity = store.getLastActivityAt()
          const gap = nowMs - Math.max(storedLast, storedActivity === null ? 0 : storedActivity)
          store.setLastActivityAt(nowMs)
          if (cardOpenRef.current) {
            setNow(nowMs)
            return
          }
          const threshold = settingsRef.current.awayMinutes * 60000
          if (gap < threshold) return
          if (isEditableFocused()) {
            deferredRef.current = true
            return
          }
          const result = showCard()
          if (result === 'empty') markSeen()
        }

        const onFocusOut = () => {
          if (!deferredRef.current) return
          resumeDeferred()
        }

        document.addEventListener('visibilitychange', onVisibility)
        window.addEventListener('focus', onFocus)
        window.addEventListener('blur', onBlur)
        window.addEventListener('keydown', onActivity, { passive: true })
        window.addEventListener('pointerdown', onActivity, { passive: true })
        window.addEventListener('wheel', onActivity, { passive: true })
        document.addEventListener('focusout', onFocusOut, true)

        const timer = setInterval(() => {
          if (disposed) return
          const nowMs = Date.now()
          const last = heartbeatRef.current
          heartbeatRef.current = nowMs
          if (document.visibilityState === 'hidden') return
          if (cardOpenRef.current) setNow(nowMs)
          if (nowMs - last > HEARTBEAT_MS * 3) evaluateRef.current()
        }, HEARTBEAT_MS)

        let channel = null
        try {
          if (typeof BroadcastChannel === 'function') {
            channel = new BroadcastChannel(CHANNEL_NAME)
            channel.onmessage = event => {
              const message = event && event.data
              if (!message || message.type !== 'shown' || message.sessionId !== sessionId || message.tabId === TAB_ID) return
              if (Number.isFinite(message.seenSeq)) store.setSeenSeq(message.seenSeq)
              if (Number.isFinite(message.lastSeenAt)) store.setLastSeenAt(message.lastSeenAt)
              setHasShown(true)
              if (cardOpenRef.current) {
                cardOpenRef.current = false
                setCardOpen(false)
                setShownFilter(null)
              }
            }
            channelRef.current = channel
          }
        } catch {
          channel = null
          channelRef.current = null
        }

        return () => {
          disposed = true
          document.removeEventListener('visibilitychange', onVisibility)
          window.removeEventListener('focus', onFocus)
          window.removeEventListener('blur', onBlur)
          window.removeEventListener('keydown', onActivity)
          window.removeEventListener('pointerdown', onActivity)
          window.removeEventListener('wheel', onActivity)
          document.removeEventListener('focusout', onFocusOut, true)
          clearInterval(timer)
          try { if (channel) channel.close() } catch { /* ignore */ }
          channelRef.current = null
        }
      }, [sessionId, store, showCard])

      React.useEffect(() => () => {
        if (copyTimer.current !== null) clearTimeout(copyTimer.current)
      }, [])

      const copyText = text => {
        try {
          if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(text).then(() => {
              setCopyStatus('ok')
              if (copyTimer.current !== null) clearTimeout(copyTimer.current)
              copyTimer.current = setTimeout(() => setCopyStatus(null), 1600)
            }).catch(() => setCopyStatus('failed'))
          } else {
            setCopyStatus('failed')
          }
        } catch {
          setCopyStatus('failed')
        }
      }

      if (!view) return null
      if (!cardOpen && !(hasShown && settings.pendingLimit > 0 && pendingAll.length > 0)) return null

      if (!cardOpen) {
        return React.createElement(
          React.Fragment,
          null,
          React.createElement('style', null, CSS),
          React.createElement(
            'button',
            {
              type: 'button',
              className: 'rb-pill',
              'data-dsh-return-brief-chip': '',
              title: t('headline.title'),
              onClick: () => showCard({ force: true }),
            },
            React.createElement('span', { className: 'rb-dot', 'aria-hidden': 'true' }),
            t('chip.pending', { n: pendingAll.length }),
          ),
        )
      }

      if (settings.pendingLimit === 0 && settings.progressLimit === 0) return null

      const progressAll = shownFilter && !shownFilter.firstOpen && settings.progressLimit > 0
        ? collectProgress(view, {
            seenSeq: shownFilter.seenSeq,
            at: shownFilter.seenSeq === null ? shownFilter.at : null,
            ignoreTurnEndAnchor: false,
          })
        : []
      const pendingVisible = settings.pendingLimit > 0
      const progressVisible = settings.progressLimit > 0
      const pendingShown = pendingVisible
        ? pendingAll.slice(0, expanded.pending ? pendingAll.length : settings.pendingLimit)
        : []
      const progressShown = progressVisible
        ? progressAll.slice(0, expanded.progress ? progressAll.length : settings.progressLimit)
        : []
      if (pendingShown.length === 0 && progressShown.length === 0) return null

      const pendingFolded = pendingVisible ? Math.max(0, pendingAll.length - pendingShown.length) : 0
      const progressFolded = progressVisible ? Math.max(0, progressAll.length - progressShown.length) : 0

      const objective = goal && goal.goal && typeof goal.goal === 'object'
        && goal.goal.phase !== 'complete'
        && typeof goal.goal.objective === 'string' && goal.goal.objective !== ''
        ? clip(redact(goal.goal.objective), 80)
        : null
      const anchorText = objective
        ? t('task.goal', { text: objective })
        : (view.lastHuman && view.lastHuman.preview ? t('task.lastHuman', { text: redact(view.lastHuman.preview) }) : null)

      let headline
      if (shownFilter && shownFilter.hadLastSeen && Number.isFinite(shownFilter.leftMs)) {
        headline = t('headline.away', { t: durationText(shownFilter.leftMs, t) })
        if (pendingVisible) {
          headline += ` · ${pendingAll.length > 0 ? t('headline.pendingCount', { n: pendingAll.length }) : t('headline.noPending')}`
        }
      } else if (pendingVisible && pendingAll.length > 0) {
        headline = t('headline.pending', { n: pendingAll.length })
      } else {
        headline = t('headline.title')
      }

      const pendingDesc = pendingShown.map(item => describePending(item, t, now)).filter(Boolean)
      const progressDesc = progressShown.map(item => describeProgress(item, t, now)).filter(Boolean)

      const copyLines = [t('copy.header', { n: pendingAll.length })]
      if (anchorText) copyLines.push(anchorText)
      if (pendingDesc.length > 0) {
        copyLines.push('', t('copy.pending'))
        for (const item of pendingDesc) {
          copyLines.push(`- ${item.tag ? `[${item.tag}] ` : ''}${item.title}`)
          for (const line of item.meta) copyLines.push(`  ${line}`)
          if (item.options.length > 0) copyLines.push(`  ${t('question.options', { list: item.options.join(' / ') })}`)
          if (Number.isFinite(item.evidenceSeq)) copyLines.push(`  ${t('evidence.seq', { seq: item.evidenceSeq })}`)
        }
        if (pendingFolded > 0) copyLines.push(t('copy.foldPending', { n: pendingFolded }))
      }
      if (progressDesc.length > 0) {
        copyLines.push('', t('copy.progress'))
        for (const item of progressDesc) {
          copyLines.push(`- ${item.title}`)
          for (const line of item.meta) copyLines.push(`  ${line}`)
          if (Number.isFinite(item.evidenceSeq)) copyLines.push(`  ${t('evidence.seq', { seq: item.evidenceSeq })}`)
        }
        if (progressFolded > 0) copyLines.push(t('copy.foldProgress', { n: progressFolded }))
      }
      const copyBody = copyLines.join('\n')

      const copyLabel = copyStatus === 'ok'
        ? t('action.copied')
        : (copyStatus === 'failed' ? t('action.copyFailed') : t('action.copy'))

      const evidenceButton = (item) => {
        if (!Number.isFinite(item.evidenceSeq)) return null
        const preview = item.preview ? `${item.preview}\n` : ''
        return React.createElement(
          'button',
          {
            type: 'button',
            className: 'rb-link',
            title: `${preview}${t('evidence.seq', { seq: item.evidenceSeq })}`,
            onClick: () => copyText(t('evidence.copyLabel', { seq: item.evidenceSeq, title: item.title })),
          },
          t('action.evidence'),
        )
      }

      const renderItem = item => {
        const actions = []
        if (item.callId && questionPanels && typeof questionPanels.reveal === 'function') {
          actions.push(React.createElement(
            'button',
            {
              key: 'locate',
              type: 'button',
              className: 'rb-link',
              onClick: () => {
                try {
                  if (!questionPanels.reveal(sessionId, item.callId)) copyText(t('evidence.seq', { seq: item.evidenceSeq || '' }))
                } catch {
                  /* reveal is best effort */
                }
              },
            },
            t('action.locate'),
          ))
        }
        const evidence = evidenceButton(item)
        const meta = item.meta.map((line, index) => React.createElement('div', { key: `m${index}`, className: 'rb-meta' }, line))
        const options = item.options && item.options.length > 0
          ? React.createElement('div', { className: 'rb-options' }, t('question.options', { list: item.options.join(' / ') }))
          : null
        return React.createElement(
          'div',
          { key: item.key, className: 'rb-item', 'data-kind': item.kind || '' },
          React.createElement(
            'div',
            { className: 'rb-item-title' },
            item.tag ? React.createElement('span', { className: 'rb-tag' }, item.tag) : null,
            React.createElement('span', null, item.title),
            ...actions,
            evidence,
          ),
          ...meta,
          options,
        )
      }

      const head = React.createElement(
        'div',
        { className: 'rb-head' },
        React.createElement('div', { className: 'rb-title', 'aria-live': 'polite' }, headline),
        React.createElement(
          'div',
          { className: 'rb-actions' },
          React.createElement('button', {
            type: 'button',
            className: 'rb-btn',
            onClick: () => copyText(copyBody),
          }, copyLabel),
          pluginNav && typeof pluginNav.openBundle === 'function'
            ? React.createElement('button', {
                type: 'button',
                className: 'rb-btn',
                onClick: () => {
                  try { pluginNav.openBundle(PKG) } catch { /* navigation is best effort */ }
                },
              }, t('action.settings'))
            : null,
          React.createElement('button', {
            type: 'button',
            className: 'rb-btn',
            'aria-label': t('action.close'),
            onClick: () => {
              cardOpenRef.current = false
              setCardOpen(false)
              setShownFilter(null)
              store.setDismissedSeq(viewRef.current ? viewRef.current.headSeq : 0)
            },
          }, t('action.close')),
        ),
      )

      const pendingSection = pendingDesc.length > 0
        ? React.createElement(
            'div',
            { className: 'rb-section' },
            React.createElement('div', { className: 'rb-section-title' }, t('section.pending')),
            ...pendingDesc.map(renderItem),
            pendingFolded > 0
              ? React.createElement('button', {
                  type: 'button',
                  className: 'rb-fold',
                  onClick: () => setExpanded(previous => ({ ...previous, pending: true })),
                }, t('fold.more', { n: pendingFolded }))
              : (expanded.pending && pendingAll.length > settings.pendingLimit
                  ? React.createElement('button', {
                      type: 'button',
                      className: 'rb-fold',
                      onClick: () => setExpanded(previous => ({ ...previous, pending: false })),
                    }, t('fold.less'))
                  : null),
          )
        : null

      const progressSection = progressDesc.length > 0
        ? React.createElement(
            'div',
            { className: 'rb-section' },
            React.createElement('div', { className: 'rb-section-title' }, t('section.progress')),
            ...progressDesc.map(renderItem),
            progressFolded > 0
              ? React.createElement('button', {
                  type: 'button',
                  className: 'rb-fold',
                  onClick: () => setExpanded(previous => ({ ...previous, progress: true })),
                }, t('fold.more', { n: progressFolded }))
              : (expanded.progress && progressAll.length > settings.progressLimit
                  ? React.createElement('button', {
                      type: 'button',
                      className: 'rb-fold',
                      onClick: () => setExpanded(previous => ({ ...previous, progress: false })),
                    }, t('fold.less'))
                  : null),
          )
        : null

      return React.createElement(
        React.Fragment,
        null,
        React.createElement('style', null, CSS),
        React.createElement(
          'div',
          {
            className: 'rb-card',
            'data-dsh-return-brief': '',
            role: 'group',
            'aria-label': pendingAll.length > 0
              ? t('a11y.summary', { n: pendingAll.length })
              : t('a11y.summaryNone'),
          },
          head,
          anchorText
            ? React.createElement('div', { className: 'rb-anchor', title: anchorText }, anchorText)
            : null,
          pendingSection,
          progressSection,
        ),
      )
    }

    // ---------------------------------------------------------------------
    // Settings page (Plugins → row → Configure)
    // ---------------------------------------------------------------------

    const SETTING_FIELDS = [
      { key: 'awayMinutes', fallback: DEFAULTS.awayMinutes, label: 'settings.away.label', help: 'settings.away.help', unit: 'settings.awayUnit' },
      { key: 'pendingLimit', fallback: DEFAULTS.pendingLimit, label: 'settings.pending.label', help: 'settings.pending.help', unit: 'settings.pendingUnit' },
      { key: 'progressLimit', fallback: DEFAULTS.progressLimit, label: 'settings.progress.label', help: 'settings.progress.help', unit: 'settings.progressUnit' },
    ]

    function draftFrom(value) {
      const source = isObject(value) ? value : {}
      const draft = {}
      for (const field of SETTING_FIELDS) {
        const current = source[field.key]
        draft[field.key] = String(Number.isInteger(current) && current >= 0 ? current : field.fallback)
      }
      return draft
    }

    function parseDraft(draft) {
      const values = {}
      const errors = {}
      for (const field of SETTING_FIELDS) {
        const raw = String(draft[field.key] ?? '').trim()
        const value = Number(raw)
        if (raw === '' || !Number.isInteger(value) || value < 0) errors[field.key] = true
        else values[field.key] = value
      }
      return { values, errors }
    }

    function SettingsPage(props) {
      const t = makeT(props && props.t)
      if (!props || props.view === 'summary') return t('settings.summary')
      if (props.view !== 'page') return null
      return React.createElement(SettingsForm, { ...props, t })
    }

    function SettingsForm(props) {
      const t = props.t
      const form = props.form
      const accepted = form && form.state ? form.state : undefined
      const [draft, setDraft] = React.useState(() => draftFrom(accepted && accepted.value))
      const [errors, setErrors] = React.useState({})
      const [message, setMessage] = React.useState(null)
      const [saving, setSaving] = React.useState(false)
      const [dirty, setDirty] = React.useState(false)

      if (!form || !accepted) {
        return React.createElement(
          React.Fragment,
          null,
          React.createElement('style', null, CSS),
          React.createElement('div', { className: 'rb-settings' }, React.createElement('div', { className: 'rb-note' }, t('settings.unavailable'))),
        )
      }

      const writable = accepted.writable !== false
      const parsed = parseDraft(draft)
      const valid = Object.keys(parsed.errors).length === 0

      const update = (key, value) => {
        setDraft(previous => ({ ...previous, [key]: value }))
        setDirty(true)
        setErrors(previous => {
          if (!previous[key]) return previous
          const next = { ...previous }
          delete next[key]
          return next
        })
        setMessage(null)
      }

      const save = async () => {
        const result = parseDraft(draft)
        if (Object.keys(result.errors).length > 0) {
          setErrors(result.errors)
          return
        }
        setSaving(true)
        setMessage(null)
        try {
          const ops = SETTING_FIELDS.map(field => ({ op: 'set', path: [field.key], value: result.values[field.key] }))
          const ok = await form.mutate(ops, accepted.revision)
          if (ok === true) {
            setDraft(draftFrom(result.values))
            setDirty(false)
            setMessage({ kind: 'ok', text: t('settings.saved') })
          } else {
            setMessage({ kind: 'error', text: t('settings.refused') })
          }
        } catch {
          setMessage({ kind: 'error', text: t('settings.failed') })
        } finally {
          setSaving(false)
        }
      }

      const reset = async () => {
        setSaving(true)
        setMessage(null)
        try {
          const ops = SETTING_FIELDS.map(field => ({ op: 'unset', path: [field.key] }))
          const ok = await form.mutate(ops, accepted.revision)
          if (ok === true) {
            setDraft(draftFrom(undefined))
            setErrors({})
            setDirty(false)
            setMessage({ kind: 'ok', text: t('settings.savedReset') })
          } else {
            setMessage({ kind: 'error', text: t('settings.refused') })
          }
        } catch {
          setMessage({ kind: 'error', text: t('settings.failed') })
        } finally {
          setSaving(false)
        }
      }

      const preview = valid
        ? (parsed.values.pendingLimit === 0 && parsed.values.progressLimit === 0
            ? t('settings.disabled')
            : t('settings.preview', {
                away: parsed.values.awayMinutes,
                pending: parsed.values.pendingLimit,
                progress: parsed.values.progressLimit,
              }))
        : ''

      const rows = SETTING_FIELDS.map(field => React.createElement(
        'div',
        { key: field.key, className: 'rb-row' },
        React.createElement('label', { className: 'rb-label', htmlFor: `rb-setting-${field.key}` }, t(field.label)),
        React.createElement(
          'div',
          { className: 'rb-field' },
          React.createElement('input', {
            id: `rb-setting-${field.key}`,
            className: 'rb-input',
            type: 'number',
            inputMode: 'numeric',
            min: 0,
            step: 1,
            value: draft[field.key],
            disabled: !writable || saving,
            'aria-invalid': errors[field.key] ? 'true' : undefined,
            onChange: event => update(field.key, event && event.target ? event.target.value : ''),
          }),
          React.createElement('span', { className: 'rb-unit' }, t(field.unit)),
        ),
        React.createElement('div', { className: 'rb-help' }, t(field.help)),
        errors[field.key]
          ? React.createElement('div', { className: 'rb-error' }, t('settings.invalid'))
          : null,
      ))

      return React.createElement(
        React.Fragment,
        null,
        React.createElement('style', null, CSS),
        React.createElement(
          'div',
          { className: 'rb-settings', 'data-dsh-return-brief-settings': '' },
          ...rows,
          preview ? React.createElement('div', { className: 'rb-note' }, preview) : null,
          writable ? null : React.createElement('div', { className: 'rb-note' }, t('settings.readonly')),
          React.createElement(
            'div',
            { className: 'rb-form-actions' },
            React.createElement('button', {
              type: 'button',
              className: 'rb-primary',
              disabled: saving || !writable,
              onClick: () => { void save() },
            }, saving ? t('settings.saving') : t('settings.save')),
            React.createElement('button', {
              type: 'button',
              className: 'rb-btn',
              disabled: saving || !writable,
              onClick: () => { void reset() },
            }, t('settings.reset')),
            dirty ? React.createElement('span', { className: 'rb-message' }, t('settings.unsaved')) : null,
            message ? React.createElement('span', { className: 'rb-message', role: 'status' }, message.text) : null,
          ),
        ),
      )
    }

    // ---------------------------------------------------------------------
    // Plugin wiring
    // ---------------------------------------------------------------------

    const FALLBACK_SETTINGS_SNAPSHOT = { status: 'unavailable', value: DEFAULTS }

    function createSettingsStore() {
      let form = null
      let unsubscribeForm = null
      const listeners = new Set()
      const notify = () => {
        for (const listener of Array.from(listeners)) {
          try { listener() } catch { /* one listener must not strand the rest */ }
        }
      }
      const bind = next => {
        if (unsubscribeForm) {
          try { unsubscribeForm() } catch { /* ignore */ }
          unsubscribeForm = null
        }
        form = next && typeof next.getSnapshot === 'function' && typeof next.subscribe === 'function' ? next : null
        if (form) {
          try {
            unsubscribeForm = form.subscribe(notify)
          } catch {
            form = null
            unsubscribeForm = null
          }
        }
        notify()
      }
      return {
        bind,
        getSnapshot: () => {
          if (!form) return FALLBACK_SETTINGS_SNAPSHOT
          try { return form.getSnapshot() } catch { return FALLBACK_SETTINGS_SNAPSHOT }
        },
        subscribe: listener => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
      }
    }

    exports.inject = ['slots', 'locale']

    exports.apply = (ctx) => {
      try {
        if (!React) return () => {}
        if (ctx.locale && typeof ctx.locale.register === 'function') {
          const registerLocale = () => ctx.locale.register(NS, LOCALES)
          if (typeof ctx.effect === 'function') ctx.effect(registerLocale, 'return-brief: locale dictionary')
          else registerLocale()
        }

        // `configForms` may still be mounting when this module's apply runs on
        // a cold page reload. Bind lazily when the service arrives; until then
        // the card uses the documented defaults (10 / 3 / 3).
        const settingsStore = createSettingsStore()
        if (typeof ctx.inject === 'function') {
          ctx.inject(['configForms'], (scope) => {
            const attach = () => {
              try {
                settingsStore.bind(scope.configForms && typeof scope.configForms.get === 'function'
                  ? scope.configForms.get(ROW_ID)
                  : null)
              } catch {
                settingsStore.bind(null)
              }
            }
            if (typeof scope.effect === 'function') scope.effect(() => {
              attach()
              return () => settingsStore.bind(null)
            }, 'return-brief: settings binding')
            else attach()
          })
        } else {
          let configForms
          try { configForms = typeof ctx.get === 'function' ? ctx.get('configForms') : undefined } catch { configForms = undefined }
          try {
            settingsStore.bind(configForms && typeof configForms.get === 'function' ? configForms.get(ROW_ID) : null)
          } catch {
            settingsStore.bind(null)
          }
        }

        const getPluginNav = () => {
          try { return typeof ctx.get === 'function' ? ctx.get('pluginNavigation') : undefined } catch { return undefined }
        }
        const getQuestionPanels = () => {
          try { return typeof ctx.get === 'function' ? ctx.get('userQuestionPanels') : undefined } catch { return undefined }
        }

        if (ctx.slots && typeof ctx.slots.inject === 'function') {
          const Card = createReturnBriefSlot(settingsStore, getPluginNav, getQuestionPanels)
          ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
            name: 'conversation.input.dock',
            id: 'return-brief',
            order: 10,
            locale: NS,
          }, Card))

          ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
            name: 'plugins.row.config',
            key: `${PKG}#${ROW_ID}`,
            locale: NS,
          }, SettingsPage))
        }
        return () => {}
      } catch (error) {
        try {
          if (typeof console !== 'undefined' && console && typeof console.warn === 'function') {
            console.warn('[dsh-return-brief] apply failed:', error)
          }
        } catch {
          /* logging must never throw */
        }
        return () => {}
      }
    }

    exports.__test = {
      LOCALES,
      CSS,
      buildPending,
      collectProgress,
      normalizeSettings,
      redact,
      durationText,
      interpolate,
      makeT,
      describePending,
      describeProgress,
      draftFrom,
      parseDraft,
      SETTING_FIELDS,
    }

    return module.exports
  },
})
