export function checkMaterials(m) {
  if (m?.batch !== 'CAL15-55ad886adc' || m.criteria !== 'v1.1' ||
      m.cases.length !== 15 || !m.cases.every((c,i) =>
      c.id === 'C' + String(i + 1).padStart(2,'0') && c.title && typeof c.abstract === 'string') ||
      m.reasons.length !== 15 || new Set(m.reasons).size !== 15 || !m.rules.length)
    throw Error('Unknown batch')
  return m
}

export function checkState(next, m, prior) {
  const verify = (rows,trial=false) => {
    if (!Array.isArray(rows) || rows.some(d =>
      (trial ? d.case_id!=='T01' : !m.cases.some(c=>c.id === d.case_id)) ||
      !['Advance','Unclear','Exclude'].includes(d.choice) ||
      (d.choice === 'Exclude' ? !m.reasons.includes(d.reason) : d.reason !== null) ||
      !Number.isInteger(d.revision) || d.revision < 1 || !Date.parse(d.saved_at)))
      throw Error('Invalid record')
  }
  function validSheet(s) {
    verify(s.decisions)
    if (![1,2].includes(s.slot) || s.decisions.length !== new Set(s.decisions.map(d=>d.case_id)).size ||
        (s.submitted_at && (!Date.parse(s.submitted_at) || s.decisions.length !== m.cases.length)))
      throw Error('Invalid sheet')
  }
  validSheet(next)
  verify(next.history)
  if(next.save_check) verify([next.save_check],true)
  if (prior && prior.slot !== next.slot) throw Error('Reviewer changed')
  if (!!next.peer !== next.both_submitted) throw Error('Inconsistent submission')
  if (next.peer) {
    validSheet(next.peer)
    if (!next.submitted_at || !next.peer.submitted_at || next.peer.slot === next.slot)
      throw Error('Unconfirmed submission')
  }
  return next
}

export function revisions(sheet) {
  return Object.fromEntries(sheet.decisions.map(d=>[d.case_id,d.revision]))
}

export function classify(a,b) {
  if ((a.choice === 'Exclude') !== (b.choice === 'Exclude')) return 'Different outcome'
  if (a.choice !== b.choice) return 'Both retain'
  if (a.reason !== b.reason) return 'Different reason'
  return 'Match'
}
