// Coordinator-only follow-up. The server independently verifies permissions, gates, and each preview.
import {readIDs,readPool,ReleaseError,auditLog,isID} from './release-files.js?v=12'
const $=id=>document.getElementById(id)
const num=n=>n.toLocaleString('en-AU')
const edition='AV11-20261223-15124-01'
const titles={fulltext:'Full-text screening',remainder:'Remaining records',audit:'Exclusion audit',targeted:'Targeted check',escalation:'Check all remaining'}
const outcomeText={pass:'Passed',fail:'Failed',inconclusive:'Inconclusive'}
const valid=n=>Number.isSafeInteger(n)&&n>=0
const hash=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s)
const verify=ok=>{if(!ok) throw Error('Unexpected release response')}
const need=(ok,message)=>{if(!ok) throw new ReleaseError(message)}
const people=slots=>slots.map(n=>'Reviewer '+n).join(' and ')
const validSlots=(slots,n)=>Array.isArray(slots)&&slots.every(i=>[1,2,3,4].includes(i)&&i<=n)&&new Set(slots).size===slots.length
const helpers=[2,3,4]
const splitCounts=(slots,total=12124)=>{
  const n=slots.length-1
  return slots.map((_,i)=>i===0?12124:Math.floor(total/n)+(i<=total%n?1:0))
}
const validAllocation=e=>{
  if(e.kind!=='remainder') return true
  const {reviewers:r,counts,outcome}=e
  if(e.count!==12124||r[0]!==1||r.length<2||!Object.hasOwn(outcomeText,outcome)||
    !r.every((v,i)=>!i||v>r[i-1])) return false
  if(!Array.isArray(counts)||counts.length!==r.length||!counts.every(x=>valid(x)&&x>0)) return false
  const peers=counts.slice(1).reduce((a,b)=>a+b,0)
  return peers<=12124&&(outcome==='pass'||peers===12124)&&
    splitCounts(r,peers).every((v,i)=>counts[i]===v)
}
const allocationText=(slots,counts)=>slots.map((s,i)=>'Reviewer '+s+' · '+num(counts[i])+' records')
const showAllocation=e=>e.kind==='remainder'
const draftFile=id=>$(id)?.files?.[0]
const readFile=async file=>{
  need(file&&file.size>0&&file.size<=32*1024*1024,'Choose a non-empty CSV file up to 32 MB.')
  try{return await file.arrayBuffer()}catch{throw new ReleaseError('Unable to read the file. Select the saved file again.')}
}
export function checkReleaseState(d){
  verify(d&&d.edition===edition&&valid(d.version)&&[null,4].includes(d.team_size)&&[d.opened,d.independent_done,d.remainder_done].every(v=>typeof v==='boolean')&&
    [d.fulltext_open,d.audit_open,d.remaining].every(valid)&&(d.validation_missing===null||valid(d.validation_missing))&&
    (d.remainder===null||Object.hasOwn(outcomeText,d.remainder))&&
    (d.audit_size===null?d.pool_size===null:valid(d.pool_size)&&d.audit_size===Math.min(300,d.pool_size))&&
    Array.isArray(d.history)&&d.history.every(e=>e&&Object.hasOwn(titles,e.kind)&&validSlots(e.reviewers,d.team_size)&&
      valid(e.submitted)&&valid(e.count)&&Date.parse(e.at)&&hash(e.digest)&&validAllocation(e)))
  return d
}
export function checkPreview(p,q,s){
  const expected=q.kind==='remainder'?12124:q.kind==='escalation'?s.remaining:q.kind==='audit'?Math.min(300,q.ids.length):q.ids.length
  verify(p?.kind===q.kind&&hash(p.digest)&&p.count===expected&&validSlots(p.reviewers,s.team_size)&&validAllocation(p)&&
    (q.kind!=='remainder'||q.outcome!=='pass'||(
      Array.isArray(q.human_ids)&&q.human_ids.length===p.counts.slice(1).reduce((a,b)=>a+b,0)))&&
    p.reviewers.join()===q.reviewers.join()&&(p.outcome??null)===(q.outcome??null)&&
    (q.kind!=='audit'||p.pool_size===q.ids.length)&&(p.source_sha256??null)===(q.source_sha256??null))
  return p
}
export function releaseManager({main,modal,html:h,button,dialog,stamp,jump,request,setBusy,route,slot,isBusy}){
  let state,kind,proposal
  const call=p=>request('review_release',{p})
  const btn=(a,t,c='plain',extras='')=>button('phase:'+a,t,c,extras)
  const clear=()=>{state=kind=proposal=null
    if(!modal.open) modal.replaceChildren()}
  const missing=()=>state.validation_missing||0
  const dual=()=>state.remainder&&state.remainder!=='pass'
  const ready=k=>({
    fulltext:state.independent_done,
    remainder:state.independent_done&&!state.remainder&&!state.fulltext_open&&!missing(),
    audit:state.remainder==='pass'&&state.remainder_done&&state.audit_size===null,
    targeted:state.audit_size>0&&state.remaining>0,
    escalation:state.audit_size>0&&state.remaining>0
  })[k]
  function notice(text,bad=false){
    const target=$('phaseMessage')
    target.className=bad?'warning':'studyNote'
    target.setAttribute('role',bad?'alert':'status')
    target.textContent=text
    target.scrollIntoView({block:'nearest'})
  }
  function card(title,status,explain,actions){
    return '<section class="batch"><div class="batchTitle"><h2>'+h(title)+'</h2><span class="small">'+h(status)+'</span></div><p>'+h(explain)+'</p>'+
      (actions?'<div class="actions">'+actions+'</div>':'')+'</section>'
  }
  const option=(k,title)=>btn(k,title,ready(k)?'primary':'plain',ready(k)?'':'disabled')
  function history(){
    if(!state.history.length) return ''
    const rows=state.history.slice().reverse().map(e=>{
      const label=e.kind==='fulltext'?'Full text '+String(e.queue).split('-').pop():titles[e.kind]
      const progress=e.count===0?'Empty pool':e.submitted===e.reviewers.length?'Submitted':e.submitted+' of '+e.reviewers.length+' submitted'
      const assignments=showAllocation(e)?allocationText(e.reviewers,e.counts??splitCounts(e.reviewers)).map(t=>'<small>'+h(t)+'</small>').join(''):''
      return '<li><div><strong>'+h(label)+(e.outcome?' · '+h(outcomeText[e.outcome]):'')+'</strong><small>'+h(stamp(e.at))+
        (e.count&&!assignments?' · '+h(people(e.reviewers)):'')+'</small>'+assignments+'</div><div><strong>'+num(e.count)+' '+(e.count===1?'record':'records')+'</strong><small>'+progress+'</small></div></li>'
    }).join('')
    return '<section class="batch history"><div class="batchTitle"><h2>Release history</h2>'+btn('log','Download history','link')+'</div>'+
      '<ul>'+rows+'</ul>'+(state.audit_size!==null?'<div class="actions">'+btn('manifest','Download audit record')+btn('csv','Download audit log')+'</div><p class="small">Keep the draw and log private. They link audit positions to original records.</p>':'')+'</section>'
  }
  function render(note=''){
    kind=proposal=null
    const d=state
    const start=!d.opened?'Confirm the team and release validation in Manage reviewers.':
      !d.independent_done?'Wait for all validation blocks and both repeat assessments to be submitted before releasing full texts.':
      'Check each batch before you confirm. A release permanently assigns the records to the selected reviewers.'
    const left='12,124'
    const waiting=d.independent_done?(missing()?num(missing())+(missing()===1?' human referral still needs':' human referrals still need')+' a full-text assignment.':
      d.fulltext_open?'Wait until both reviewers submit every validation full-text batch.':
      'Record the agreed validation outcome after all referrals, model results, and safety checks have been assessed.'):
      'Complete validation and the full-text assessments first.'
    const extra=d.audit_size!==null&&d.audit_size>0
    main.innerHTML='<section class="workdesk teamDesk releaseDesk"><div class="topline"><span class="eyebrow">Coordinator</span>'+btn('refresh','Refresh','link')+
      '</div><h1>Manage releases</h1><p class="lead">'+h(start)+'</p><div class="workspaceLinks">'+
      button('manage','Manage reviewers',d.opened?'link':'primary')+button('study','View team progress','plain')+'</div><div id="phaseMessage"></div>'+
      card(titles.fulltext,d.independent_done?(d.fulltext_open?d.fulltext_open+(d.fulltext_open===1?' batch':' batches')+' in progress':'Available'):'Waiting',
        'Assign reports to two independent reviewers. You can add further batches as new referrals arise.',option('fulltext','Choose records'))+
      card(titles.remainder,d.remainder?(d.remainder_done?'Submitted':'Released'):ready('remainder')?'Ready':'Waiting',
        d.remainder?'Validation result · '+outcomeText[d.remainder]+'. '+(dual()?'Each of the '+left+' records has two independent human reviewers.':left+' records assigned to the lead reviewer. See Release history for second human assessments.'):waiting,
        !d.remainder?option('remainder','Record outcome'):'')+
      card(titles.audit,dual()?'Not required':d.audit_size!==null?(extra?'Released':'Empty pool'):ready('audit')?'Ready':'Waiting',
        dual()?'The joint exclusion audit does not apply when two people independently screen each record.':
        d.audit_size!==null?num(d.audit_size)+' of '+num(d.pool_size)+' verified joint exclusions selected. Keep the first draw and any further checks separate.':
        'After successful validation, check 300 joint exclusions by the lead reviewer and Astra, or the entire pool if smaller. Leave out records assigned to two people.',
        !dual()&&d.audit_size===null?option('audit','Prepare audit'):'')+
      (extra?card('Further checks',num(d.remaining)+' unassigned',
        (d.audit_open?'Check team progress for unfinished assessments. ':'')+'Use the audit rules to choose a targeted check or assign every remaining exclusion. Previously assigned records are left out.',
        ready('targeted')?option('targeted','Targeted check')+btn('escalation','Check all remaining'):''):'')+
      history()+'</section>'
    jump()
    if(note) notice(note)
  }
  function selector(id,label,lead=false,initial=0){
    const slots=[1,2,3,4].filter(n=>n<=state.team_size&&(lead||n>1))
    return '<div><label for="'+id+'">'+h(label)+'</label><select id="'+id+'"><option value="">Select reviewer</option>'+
      slots.map(n=>'<option value="'+n+'" '+(initial===n?'selected':'')+'>Reviewer '+n+(n===1?' (you)':'')+'</option>').join('')+'</select></div>'
  }
  const file=(id,name)=>'<label for="'+id+'">'+h(name)+'</label><input id="'+id+'" type="file" accept=".csv,text/csv">'
  const selectedHelpers=()=>helpers.filter(n=>$('helper'+n)?.checked)
  function fallbackForm(){
    return '<div id="fallback" class="teamDialog" role="group" aria-labelledby="helperTitle" hidden>'+
      '<h3 id="helperTitle">Independent second reviewers</h3><p>You screen all 12,124 records. Choose one to three reviewers to share the independent second assessments. Each record needing a second human goes to one of them.</p>'+
      helpers.map(n=>'<label class="consent"><input id="helper'+n+'" type="checkbox" autocomplete="off"><span>Reviewer '+n+'</span></label>').join('')+
      '<p class="small" id="split" role="status"></p></div>'
  }
  function form(k){
    if(!ready(k)) return
    kind=k
    const note={
      fulltext:'Use the masked referral list. Arrange access to each report separately. Each reviewer sees the study ID, title, and abstract in a separate random order.',
      remainder:'Apply the validation rules to the records cleared for Astra. A second person screens every record outside that group. If validation fails or is inconclusive, two people screen all 12,124.',
      audit:'Use the full checked pool from the current coordinator kit for plan ABC. Your browser checks the original key, codes, and flags. Only record IDs and the pool file checksum are sent.',
      targeted:'Identify every unassigned exclusion affected by the same error. Keep this assessment separate from the random sample.',
      escalation:'Assign all '+num(state.remaining)+' unassigned joint exclusions for independent review. Preserve the original audit and any targeted checks.'
    }[k]
    const records=file('idFile','Record list (.csv)')+'<p class="small">Choose a CSV with one column headed record, or paste the masked study IDs below (X00001 to X15124).</p>'+
      '<label for="pasted">Paste record IDs</label><textarea id="pasted" spellcheck="false" autocomplete="off" rows="4" maxlength="150000" placeholder="One per line or separated by commas"></textarea>'
    const controls=k==='audit'?file('pool','Confirmed pool.csv')+file('keyFile','Remainder key.csv')+
      '<p class="small">Use the original key from the matching plan. Keep the original headers for an empty pool.</p>':
      k==='remainder'?'<label for="outcome">Validation outcome</label><select id="outcome"><option value="">Select outcome</option>'+
      Object.entries(outcomeText).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select>':
      k==='escalation'?'':records
    const who=k==='fulltext'?'<div class="releasePair">'+selector('first','First reviewer',true,1)+selector('second','Second reviewer',true)+'</div>':
      k==='remainder'?'<div id="sourceList" hidden>'+file('humanFile','Human-only remainder.csv')+
        '<p class="small">Use the final list from the source check. Include every record without confirmed permission for Astra or without matching text. Supply one column headed record. Only masked IDs are sent.</p></div>'+fallbackForm():selector('first','Independent reviewer')
    main.innerHTML='<section class="workdesk teamDesk releaseDesk"><div class="topline">'+btn('refresh','Back to releases','link')+'</div>'+
      '<h1>'+h(titles[k])+'</h1><p class="lead">'+h(note)+'</p><section class="batch stageForm">'+controls+who+
      '<div id="phaseMessage"></div><div class="actions">'+btn('preview','Preview release','primary')+btn('refresh','Cancel','plain')+'</div></section></section>'
    if(k==='remainder'){
      $('outcome').onchange=()=>{
        $('fallback').hidden=!$('outcome').value
        $('sourceList').hidden=$('outcome').value!=='pass'
        $('humanFile').value=''
        for(const n of helpers) $('helper'+n).checked=false
        $('fallback').onchange()
      }
      $('fallback').onchange=()=>{
        const slots=[1,...selectedHelpers()]
        $('phaseMessage').replaceChildren()
        $('phaseMessage').className=''
        $('split').textContent=$('outcome').value==='pass'?'The preview checks your list and shows how many records each person will screen.':
          allocationText(slots,splitCounts(slots)).slice(1).join('. ')
      }
    }
    jump()
  }
  async function payload(){
    const first=Number($('first')?.value),second=Number($('second')?.value)
    const outcome=$('outcome')?.value
    const reviewers=kind==='fulltext'?[first,second]:kind==='remainder'?[1,...selectedHelpers()]:[first]
    if(kind==='remainder'){
      need(Object.hasOwn(outcomeText,outcome),'Select the agreed validation outcome.')
      need(reviewers.length>1,'Choose at least one independent second reviewer.')
    }
    need(validSlots(reviewers,state.team_size),kind==='fulltext'?'Choose two different reviewers.':'Select an independent reviewer.')
    const plan={kind,reviewers,op:'preview',version:state.version}
    if(kind==='remainder'){
      if(outcome!=='pass') return {...plan,outcome}
      const f=draftFile('humanFile')
      need(f,'Choose the final Human-only remainder.csv from the source check.')
      const {ids}=await readIDs(await readFile(f))
      need(ids.length<=12124&&ids.length>=reviewers.length-1,'Check the number of IDs and second reviewers.')
      return {...plan,outcome,human_ids:ids.sort()}
    }
    if(kind==='escalation') return plan
    if(kind==='audit'){
      const pool=draftFile('pool'),key=draftFile('keyFile')
      need(pool&&key,'Select the confirmed pool and the matching remainder key.')
      return {...plan,...await readPool(await readFile(pool),await readFile(key),state.team_size)}
    }
    const file=draftFile('idFile'),text=$('pasted').value.trim()
    need(!!file!==!!text,'Choose one CSV file or paste a list of record IDs.')
    return {...plan,...await readIDs(file?await readFile(file):new TextEncoder().encode(text),!file)}
  }
  function confirm(p,q){
    proposal={...q,op:'commit',digest:p.digest,confirmed:true}
    const acknowledgement={
      fulltext:'I checked the referral list, access to reports, reviewer assignments, and full-text criteria.',
      remainder:q.outcome==='pass'?'We checked the final list for two human reviewers and verified all text permissions, referrals, and model failures. The exact lower confidence bound reached 95%, no model exclusion was eligible, unavailable, or unresolved, and all safety and sensitivity checks passed.':'We locked human consensus, reconciled every referral and model failure, and documented the validation result and safety checks.',
      audit:'I verified all joint exclusions, checked linked records and reasons, and froze the complete pool. This is the first and only draw.',
      targeted:'We documented the error and included all affected exclusions still awaiting review.',
      escalation:'We documented the escalation and checked the remaining workload with the independent reviewer.'
    }[q.kind]
    const detail=q.kind==='audit'?'<p>Verified pool · '+num(p.pool_size)+' records. '+(p.count?'The original draw and presentation order will be saved.':'No work will be assigned. The empty pool will be recorded.')+'</p>':
      q.kind==='remainder'?'<p>Validation result · '+h(outcomeText[p.outcome])+'</p>':''
    const assignment=showAllocation(p)?(p.outcome==='pass'?
      '<p>Two people will screen '+num(q.human_ids.length)+' records. The lead reviewer and Astra will screen '+num(12124-q.human_ids.length)+'.</p>':
      '<p>Each record receives two independent assessments.</p>')+'<ul class="finalList">'+
      allocationText(p.reviewers,p.counts??splitCounts(p.reviewers)).map(t=>'<li>'+h(t)+'</li>').join('')+'</ul>':
      p.count?'<p>'+h(people(p.reviewers))+' · '+num(p.count)+(p.count===1?' record':' records')+(p.reviewers.length>1?' each':'')+'</p>':''
    dialog('Preview release','<div class="teamDialog"><p><strong>'+h(titles[p.kind])+'</strong></p>'+detail+assignment+
      '<p>Confirming this release is permanent.</p><label class="consent"><input type="checkbox" id="releaseCheck"><span>'+h(acknowledgement)+'</span></label>'+
      '<div class="actions">'+button('close','Go back','plain')+btn('commit','Confirm release','primary','disabled')+'</div></div>')
    $('releaseCheck').onchange=()=>{modal.querySelector('[data-act="phase:commit"]').disabled=!$('releaseCheck').checked}
  }
  modal.addEventListener('close',()=>{proposal=null})
  async function download(type){
    let body=state,name='Release history.json'
    if(type!=='log'){
      const m=await call({op:'manifest'})
      const e=state.history.find(item=>item.kind==='audit')
      verify(e&&m.digest===e.digest&&m.source_sha256===e.source_sha256&&m.team_size===state.team_size&&
        Array.isArray(m.pool)&&Array.isArray(m.draw)&&m.pool.length===state.pool_size&&m.draw.length===state.audit_size&&
        m.pool.every(isID)&&new Set(m.pool).size===m.pool.length&&new Set(m.draw).size===m.draw.length&&m.draw.every(id=>m.pool.includes(id)))
      if(type==='manifest'){
        name='Audit record.json'
        body={...m,criteria:'v1.5',pool_count:m.pool.length,selected_count:m.draw.length,
          method:'Ascending SHA-256 of UTF-8 seed|record, ties by record ID. Take the first 300 or all if fewer.',
          display_order:'Ascending SHA-256 of UTF-8 seed|order|record, ties by record ID. Number the draw from D001.'}
      }else{body=auditLog(m.draw)
        name='Exclusion audit log.csv'}
    }
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([type==='csv'?body:JSON.stringify(body,null,2)],{type:type==='csv'?'text/csv;charset=utf-8':'application/json'}))
    a.download=name
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),10000)
  }
  function failure(e,op){
    if(e instanceof ReleaseError) return e.message
    if(e.code==='42501') return 'Sign in with the approved coordinator account to manage releases.'
    if(['22023','PT409'].includes(e.code)&&typeof e.message==='string'&&e.message.length<230) return e.message
    if(op==='commit') return 'The release could not be confirmed. Refresh and check Release history before trying again.'
    if(op==='preview') return 'Unable to verify this preview. Check the files and your connection, then try again.'
    return 'Unable to confirm the saved release information. Check your connection and refresh.'
  }
  async function action(op){
    if(slot()!==1||isBusy()) return
    if(Object.hasOwn(titles,op)) return form(op)
    const saved=proposal
    if(op==='commit'){
      if(!saved||!modal.open||!$('releaseCheck')?.checked) return
      modal.close()
      proposal=null
    }
    setBusy(true)
    const inputs=main.querySelectorAll('input,textarea')
    for(const input of inputs) input.disabled=true
    try{
      if(op==='refresh'){
        clear()
        route('releases')
        main.innerHTML='<section class="workdesk"><div id="phaseMessage" role="status">Checking release status…</div>'+btn('refresh','Refresh','link','disabled')+'</section>'
        state=checkReleaseState(await call({op:'status'}))
        render()
      }else if(op==='preview'&&ready(kind)){
        notice('Checking the assignment and record list…')
        const q=await payload()
        const p=checkPreview(await call(q),q,state)
        $('phaseMessage').replaceChildren()
        $('phaseMessage').className=''
        confirm(p,q)
      }else if(op==='commit'){
        notice('Confirming the release. Please keep this tab open.')
        const d=checkReleaseState(await call(saved))
        verify(d.history.some(e=>e.digest===saved.digest&&e.kind===saved.kind))
        state=d
        render(d.audit_size===0&&saved.kind==='audit'?'Empty pool recorded. No assessments assigned.':
          'Release confirmed. Reviewers can open their assignments in My screening.')
      }else if(['manifest','csv','log'].includes(op)) await download(op)
    }catch(e){
      if(op==='refresh') main.innerHTML='<section class="workdesk"><h1>Manage releases</h1><div id="phaseMessage"></div>'+btn('refresh','Refresh','plain')+'</section>'
      if(op==='commit'){
        main.innerHTML='<section class="workdesk"><h1>Manage releases</h1><div id="phaseMessage"></div>'+btn('refresh','Refresh','primary')+'</section>'
        kind=null
      }
      notice(failure(e,op),true)
    }finally{
      for(const input of inputs) input.disabled=false
      setBusy(false)
    }
  }
  return {open:()=>action('refresh'),action,clear}
}
