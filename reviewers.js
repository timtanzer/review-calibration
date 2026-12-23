// Server-side access rules apply to every operation. No account identifiers are stored locally.
const $=id=>document.getElementById(id)
const validID=v=>typeof v==='string'&&/^[1-9][0-9]{0,18}$/.test(v)
const block=s=>['','','A','B','C'][s]
const edition='AV11-20261223-15124-01'
const seats=[2,3,4]
const isInt=n=>Number.isSafeInteger(n)&&n>=0
const validMember=r=>validID(r?.github_id)&&(r.login==null||typeof r.login==='string')
const ensure=ok=>{if(!ok) throw Error('Unexpected access response')}
const distinct=a=>new Set(a).size===a.length
const records=n=>(n-1).toLocaleString('en-AU')+',000'
const position=s=>'Reviewer '+s+' · Block '+block(s)
const bySlot=(a,b)=>a.slot-b.slot

export function checkRoster(data){
  ensure(data&&data.edition===edition&&isInt(data.version)&&[null,4].includes(data.team_size)&&isInt(data.loaded)&&
    typeof data.opened==='boolean'&&(!data.opened||data.team_size)&&
    Array.isArray(data.members)&&data.members.some(m=>m.slot===1)&&Array.isArray(data.requests))
  ensure(data.members.every(m=>validMember(m)&&[1,...seats].includes(m.slot)&&typeof m.enrolled==='boolean'&&
    typeof m.submitted==='boolean'&&(!m.submitted||m.enrolled)))
  ensure(distinct(data.members.map(m=>m.slot))&&distinct(data.members.map(m=>m.github_id)))
  ensure(data.requests.every(r=>validMember(r)&&typeof r.id==='string'&&!!r.id&&
    ['pending','declined'].includes(r.status)&&!!Date.parse(r.requested_at))&&distinct(data.requests.map(r=>r.id)))
  if(data.team_size) ensure(data.members.length===data.team_size&&data.members.every(m=>m.slot<=data.team_size))
  return data
}
export function teamReady(m){
  const n=m.members.length
  return !m.team_size&&!m.opened&&n===4&&m.members.every(r=>r.slot<=n&&r.enrolled&&r.submitted)
}
export function reviewerManagement({main,modal,html:h,button,dialog,stamp,jump,request,setBusy,route,slot,isBusy,sync}){
  let data,proposal,applicant
  const call=p=>request('review_access',{p})
  const btn=(name,text,cls='plain',attrs='')=>button('team:'+name,text,cls,attrs)
  const pending=()=>data.requests.filter(r=>r.status==='pending')
  const member=s=>data.members.find(m=>m.slot===s)
  const name=r=>r.login?'@'+r.login:'GitHub ID '+r.github_id
  const identity=r=>'<span class="rosterIdentity"><strong>'+h(name(r))+'</strong>'+
    (r.login?'<small>GitHub ID '+h(r.github_id)+'</small>':'')+'</span>'
  const ref=n=>'data-index="'+n+'"'
  const clear=()=>{data=proposal=applicant=null
    if(!modal.open) modal.replaceChildren()}
  modal.addEventListener('close',()=>{proposal=null})
  const msg=(text,warning=false)=>{
    const target=$('teamMessage')
    if(!target) return
    target.className=warning?'warning':'studyNote'
    target.textContent=text
    target.setAttribute('role',warning?'alert':'status')
    target.scrollIntoView({block:'nearest'})
  }
  function showAccess(d){
    ensure(validMember(d)&&['eligible','pending','declined','closed','approved'].includes(d.status))
    applicant=d.status
    const title={eligible:'Request reviewer access',pending:'Approval pending',declined:'Request declined',
      closed:'Recruitment has closed',approved:'Access approved'}[d.status]
    const instruction={
      eligible:'Request access to the 15 practice cases. The coordinator will see your GitHub username and account ID. Once approved, you can start calibration.',
      pending:'Your request is with the coordinator. Send them your GitHub username or the ID shown here privately. When they confirm approval, choose Check again or sign back in.',
      declined:'Contact the coordinator if you were expecting access. They can review this decision.',
      closed:'The reviewer team has been confirmed. Contact the coordinator if you think you should already have access.',
      approved:'Your account has been approved. Continue to open the reviewer guide and practice cases.'
    }[applicant]
    main.innerHTML='<section class="notice apply"><div class="eyebrow">Reviewer access</div><h1>'+h(title)+'</h1>'+
      identity(d)+'<p>'+instruction+'</p><div class="actions">'+
      (applicant==='eligible'?btn('request','Request access','primary'):'')+
      button('reload',applicant==='approved'?'Continue':'Check again',applicant==='eligible'?'plain':'primary')+
      '</div><div id="teamMessage"></div></section>'
    jump()
  }
  async function access(op='status'){
    if(isBusy()||slot()!=null||op==='request'&&applicant!=='eligible') return
    route('access')
    setBusy(true)
    main.innerHTML='<section class="notice"><p role="status">'+(op==='request'?'Submitting your request…':'Checking your account…')+'</p></section>'
    try{showAccess(await call({op}))}
    catch(e){
      const note=e.code==='42501'?'Use your own GitHub account with a verified email address. If this continues, contact the coordinator.':
        'Check your connection and choose Check again. You can safely check whether your request was received.'
      main.innerHTML='<section class="notice"><h1>Unable to confirm access</h1><p role="alert">'+note+'</p>'+
        button('reload','Check again','primary')+'</section>'
    }finally{setBusy(false)}
  }
  function application(r,index){
    const available=seats.filter(s=>!member(s))
    return '<div class="candidate"><div>'+identity(r)+'<small>Requested '+h(stamp(r.requested_at))+'</small></div>'+
      (available.length?'<div class="allocation"><label for="slot'+index+'">Assignment</label><select id="slot'+index+'"><option value="">Select reviewer</option>'+
      available.map(s=>'<option value="'+s+'">'+position(s)+'</option>').join('')+'</select></div>':'<p class="small">All positions are taken.</p>')+
      '<div class="actions">'+(available.length?btn('approve','Approve','primary',ref(index)):'')+
      (r.status==='pending'?btn('decline','Decline','link',ref(index)):'')+'</div></div>'
  }
  function slotRow(s){
    const r=member(s)
    const status=!r?'Available':r.submitted?'Submitted':r.enrolled?'In progress':'Awaiting sign-in'
    const label=s===1?'You · Reviewer 1':'Reviewer '+s
    const assigned=s===1?'Blocks A, B, and C · 3,000':'Block '+block(s)+' · 1,000'
    return '<li><div><strong>'+h(label)+'</strong><small>'+h(assigned)+(s<=2?' · 100 repeats':'')+'</small></div>'+
      (r?identity(r):'<span class="small">Unassigned</span>')+'<div><span class="calState'+(r?.submitted?' complete':'')+'">'+h(status)+'</span>'+
      (s!==1&&r&&!r.enrolled&&!data.team_size?btn('revoke','Undo approval','link cancel','data-slot="'+s+'"'):'')+'</div></li>'
  }
  function controls(){
    const n=data.members.length
    const ready=teamReady(data)
    if(data.opened) return '<h2>Screening released</h2><p>Reviewers can open their assignments in My screening. Manage releases shows when the next stages are available.</p>'+
      '<div class="actions">'+button('study','View team progress','plain')+button('releases','Manage releases','primary')+'</div>'
    if(data.team_size) return '<h2>Team confirmed</h2><p>'+data.team_size+' reviewers · '+records(data.team_size)+' validation records. Compare calibration decisions and agree the criteria and procedures before release.</p>'+
      '<div class="actions">'+button('returnToWork','Compare calibration','plain')+btn('release','Release screening','primary',data.loaded!==15124?'disabled':'')+'</div>'+
      (data.loaded!==15124?'<p class="small">Return to My screening to finish loading the 15,124 records.</p>':'')
    const hint=ready?'All '+n+' reviewers have submitted. Confirm the team only when recruitment is complete.':
      (seats.some(s=>!member(s))?'Assign one reviewer to each block. All four reviewers must submit the 15 practice decisions before you can confirm the team.':
      'Wait for everyone on the team to submit all 15 practice decisions. Refresh to check progress.')
    return '<h2>Confirm the team</h2><p>'+hint+'</p><p class="small">Confirmation locks the team and reveals the calibration comparison. You release the real articles separately.</p>'+
      '<div class="actions">'+btn('confirm','Confirm team','primary',ready?'':'disabled')+btn('release','Release screening','plain','disabled')+'</div>'
  }
  function render(note=''){
    const n=pending().length
    const candidates=state=>data.requests.map((r,i)=>r.status===state?application(r,i):'').join('')
    const locked=!!data.team_size
    main.innerHTML='<section class="workdesk teamDesk"><div class="topline"><span class="eyebrow">Coordinator</span>'+
      btn('refresh','Refresh','link')+'</div><h1>Manage reviewers</h1>'+
      (!locked?'<p class="lead">Send each reviewer the same link. They sign in with GitHub and select Request access.</p>'+
       '<div class="inviteLine"><input id="inviteLink" aria-label="Reviewer link" readonly value="'+h(new URL('./',location.href).href)+'">'+
       btn('copy','Copy link','plain')+'</div>':'')+
      '<div id="teamMessage" aria-live="polite"></div>'+
      (!locked?'<section class="batch applications"><div class="batchTitle"><h2>Pending reviewers</h2><span class="small">'+n+' pending</span></div>'+
       (n?'<p class="small">Confirm the GitHub account privately before approval. Each reviewer receives a different block of 1,000 articles when you release screening.</p>'+candidates('pending'):
       '<p class="small">No pending requests. Select Refresh after a reviewer requests access.</p>')+
       (data.requests.length>n?'<details><summary>Declined requests ('+(data.requests.length-n)+')</summary>'+candidates('declined')+'</details>':'')+
       '</section>':'')+
      '<section class="batch assignments"><div class="batchTitle"><h2>Reviewer assignments</h2><span class="small">'+(locked?'Team confirmed':'Recruitment open')+'</span></div>'+
      '<p class="small">Three reviewers each screen 1,000 different records. You screen all 3,000, then the remaining 12,124. Calibration decisions stay hidden until the team is confirmed.</p>'+
      '<ul>'+[1,2,3,4].filter(s=>!locked||s<=data.team_size).map(slotRow).join('')+'</ul></section>'+
      '<section class="batch release">'+controls()+'</section></section>'
    if(locked) main.querySelector('.assignments>p').textContent='The lead screens all three blocks. Each additional reviewer screens one. Repeats open 14 days after the reviewer submits their last block.'
    jump()
    if(note) msg(note)
  }
  function confirm(op,fields,title,body,go,ack=''){
    proposal={op,...fields,version:data.version,...(['confirm','release'].includes(op)?{edition}:{})}
    dialog(title,'<div class="teamDialog">'+body+
      (ack?'<label class="consent"><input type="checkbox" id="ack"><span>'+h(ack)+'</span></label>':'')+
      '<div class="actions">'+button('close','Cancel','plain')+
      btn('commit',h(go),'primary',ack?'disabled':'')+'</div></div>')
    const box=$('ack')
    if(box) box.addEventListener('change',()=>{modal.querySelector('[data-act="team:commit"]').disabled=!box.checked})
  }
  function prepare(op,el){
    const n=data.members.length
    if(op==='approve'||op==='decline'){
      const i=Number(el.dataset.index),r=data.requests[i]
      if(!r||data.team_size) return
      if(op==='decline') return confirm(op,{id:r.id},'Decline request?',identity(r)+'<p>This person will have no reviewer access. You can reconsider a declined request while recruitment is open.</p>','Decline request')
      const select=$('slot'+i),s=Number(select?.value)
      if(!seats.includes(s)||member(s)){
        msg('Select the reviewer number and block before approving.',true)
        return select?.focus()
      }
      return confirm(op,{id:r.id,slot:s},'Approve Reviewer '+s+'?',identity(r)+'<p>'+position(s)+' · 1,000 records'+(s===2?' and 100 later repeats':'')+'.</p>'+
        '<p>They can complete calibration now. Real records remain closed. Once they sign in, their assignment is fixed.</p>',
        'Approve reviewer','I verified this GitHub account with the reviewer.')
    }
    if(op==='revoke'){
      const s=Number(el.dataset.slot),r=member(s)
      if(r&&!r.enrolled&&s!==1&&!data.team_size) return confirm(op,{slot:s},'Undo approval?',identity(r)+
        '<p>This frees Reviewer '+s+' and returns the request to the pending list. This is only possible before the reviewer signs in to the workspace.</p>','Undo approval')
    }
    if(op==='confirm'&&teamReady(data)){
      const extra=pending().length
      const people=data.members.slice().sort(bySlot).map(m=>'<li>Reviewer '+m.slot+' · '+h(name(m))+'</li>').join('')
      return confirm(op,{size:n,...(extra?{close_pending:true}:{})},'Confirm '+n+' reviewers?',
        '<ul class="finalList">'+people+'</ul><p>This permanently fixes the team and opens the calibration comparison. You will still need to release screening separately.</p>'+
        (extra?'<p class="warning">This will also decline '+extra+' pending '+(extra===1?'request.':'requests.')+'</p>':''),
        'Confirm team','Recruitment is complete and the assignments are correct.' )
    }
    if(op==='release'&&data.team_size&&!data.opened&&data.loaded===15124){
      return confirm(op,{size:n,confirmed:true},'Release screening?',
        '<p>You will receive '+records(n)+' validation records. Each additional reviewer gets their assigned 1,000. You cannot take these assignments back.</p>'+
        '<p>Only blocks A, B, and C will open. The other 12,124 records stay closed. No AI screening runs automatically.</p>',
        'Release screening','We agreed the criteria, protocol, and prompt after calibration. We checked storage and reviewer access, confirmed matching text, and fixed the list of records permitted for Astra.')
    }
  }
  function outcome(p){
    const updated={
      approve:'Access approved. Tell the reviewer to select Check again or sign back in to start calibration. No email has been sent.',
      decline:'Request declined. You can review it under Declined requests.',
      revoke:'Approval removed. The position is available again.',
      confirm:'Team confirmed. Compare calibration decisions before releasing screening.',
      release:'Validation is open. Each reviewer can now sign in and start their assigned block.'
    }
    return updated[p.op]||''
  }
  async function refresh(p={op:'manage'}){
    if(isBusy()||slot()!==1) return
    setBusy(true)
    const saving=p.op!=='manage'
    main.innerHTML='<section class="notice"><p role="status">'+(saving?'Checking and saving the change…':'Checking requests and team progress…')+'</p></section>'
    try{
      const d=checkRoster(await call(p))
      if(saving) ensure(d.version>p.version)
      data=d
      if(d.team_size) await sync()
      render(outcome(p))
    }catch(e){
      data=null
      const text=e.code==='PT409'?'The team or a request has changed. Refresh and check the current list before continuing.':
        e.code==='42501'?'Only the coordinator can manage reviewers. Sign in with your approved account.':
        'The server could not confirm this action. Refresh to check the current status before trying again.'
      main.innerHTML='<section class="notice"><h1>Check reviewer status</h1><p role="alert">'+h(text)+'</p>'+
        btn('refresh','Refresh','primary')+button('study','My screening','plain')+'</section>'
    }finally{setBusy(false)}
  }
  function open(){
    if(slot()!==1) return
    clear()
    route('reviewers')
    return refresh()
  }
  async function action(op,el){
    if(isBusy()) return
    if(op==='request') return access('request')
    if(slot()!==1) return
    if(op==='refresh') return refresh()
    if(!data) return
    if(op==='copy'){
      const input=$('inviteLink')
      try{await navigator.clipboard.writeText(input.value)
        msg('Reviewer link copied.')}
      catch{input.focus()
        input.select()
        msg('Copy the selected reviewer link.')}
      return
    }
    if(op==='commit'){
      if(!proposal||!modal.open||($('ack')&&!$('ack').checked)) return
      const p=proposal
      proposal=null
      modal.close()
      return refresh(p)
    }
    return prepare(op,el)
  }
  return {access,action,open,clear}
}
