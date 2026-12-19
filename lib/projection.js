/**
 * The `returnBrief` session projection definition.
 *
 * The registry only needs `parse` on the state and view schemas at runtime.
 * The state validator rejects an obviously corrupt persisted checkpoint so the
 * registry can discard it instead of seeding a broken fold.
 */

import { applyEvent, initialState, viewOf } from './core.js'

const ARRAY_FIELDS = ['approvals', 'approvalOutcomes', 'openCalls', 'askCalls', 'files', 'commands']

function parseState(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('returnBrief state must be an object')
  }
  for (const field of ARRAY_FIELDS) {
    if (!Array.isArray(value[field])) {
      throw new TypeError(`returnBrief state.${field} must be an array`)
    }
  }
  if (!Number.isInteger(value.headSeq) || value.headSeq < 0) {
    throw new TypeError('returnBrief state.headSeq must be a non-negative integer')
  }
  if (typeof value.turnOpen !== 'boolean') {
    throw new TypeError('returnBrief state.turnOpen must be a boolean')
  }
  return value
}

const stateSchema = { parse: parseState }
const viewSchema = { parse: value => value }

/** Registered on `ctx.sessionProjections`. */
export const returnBriefProjectionDefinition = {
  key: 'returnBrief',
  // Bump when fields or fold semantics change: 2 hashes command keys and
  // redacts quoted text at fold time; older checkpoints must refold.
  stateVersion: 2,
  stateSchema,
  init: () => initialState(),
  apply: applyEvent,
  wire: {
    viewSchema,
    view: viewOf,
    summary: false,
  },
}
