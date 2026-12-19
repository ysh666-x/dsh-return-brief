/**
 * dsh-return-brief · host half.
 *
 * Registers the `returnBrief` session projection and an optional `/brief`
 * human command. Both are deterministic; this plugin makes no model calls.
 */

import Schema from '@deepseek-ai/schemastery'
import { returnBriefProjectionDefinition } from './projection.js'
import { formatBriefText, normalizeSettings, viewOf } from './core.js'

export const name = 'return-brief'
export const inject = ['sessionProjections']

export const Config = Schema.object({
  awayMinutes: Schema.number().step(1).min(0).default(10).volatile(),
  pendingLimit: Schema.number().step(1).min(0).default(3).volatile(),
  progressLimit: Schema.number().step(1).min(0).default(3).volatile(),
})

function readField(field, fallback) {
  if (field !== null && typeof field === 'object' && typeof field.get === 'function') {
    const value = field.get()
    return value === undefined ? fallback : value
  }
  return field === undefined ? fallback : field
}

export async function apply(ctx, config) {
  const projection = await ctx.sessionProjections.register(returnBriefProjectionDefinition)

  ctx.inject(['commands'], (scope) => {
    scope.effect(() => scope.commands.register({
      name: 'brief',
      description: 'Show the return brief: pending decisions, progress, and stalls · 显示回来简报',
      recordInput: false,
      handler: (invocation) => {
        try {
          const agent = invocation && invocation.agent
          const session = agent && agent.session
          if (!session) return { kind: 'error', text: '没有活动会话。' }

          const view = viewOf(projection.stateOf(session))
          let userQuestions
          let goal
          for (const key of ['userQuestions', 'goal']) {
            try {
              const snapshot = ctx.sessionProjections.snapshot(session, [key])
              const value = snapshot && snapshot.values ? snapshot.values[key] : undefined
              if (key === 'userQuestions') userQuestions = value
              else goal = value
            } catch {
              // Optional projections may be absent in a reduced composition.
            }
          }

          const settings = normalizeSettings({
            awayMinutes: readField(config && config.awayMinutes, 10),
            pendingLimit: readField(config && config.pendingLimit, 3),
            progressLimit: readField(config && config.progressLimit, 3),
          })
          const text = formatBriefText(view, userQuestions, goal, settings, Date.now())
          return { kind: 'success', text }
        } catch (error) {
          try {
            if (ctx.logger && typeof ctx.logger.warn === 'function') {
              ctx.logger.warn('return-brief: /brief failed', error)
            }
          } catch {
            // Logging must not replace the failure path.
          }
          return { kind: 'error', text: '生成回来简报失败。' }
        }
      },
    }))
  })
}
