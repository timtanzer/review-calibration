export function checkMaterials(m) {
  const updated = ['v1.3','v1.4','v1.5'].includes(m?.criteria)
  const adherence = m?.criteria === 'v1.5'
  const count = adherence ? 17 : updated ? 16 : 15
  if (m?.batch !== 'CAL15-55ad886adc' || (!updated && m.criteria !== 'v1.2') ||
      (m.guide && m.guide.criteria !== m.criteria) ||
      m.reasons.includes('E12 Selected population characteristics only') !== updated ||
      m.reasons.includes('E13 Medication-taking behaviour only') !== adherence ||
      m.cases.length !== 15 || !m.cases.every((c,i) =>
      c.id === 'C' + String(i + 1).padStart(2,'0') && c.title && typeof c.abstract === 'string') ||
      m.reasons.length !== count || new Set(m.reasons).size !== count || !m.rules.length)
    throw Error('Unknown batch')
  return m
}

export function checkState(next, m, prior) {
  const versions = ['v1.2','v1.3','v1.4','v1.5']
  const validVersions = versions.slice(0,versions.indexOf(m.criteria)+1)
  const verify = (rows,trial=false) => {
    if (!Array.isArray(rows) || rows.some(d =>
      (trial ? d.case_id!=='T01' : !m.cases.some(c=>c.id === d.case_id)) ||
      (m.criteria !== 'v1.2' && !validVersions.includes(d.criteria)) ||
      (d.criteria !== 'v1.5' && d.reason?.startsWith('E13 ')) ||
      (d.criteria === 'v1.2' && d.reason?.startsWith('E12 ')) ||
      !['Retain','Exclude'].includes(d.choice) ||
      (d.choice === 'Exclude' ? !m.reasons.includes(d.reason) : d.reason !== null) ||
      !Number.isInteger(d.revision) || d.revision < 1 || !Date.parse(d.saved_at)))
      throw Error('Invalid record')
  }
  function validSheet(s) {
    verify(s.decisions)
    if (![1,2,3,4].includes(s.slot) || s.decisions.length !== new Set(s.decisions.map(d=>d.case_id)).size ||
        (s.submitted_at && (!Date.parse(s.submitted_at) || s.decisions.length !== m.cases.length)))
      throw Error('Invalid sheet')
  }
  validSheet(next)
  verify(next.history)
  if(next.save_check) verify([next.save_check],true)
  if (prior && prior.slot !== next.slot) throw Error('Reviewer changed')
  // During a rolling deployment, never display comparisons from the legacy pair.
  if (!Object.hasOwn(next, 'team_size') && !Object.hasOwn(next, 'peers')) {
    if (!!next.peer !== next.both_submitted || next.slot>2) throw Error('Unexpected version')
    if (next.peer) {
      validSheet(next.peer)
      if (!next.submitted_at || !next.peer.submitted_at || next.peer.slot===next.slot) throw Error('Invalid comparison')
    }
    return next
  }
  const {team_size:size, all_submitted:ready, peers}=next
  if (![null,3,4].includes(size) || (size && next.slot>size) || typeof ready!=='boolean' ||
      !Array.isArray(peers) || next.peer || next.both_submitted ||
      (prior?.team_size && prior.team_size!==size) || (prior?.all_submitted && !ready))
    throw Error('Invalid team')
  if (!ready) {
    if (peers.length) throw Error('Unexpected comparison')
    return next
  }
  if (!size || !next.submitted_at || peers.length!==size-1) throw Error('Incomplete team')
  const slots=new Set([next.slot])
  for (const peer of peers) {
    validSheet(peer)
    if (!peer.submitted_at || peer.slot>size || slots.has(peer.slot) ||
        Object.keys(peer).some(k=>!['slot','submitted_at','decisions'].includes(k)))
      throw Error('Invalid comparison')
    slots.add(peer.slot)
  }
  return next
}

export function classifyTeam(decision, others) {
  const checks=others.map(other=>classify(decision,other))
  if (checks.includes('Different outcome')) return 'Different outcome'
  return checks.includes('Different reason')?'Different reason':'Match'
}

export function revisions(sheet) {
  return Object.fromEntries(sheet.decisions.map(d=>[d.case_id,d.revision]))
}

export function classify(a,b) {
  if ((a.choice === 'Exclude') !== (b.choice === 'Exclude')) return 'Different outcome'
  if (a.reason !== b.reason) return 'Different reason'
  return 'Match'
}
