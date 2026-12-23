const phase = 'calibration'

function exportReason(reason, title) {
  if (!reason?.startsWith('E5 ')) return reason
  const topic = Array.from(title.replace(/\s+/g, ' ').replace(/\bE(\d+)\b/gi, 'E $1').trim())
  return reason + ' (' + topic.slice(0, 120).join('') + (topic.length > 120 ? '…' : '') + ')'
}

function quote(value) {
  let text = String(value)
  if (/^\s*[=+@-]/.test(text)) text = "'" + text
  return '"' + text.replace(/"/g, '""') + '"'
}

// Keep the original column order and JSON fields. Use the reviewer slot so a
// web export cannot silently replace a named reviewer's offline draft.
export function exportSheet(state, format, materials) {
  const { cases, batch } = materials
  if (!state || ![1, 2, 3, 4].includes(state.slot)) throw new Error('No reviewer selected.')
  const versions = [...new Set(state.decisions.map(d => d.criteria || materials.criteria))]
  const criteria = versions.length > 1 ? 'mixed' : (versions[0] || materials.criteria)
  const reviewer = 'Reviewer ' + state.slot
  const submitted = state.submitted_at || null
  const entries = {}
  const current = new Map(state.decisions.map(d => [d.case_id, d]))
  const rows = [['batch', 'reviewer', 'phase', 'criteria', 'position', 'record', 'decision',
    'reason', 'note', 'changed_utc', 'complete', 'revision', 'submitted_utc']]

  cases.forEach(({ id, title }, index) => {
    const d = current.get(id)
    const decision = d?.choice || ''
    const reason = decision === 'Exclude' ? exportReason(d.reason, title) : ''
    const at = d?.saved_at || ''
    const revision = d?.revision || 0
    if (d) entries[id] = { decision, reason, note: '', at, revision, criteria: d.criteria || materials.criteria }
    rows.push([batch, reviewer, phase, d?.criteria || materials.criteria, index + 1, id, decision,
      reason, '', at, d ? 'yes' : 'no', revision, submitted || ''])
  })

  if (format === 'csv') return '\uFEFF' + rows.map(row => row.map(quote).join(',')).join('\r\n')
  if (format !== 'json') throw new Error('Select JSON or CSV.')

  // Include only the signed-in reviewer's own ledger. Preserve raw reasons.
  const history = (state.history || []).map(({ case_id, choice, reason, revision, saved_at, criteria: version }) =>
    ({ case_id, choice, reason, revision, saved_at, criteria: version || materials.criteria }))
  const firstOpen = cases.findIndex(({ id }) => !current.has(id))
  return JSON.stringify({
    schema: 'adhd-calibration-v1', batch, reviewer, phase, criteria,
    started: '', saved: new Date().toISOString(), submitted_at: submitted,
    position: firstOpen < 0 ? cases.length : firstOpen + 1,
    completed: Object.keys(entries).length, total: cases.length, entries, history
  }, null, 2)
}
