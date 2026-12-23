import {releaseManager} from './releases.js?v=14'
import {guideView} from './guide.js?v=7'
import {studyWorkspace} from './study.js?v=12'
import {reviewerManagement} from './reviewers.js?v=10'
import {ready, provider, start, currentUser, login, logout, request} from './client.js'
import {exportSheet} from './export.js?v=10'
import {checkMaterials, checkState, classifyTeam, revisions} from './ledger.js?v=12'

const $ = id => document.getElementById(id)
const main = $('main')
const modal = $('modal')
const html = value => String(value).replace(/[&<>"']/g, ch =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]))
const stamp = iso => new Date(iso).toLocaleString('en-AU', {
  dateStyle:'medium', timeStyle:'short'
})
const pad = n => String(n).padStart(2, '0')
const label = reason => reason === 'E6 background' ?
  'E6 background · Meta-analysis of underlying prevalence only' : reason
const choices = ['Retain','Exclude']
const icons = {
  Retain:'M4 12l5 5L20 6',
  Exclude:'M6 6l12 12M18 6 6 18', left:'M20 12H4m7-7-7 7 7 7',
  right:'M4 12h16m-7-7 7 7-7 7', lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
  book:'M12 6C8 3 5 4 2 5v14c3-1 6-2 10 1 4-3 7-2 10-1V5c-4-1-7-2-10 1v14',
  save:'M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5', user:'M5 21a7 7 0 0 1 14 0M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0'
}
const icon = name => '<svg width="19" height="19" aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>'
const button = (act, text, cls='', extra='') =>
  '<button data-act="'+act+'" class="'+cls+'" '+extra+'>'+text+'</button>'
let materials, sheet, at=0, waiting=false, selecting=false, failure=null, scene='home'
let demo=false, diffOnly=false, checking=false, lastSection='start', returnScene='record'
const trialCase={id:'T01', title:'Check automatic saving', abstract:'Try Retain or Exclude. For Exclude, select a reason as well. Wait for Saved, then reload this page to check your choice. The sample is stored separately and never counts towards the 15 records.'}
const landing=location.hash.slice(1)
const route=slug=>history.replaceState({},'',location.pathname+(slug?'#'+slug:''))
const mine = id => id==='T01'?sheet.save_check:sheet.decisions.find(d=>d.case_id===id)
const missing = () => materials.cases.findIndex(c=>!mine(c.id))
const safeState = data => checkState(data, materials, sheet)
const study=studyWorkspace({main,modal,html,button,dialog,icon,stamp,jump,request,setBusy,route,
  context:()=>({sheet,materials}), active:()=>scene==='study', isBusy:()=>waiting})
const team=reviewerManagement({main,modal,html,button,dialog,stamp,jump,request,setBusy,route,
  slot:()=>sheet?.slot, isBusy:()=>waiting, sync:async()=>{
    const fresh=safeState(await request('cal_state'))
    sheet=fresh
    at=missing()
    if(sheet.submitted_at) returnScene='summary'
  }})
const releases=releaseManager({main,modal,html,button,dialog,stamp,jump,request,setBusy,route,
  slot:()=>sheet?.slot,isBusy:()=>waiting})
function manageReleases(){
  if(sheet?.slot!==1) return
  if(scene==='study') study.leave()
  if(scene==='manage') team.clear()
  scene='releases'
  header()
  return releases.open()
}
function manageTeam(){
  if(sheet?.slot!==1) return
  if(scene==='study') study.leave()
  scene='manage'
  header()
  return team.open()
}
function enterStudy(){
  if(scene!=='study' && scene==='summary') returnScene='summary'
  checking=false
  scene='study'
  header()
  return study.dashboard()
}

function welcome(message='') {
  scene='home'
  $('user').innerHTML='<span class="header-label">'+icon('lock')+' Reviewer access</span>'
  main.innerHTML=`<section class="intro">
    <div class="intro-copy">
      <div class="eyebrow">Title and abstract screening</div>
      <h1>Reviewer workspace</h1>
      <p class="lead">Read the guide, practise on 15 fictional records, and screen your assigned articles. Your progress is saved as you go.</p>
      ${ready ? button('login','Continue with '+provider+' '+icon('right'),'primary sign') :
       button('demo','Preview a sample record '+icon('right'),'primary sign')}
      <p class="small" id="signin-info" role="status">${message ? html(message) : ready ?
        'New reviewers can request access after signing in. Use your own GitHub account with a verified email address.' :
        'Sign-in is being set up. The preview uses one separate example and saves nothing.'}</p>
    </div>
    <div class="how">
      <h2>How it works</h2>
      <ol>
        <li><div><strong>Review independently</strong><p>Choose Retain if the record may qualify or you are unsure. Choose Exclude only if you can select a clear reason.</p></div></li>
        <li><div><strong>Check your decisions</strong><p>Each completed decision saves automatically. You can change it until you submit.</p></div></li>
        <li><div><strong>Compare after submission</strong><p>Discuss the practice cases together. Study decisions stay private until all independent assessments and repeats are locked.</p></div></li>
      </ol>
    </div></section>`
}

function failedAccess() {
  $('user').innerHTML=button('out','Sign out','link')
  main.innerHTML=`<section class="notice"><div class="eyebrow">Reviewer access</div>
    <h1>Unable to open your records</h1>
    <p>Check your connection and try again. If the problem continues, sign out and sign in again.</p>
    ${button('reload','Check again','primary')} ${button('out','Sign out','plain')}</section>`
}

function demoStart() {
  demo=true
  materials={cases:[{id:'Example',title:'Appointment availability in a community outpatient service',
    abstract:'The service surveyed patients about how long they waited for an initial appointment. The report describes referral routes and the number of visits offered each month.'}],
    reasons:['Outside the review topic','No relevant findings','Ineligible publication type']}
  sheet={slot:0,decisions:[],history:[]}
  at=0
  record()
}

function header() {
  $('user').innerHTML= demo ? button('leave','Close preview','plain') :
    (scene==='study'?button('returnToWork','Calibration','link'):button('study','My screening','link'))+
    (materials.guide&&scene!=='guide'?button('guide',icon('book')+' Guide','link'):'')+
    (scene==='guide'?'':button('rules','Criteria','link'))+
    button('account',icon('user')+' Reviewer '+sheet.slot,'plain')
}

function jump() {
  main.focus({preventScroll:true})
  window.scrollTo(0,0)
}

function openGuide(id='start',part='') {
  if (!materials.guide?.sections.some(s=>s.id===id)) return
  if (scene==='record'&&!checking || scene==='summary') returnScene=scene
  checking=false
  lastSection=id
  scene='guide'
  route('guide/'+id)
  header()
  const onReturn=returnScene==='summary'?'Review decisions':(sheet.decisions.length?'Return to calibration':'Start calibration')
  guideView({root:main,guide:materials.guide,sheet,id,html,button,icon,onReturn})
  jump()
  if(part!==''){
    const match=$('part'+part)
    if(match){
      if(match.tagName==='DETAILS') match.open=true
      match.setAttribute('tabindex','-1')
      match.focus({preventScroll:true})
      match.scrollIntoView({block:'start'})
    }
  }
}

function banner() {
  if(checking) return '<div class="topline"><div class="eyebrow">Test only · Outside calibration</div>'+button('guide','Return to guide','link')+'</div>'
  const done = sheet.decisions.length
  return `<div class="topline"><div class="eyebrow">${demo?'Preview only · Nothing is saved': 'Reviewer calibration'}</div>
    ${demo ? '' : button('summary',sheet.submitted_at ? 'View submission' : 'Review decisions','link')}</div>
    ${demo ? '' : `<nav class="track" aria-label="Jump to a record">
    <strong>${done} of ${materials.cases.length} saved</strong>
    <div class="rail">${materials.cases.map(({id},i)=>
      button('goto',pad(i+1),(mine(id)?'done ':'')+(at===i?'here':''),
      'data-index="'+i+'" aria-label="Record '+(i+1)+(mine(id)?', saved':'')+'" '+(at===i?'aria-current="step"':''))).join('')}</div></nav>`}`
}

function record(reset=true) {
  scene='record'
  header()
  if(!demo) route(checking?'test-save':'calibration')
  const c=checking?trialCase:materials.cases[at]
  const initial=mine(c.id)
  const choice=selecting?'Exclude':initial?.choice
  const locked=!!sheet.submitted_at
  const ends=at===materials.cases.length-1
  const showReason=choice==='Exclude'
  const status=demo?'Preview only. Nothing is saved.' : locked?'Submitted · Read only' :
    selecting?'Choose a reason to save this exclusion.' :
    initial?'Saved · '+stamp(initial.saved_at):'Your decision saves automatically.'
  main.innerHTML=`${banner()}
    <section class="paper">
      <article lang="${c.id==='C09'?'es':'en'}">
        <div lang="en" class="flag"><span>${html(c.id)}</span> ${demo||checking?'Sample record':('Practice record '+(at+1)+' of '+materials.cases.length)}</div>
        <h1>${html(c.title)}</h1>
        <h2 lang="en" class="eyebrow">${checking?'Instructions':'Abstract'}</h2>
        ${c.abstract?'<p class="abstract">'+html(c.abstract)+'</p>':
          '<p class="absent">No abstract supplied. Use the title alone. Exclude only if it gives a clear reason.</p>'}
      </article>
      <aside>
        <h2>Your decision</h2>
        ${!demo?'<p class="small">Criteria '+html(initial?.criteria||materials.criteria)+(initial?.criteria&&initial.criteria!==materials.criteria&&!locked?' · New decisions use '+html(materials.criteria):'')+'</p>':''}
        <p class="hint">If in doubt, choose Retain. Exclude only when the text gives a clear reason.</p>
        <div class="choices">${choices.map((x,i)=>button('choose',icon(x)+x+'<kbd>'+(i+1)+'</kbd>',x.toLowerCase(),
           'data-choice="'+x+'" aria-pressed="'+(choice===x)+'" '+(locked?'disabled':''))).join('')}</div>
        ${showReason?`<label for="reason">Exclusion reason</label>
          <select id="reason" ${locked?'disabled':''}><option value="" disabled ${selecting?'selected':''}>Select a reason</option>
          ${materials.reasons.map(r=>'<option value="'+html(r)+'" '+(!selecting&&initial?.reason===r?'selected':'')+'>'+html(label(r))+'</option>').join('')}</select>
          ${selecting?button('cancel','Cancel change','link cancel'):'<p class="reasonText">'+html(label(initial.reason))+'</p>'}`:''}
        <div id="status" role="status">${!selecting&&initial&&!demo?icon(locked?'lock':'Retain'):''}${html(status)}</div>
      </aside>
    </section>
    ${checking?'<div class="move"><span class="small">Calibration progress is unchanged.</span>'+button('guide','Back to guide','plain')+'</div>':demo?'<p class="hint">The sample and its short list of reasons are for demonstration only. The calibration records stay private.</p>':
      `<div class="move">${button('previous',icon('left')+' Previous','plain',at===0?'disabled':'')}
      ${button('next',(ends?'Review decisions':'Next record')+' '+icon('right'),'primary')}</div>`}
    <div class="alerts" id="alert" role="alert"></div>`
  if (reset) jump()
  if (selecting) $('reason').focus()
  if (failure) showFailure()
  setBusy(waiting)
}

function setBusy(on) {
  waiting=on
  for (const b of document.querySelectorAll('main button,main select,#user button')) {
    if (b.matches('[data-act="rules"]')) continue
    if (on && !b.disabled) {b.dataset.busy='yes'; b.disabled=true}
    if (!on && b.dataset.busy) {delete b.dataset.busy; b.disabled=false}
  }
}

function summary(reset=true) {
  scene='summary'
  checking=false
  route('decisions')
  header()
  selecting=false
  const done=sheet.decisions.length
  const complete=missing()===-1
  const locked=!!sheet.submitted_at
  const shared=sheet.all_submitted===true
  const peers=shared?sheet.peers:[]
  const columns=shared?'team team'+sheet.team_size:''
  const pending=sheet.team_size ?
    'You can compare decisions once all '+sheet.team_size+' reviewers have submitted.' :
    'Your decisions are locked. Comparisons open once the team is confirmed and everyone has submitted.'
  const rows=materials.cases.map(({id,title},i)=>{
    const d=mine(id)
    const others=peers.map(peer=>peer.decisions.find(item=>item.case_id===id))
    const result=shared?classifyTeam(d,others):''
    const display=x=>x?'<strong>'+html(x.choice)+'</strong>'+(x.reason?'<small>'+html(label(x.reason))+'</small>':'')+(x.criteria&&x.criteria!==materials.criteria?'<small>Criteria '+html(x.criteria)+'</small>':''):'<span class="unsaved">Undecided</span>'
    return {result,view:`<li class="entry ${columns}">
      ${button('goto','<span>'+html(id)+'</span>'+html(title),'title','data-index="'+i+'"')}
      <div><span class="who">You</span>${display(d)}</div>
      ${others.map((o,j)=>'<div><span class="who">Reviewer '+peers[j].slot+'</span>'+display(o)+'</div>').join('')}
      ${shared?'<div class="'+(result==='Match'?'match':'different')+'">'+result+'</div>':''}
      </li>`}
  })
  const different=rows.filter(r=>r.result!=='Match')
  const outcomes=different.filter(r=>r.result==='Different outcome').length
  const reasons=different.length-outcomes
  const differenceText=different.length===0?'Everyone agreed on all 15 decisions and reasons.' :
    'The team differed on '+different.length+' of 15 records. '+outcomes+
    (outcomes===1?' decision differed':' decisions differed')+' and '+reasons+
    (reasons===1?' difference concerned the exclusion reason alone.':' differences concerned exclusion reasons alone.')
  main.innerHTML=`<section class="summary"><div class="eyebrow">Reviewer calibration</div>
    <h1>${shared?'Compare decisions':locked?'Decisions submitted':'Review your decisions'}</h1>
    ${sheet.decisions.some(d=>d.criteria&&d.criteria!==materials.criteria)?'<p class="small">Earlier decisions keep their original criteria version. Read the current eligibility criteria ('+html(materials.criteria)+') before screening.</p>':''}
    <p class="lead">${shared ? differenceText :
      locked ? 'Submitted on '+html(stamp(sheet.submitted_at))+'. '+pending :
      complete ? 'All 15 decisions are saved. Select a title to make changes before submitting.' :
      done+' of 15 decisions saved. Select any title to return to the record.'}</p>
    <div class="actions">
      ${shared ? button('filter',diffOnly?'Show all records':'Show differences ('+different.length+')','primary') :
        locked?button('refresh','Check for updates','primary'):
        complete?button('confirm',icon('lock')+' Submit decisions','primary'):
        button('resume','Continue screening '+icon('right'),'primary')}
      ${button('download',icon('save')+' Export my decisions','plain')}
      ${materials.guide?.assignments ? button('plan','Your screening plan','link'):''}
    </div>
    <div id="alert" role="alert"></div>
    <div class="headrow ${columns}"><div>Practice record</div><div>You</div>${peers.map(p=>'<div>Reviewer '+p.slot+'</div>').join('')}${shared?'<div>Comparison</div>':''}</div>
    <ol class="entries">${(shared&&diffOnly?different:rows).map(r=>r.view).join('') || '<li>No differences to discuss.</li>'}</ol></section>`
  if(reset) jump()
  if(failure) showFailure()
  setBusy(waiting)
}

function dialog(title,body) {
  modal.innerHTML=`<div class="dialoghead"><h2 id="modal-title">${title}</h2>
    ${button('close',icon('Exclude'),'dismiss','aria-label="Close"')}</div>${body}`
  if(!modal.open) modal.showModal()
  modal.scrollTop=0
}

function showFailure() {
  const conflict=failure.error?.code==='PT409'
  const text=conflict?'The criteria or saved decisions have changed. Reopen the site and check the current version before continuing.':
    'The server did not confirm this request. Check your connection, then check the saved version before continuing.'
  if ($('status')) $('status').textContent='Save unconfirmed'
  const note=failure.args?.p_choice?' Attempted decision for '+failure.args.p_case_id+' was '+failure.args.p_choice+
    (failure.args.p_reason?' ('+label(failure.args.p_reason)+')':'')+'.':''
  $('alert').innerHTML='<div class="warning"><p>'+html(text+note)+'</p>'+
    button('recover','Check saved version','primary')+' '+button('reload','Reopen site','plain')+'</div>'
  for(const el of document.querySelectorAll('main button:not(#alert button),main select,#user button')) el.disabled=true
  $('alert').scrollIntoView({block:'nearest'})
}

async function send(name, args={}, returnTo=scene) {
  if(waiting) return
  const oldFailure=failure
  setBusy(true)
  if($('status')) $('status').textContent=name==='cal_save'?'Saving…':'Checking…'
  try {
    const next=safeState(await request(name,args))
    if(name==='cal_save' && !(checking?[next.save_check]:next.decisions).some(d=>d?.case_id===args.p_case_id &&
      d.revision===args.p_revision+1 && (!args.p_criteria||d.criteria===args.p_criteria) && d.choice===args.p_choice && d.reason===args.p_reason))
      throw Error('Save mismatch')
    if(name==='cal_submit' && !next.submitted_at) throw Error('Submission incomplete')
    sheet=next
    failure=null
    selecting=false
    setBusy(false)
    if(sheet.submitted_at || returnTo==='summary') summary(false)
    else record(false)
    if(oldFailure){
      const attempted=oldFailure.args
      const actual=mine(attempted.p_case_id)
      const same=attempted.p_choice?actual?.choice===attempted.p_choice && actual?.reason===attempted.p_reason:null
      const note=attempted.p_choice ? (same?'Your decision was saved.':'The attempted change is absent. Check the saved decision and choose again if needed.') :
        (sheet.submitted_at?'Submission confirmed.':'The saved version is shown. Review it before submitting.')
      $('alert').innerHTML='<p class="warning">'+html(note)+'</p>'
      $('alert').scrollIntoView({block:'nearest'})
    }
  } catch(error) {
    setBusy(false)
    failure={args:oldFailure?.args||args,error}
    selecting=false
    if(scene==='summary') summary(false)
    else record(false)
  }
}

function decide(choice,reason=null) {
  if(waiting || failure || sheet.submitted_at) return
  const id=checking?'T01':materials.cases[at].id
  const prior=mine(id)
  if(choice==='Exclude' && !reason) {
    if(prior?.choice==='Exclude') { $('reason').focus(); return }
    selecting=true
    record(false)
    return
  }
  if(prior?.choice===choice && prior.reason===reason) {selecting=false;record(false);return}
  selecting=false
  if(demo){
    sheet.decisions=[{case_id:id,choice,reason}]
    record(false)
    return
  }
  return send('cal_save',{...(materials.criteria!=='v1.2'?{p_criteria:materials.criteria}:{}),p_case_id:id,p_choice:choice,p_reason:reason,p_revision:prior?.revision||0})
}

function download(format) {
  const data=exportSheet(sheet,format,materials)
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([data],{type:format==='csv'?'text/csv;charset=utf-8':'application/json'}))
  a.download='calibration-reviewer-'+sheet.slot+'-'+(sheet.submitted_at?'submitted':'draft')+'-'+new Date().toISOString().slice(0,10)+'.'+format
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
  modal.close()
}

async function act(action,el) {
  if(action==='close') return modal.close()
  if(action==='rules') return dialog('Screening criteria',materials.rules.map(r=>'<h3>'+html(r.title)+'</h3><p>'+html(r.text)+'</p>').join('')+'<p class="small">Criteria '+html(materials.criteria)+'</p>')
  if(waiting) return
  if(action==='leave'||action==='reload'){failure=null;return location.reload()}
  if(action==='demo') return demoStart()
  if(action==='login'){
    el.disabled=true
    try {await login()} catch {welcome('Sign-in could not start. Try again in a moment.')}
    return
  }
  if(action==='out'){
    team.clear()
    releases.clear()
    if(scene==='study') study.leave()
    if(modal.open) modal.close()
    sheet=materials=null
    $('user').replaceChildren()
    main.textContent='Signing out…'
    return logout()
  }
  if(scene==='releases'){
    if(action.startsWith('phase:')) return releases.action(action.slice(6))
    if(['study','guide','plan','manage'].includes(action)) releases.clear()
    if(action==='manage') return manageTeam()
  }
  if(action==='releases'&&scene==='manage') return manageReleases()
  if(action.startsWith('team:')) return team.action(action.slice(5),el)
  if(scene==='manage' && ['study','guide','plan'].includes(action)) team.clear()
  if(scene==='study'){
    if(action.startsWith('study:')) return study.action(action.slice(6),el)
    if(!study.canLeave()) return
    if(action==='releases') return manageReleases()
    if(action==='manage') return manageTeam()
    if(action==='account') return dialog('Reviewer '+sheet.slot,
      '<p>Your confirmed decisions are kept on the server. Download the available backups from My screening. Sign out on shared devices.</p><div class="actions">'+button('out','Sign out','primary')+'</div>')
    if(['guide','plan','returnToWork'].includes(action)) study.leave()
  }
  if(action==='recover') return send('cal_state')
  if(failure) return
  if(action==='choose') return decide(el.dataset.choice)
  if(action==='cancel'){selecting=false;return record(false)}
  if(selecting && ['summary','next','previous','goto','account','guide','study','plan'].includes(action)){
    $('status').textContent='Select a reason or cancel the change before leaving.'
    $('reason').focus()
    return
  }
  if(action==='study') return enterStudy()
  if(action==='plan') return openGuide('screening')
  if(action==='guide') return openGuide(lastSection)
  if(action==='topic') return openGuide(el.dataset.topic,el.dataset.block)
  if(action==='returnToWork') {
    if(scene==='study' && at<0) at=missing()
    if(returnScene==='summary'||at<0||sheet.submitted_at) return summary()
    return record()
  }
  if(action==='checkSave' && !sheet.submitted_at) {checking=true;return record()}
  if(action==='printSection'){
    const closed=Array.from(main.querySelectorAll('details:not([open])'))
    closed.forEach(x=>x.open=true)
    window.print()
    closed.forEach(x=>x.open=false)
    return
  }
  if(action==='account'&&['manage','releases'].includes(scene)) return dialog('Reviewer 1','<p>Keep requests and assignments private. Sign out before leaving a shared device.</p><div class="actions">'+button('out','Sign out','primary')+'</div>')
  if(action==='account') return dialog('Reviewer '+sheet.slot,
    '<p>Your completed decisions are stored on the server. Sign out before leaving a shared device.</p><div class="actions">'+
    button('download',icon('save')+' Export my decisions','plain')+button('out','Sign out','primary')+'</div>')
  if(action==='download') return dialog('Export my decisions',
    '<p>The CSV lists your current decisions. The JSON file also includes your earlier choices and save times. Keep these files private.</p><div class="actions">'+
    button('csv','Download CSV','plain')+button('json','Download JSON','primary')+'</div>')
  if(['csv','json'].includes(action)) return download(action)
  if(action==='confirm') return dialog('Submit all 15 decisions?',
    '<p>Submitting locks your decisions. Comparisons open when the team is confirmed and everyone has submitted.</p><div class="actions">'+
    button('close','Keep reviewing','plain')+button('submit','Submit and lock','primary')+'</div>')
  if(action==='submit') {
    modal.close()
    return send('cal_submit',{...(materials.criteria!=='v1.2'?{p_criteria:materials.criteria}:{}),p_revisions:revisions(sheet)})
  }
  if(action==='refresh') return send('cal_state')
  if(action==='filter'){diffOnly=!diffOnly;return summary(false)}
  if(action==='summary'|| (action==='next'&&at===materials.cases.length-1)) return summary()
  if(action==='goto') at=Number(el.dataset.index)
  else if(action==='previous'&&at>0) at--
  else if(action==='next') at++
  else if(action==='resume') at=Math.max(0,missing())
  else return
  record()
}

document.addEventListener('click',e=>{
  const el=e.target.closest('button[data-act]')
  if(el && !el.disabled) act(el.dataset.act,el)
})
document.addEventListener('change',e=>{
  if(scene==='study') return study.change(e)
  if(e.target.id==='mobileTopic') return openGuide(e.target.value)
  if(e.target.id==='reason' && materials.reasons.includes(e.target.value)) decide('Exclude',e.target.value)
})
document.addEventListener('keydown',e=>{
  if(scene==='study') return study.key(e)
  if(scene!=='record'||waiting||failure||modal.open||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.tagName==='SELECT') return
  if(['1','2'].includes(e.key)){e.preventDefault();decide(choices[Number(e.key)-1])}
  if(!demo && !checking && ['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();act(e.key==='ArrowRight'?'next':'previous')}
})
window.addEventListener('beforeunload',event=>{
  if(!demo && (waiting || failure || selecting || (scene==='study' && study.unsaved()))) {event.preventDefault();event.returnValue=true}
})
window.addEventListener('pageshow',e=>{if(e.persisted) location.reload()})

async function boot() {
  if(window.self!==window.top){main.textContent='Open this site in its own tab.';return}
  if(!ready) return welcome()
  let user
  try {
    start()
    user=await currentUser()
    if(!user) return welcome()
    materials=checkMaterials(await request('cal_materials'))
    sheet=safeState(await request('cal_state'))
    at=missing()
    if(at===-1 || sheet.submitted_at) returnScene='summary'
    if(materials.guide && landing.startsWith('guide/') && materials.guide.sections.some(s=>s.id===landing.slice(6))) return openGuide(landing.slice(6))
    if(materials.guide && landing==='test-save' && !sheet.submitted_at){checking=true;return record()}
    if(landing==='releases' && sheet.slot===1) return manageReleases()
    if(landing==='reviewers' && sheet.slot===1) return manageTeam()
    if(landing==='decisions') return summary()
    if(landing==='screening'||(sheet.submitted_at && !landing)) return enterStudy()
    if(materials.guide && !sheet.decisions.length && landing!=='calibration') return openGuide()
    if(at===-1 || sheet.submitted_at) summary()
    else record()
  } catch(e) {
    if(!user) return welcome('Sign-in could not be confirmed. Please try again in this tab.')
    if(e.code==='42501'&&!sheet){
      scene='access'
      $('user').innerHTML=button('out','Sign out','link')
      return team.access()
    }
    failedAccess()
  }
}
boot()
