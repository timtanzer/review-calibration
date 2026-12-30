// Private study screens. Access, assignments, release times, and locks are enforced by the database.
const $=id=>document.getElementById(id)
const count=n=>n.toLocaleString('en-AU')
const label=q=>({test:'Check automatic saving',A:'Block A',B:'Block B',C:'Block C',repeat:'Repeat assessments',remainder:'Remaining records'})[q]||
  (q.startsWith('audit')?'Exclusion audit':'Full text')+q.replace(/^(audit|fulltext)/,'').replaceAll('-',' ')
const reportStatuses=['Unavailable','Unresolved']
const validKey=q=>typeof q==='string'&&/^(test|A|B|C|repeat|remainder|(?:fulltext|audit)[a-z0-9-]*)$/.test(q)
const valid=n=>Number.isSafeInteger(n)&&n>=0
const requireOk=value=>{if(!value) throw Error('Study response could not be confirmed')}
const same=(a,b)=>a.choice===b.choice&&(a.reason||null)===(b.reason||null)
const fmt=s=>s<60?s+' sec':Math.floor(s/60)+' min '+s%60+' sec'
const edition='AV11-20261223-15124-01'
const credit='The review uses the 15,124 records in search v1.1, compiled from 17 to 23 December 2026. Records may have changed since then. PubMed data. Courtesy of the U.S. National Library of Medicine. Abstracts may be protected by copyright. Use only within this review.'

const fixedAstra={edition,model:'gpt-6.3-astra',effort:'ultra',prompt_sha256:'e41cebf639201541ef58bd7da0febde0063aed03e0acdee4b1f0fbf74a5e25ba'}
const sha256Field=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
export function checkModelImport(doc){
  requireOk(doc&&Object.keys(doc).sort().join(',')==='edition,effort,model,prompt_sha256,rows')
  requireOk(doc.edition===edition&&doc.model===fixedAstra.model&&doc.effort===fixedAstra.effort)
  requireOk(doc.prompt_sha256===fixedAstra.prompt_sha256||doc.prompt_sha256===reassessmentPrompt)
  requireOk(Array.isArray(doc.rows)&&doc.rows.length>=1&&doc.rows.length<=13407)
  const seen=new Set()
  for(const row of doc.rows){
    requireOk(row&&Object.keys(row).sort().join(',')==='decision,input_sha256,output_sha256,phase,reason,record,technical_fail')
    const id=row.record, item=id+'/'+row.phase
    requireOk(typeof id==='string'&&/^X[0-9]{5}$/.test(id)&&Number(id.slice(1))>0&&Number(id.slice(1))<=15124&&
      (row.phase==='main'||row.phase==='repeat'&&doc.prompt_sha256===fixedAstra.prompt_sha256)&&!seen.has(item)&&typeof row.technical_fail==='boolean'&&
      sha256Field(row.input_sha256)&&sha256Field(row.output_sha256)&&
      (row.decision==='Retain'&&row.reason===''||row.decision==='Exclude'&&!row.technical_fail&&
       typeof row.reason==='string'&&/^E([1-9]|1[0-3])$/.test(row.reason)))
    seen.add(item)
  }
  return doc.rows
}
const reassessmentPrompt='5d0c7ad1ad1fa499fde8501b4149357ce07c318875fec934877f19e033b236ba'
export function checkReassessment(doc){
  requireOk(doc&&Object.keys(doc).sort().join(',')==='prompt_sha256,rows'&&doc.prompt_sha256===reassessmentPrompt)
  requireOk(Array.isArray(doc.rows)&&doc.rows.length>0&&doc.rows.length<=mainTotal)
  const seen=new Set()
  for(const row of doc.rows){
    requireOk(row&&Object.keys(row).sort().join(',')==='decision,input_sha256,output_sha256,reason,record')
    const k=row.record
    requireOk(typeof k==='string'&&/^X[0-9]{5}$/.test(k)&&Number(k.slice(1))>0&&Number(k.slice(1))<=15124&&!seen.has(k)&&
      sha256Field(row.input_sha256)&&sha256Field(row.output_sha256)&&
      (row.decision==='Retain'&&row.reason===''||row.decision==='Exclude'&&typeof row.reason==='string'&&/^E([1-9]|1[0-3])$/.test(row.reason)))
    seen.add(k)
  }
  return {op:'store',prompt_sha256:reassessmentPrompt,rows:doc.rows}
}
export function checkModelTotals(d){
  requireOk(d&&['main','validation','remainder','repeat'].every(k=>valid(d[k]))&&d.validation+d.remainder===d.main&&
    d.validation<=2649&&d.remainder<=10658&&d.repeat<=100&&d.repeat<=d.validation)
  return d
}

// Fixed text-matched set. Repeats are separate and never count as additional records.
const mainTotal=13196
export function modelBreakdown(x){
  requireOk(x&&['main','total','retained','excluded','technical_failures'].every(k=>valid(x[k]))&&
    x.total===mainTotal&&x.main<=x.total&&x.retained+x.excluded===x.main&&x.technical_failures<=x.retained)
  const extra=['reassessed','changed','original_retained','original_excluded']
  if(extra.some(k=>k in x)){
    requireOk(extra.every(k=>valid(x[k]))&&x.changed<=x.reassessed&&x.reassessed<=x.original_retained&&
      x.original_retained===x.retained+x.changed&&x.original_excluded+x.changed===x.excluded)
  }
  return x
}
function displayPercent(n,den){
  if(!den||!n) return '0%'
  if(n===den) return '100%'
  if(n/den<0.0005)return '&lt;0.1%'
  if(n/den>=0.9995)return '&gt;99.9%'
  return (100*n/den).toLocaleString('en-AU',{maximumFractionDigits:1})+'%'
}
function sector(x){
  const point=(angle,r)=>[120+Math.sin(angle)*r,120-Math.cos(angle)*r].map(n=>n.toFixed(3))
  const frac=x.retained/x.main,angle=2*Math.PI*frac
  const label=(n,theta,fraction)=>{
    if(fraction<0.115)return ''
    const [cx,cy]=point(theta,fraction===1?0:fraction<0.25?62:45)
    return '<text x="'+cx+'" y="'+cy+'" class="pieNumber'+(fraction<0.25?' narrow':'')+'">'+count(n)+'</text>'
  }
  let parts='<circle cx="120" cy="120" r="93" class="pieExcluded"/>'
  if(!x.excluded)parts='<circle cx="120" cy="120" r="93" class="pieKept"/>'
  else if(x.retained){
    const [x1,y1]=point(angle,93)
    parts+='<path class="pieKept" d="M 120 120 L 120 27 A 93 93 0 '+(frac>0.5?1:0)+' 1 '+x1+' '+y1+' Z"/>'
  }
  return parts+label(x.retained,angle/2,frac)+label(x.excluded,Math.PI+angle/2,1-frac)
}
export function modelGraph(d,chart=null){
  checkModelTotals(d)
  requireOk(d.main<=mainTotal)
  if(chart)modelBreakdown(chart)
  const split=chart?.main>0
  const percent=displayPercent(d.main,mainTotal)
  const lag=split&&chart.main<d.main
  const revised=split&&chart.reassessed>0
  const detail=split?(revised?'After reassessment. ':'')+'Retained '+count(chart.retained)+', excluded '+count(chart.excluded)+' of '+count(chart.main)+' screened.':''
  const comparison=revised?'<p class="small"><strong>After reassessment</strong> · '+count(chart.changed)+' of '+count(chart.reassessed)+' reassessed records moved to Exclude under the stricter rule.</p>'+
    '<details><summary>Original results</summary><p class="small">Retained '+count(chart.original_retained)+' ('+displayPercent(chart.original_retained,chart.main)+'). Excluded '+count(chart.original_excluded)+' ('+displayPercent(chart.original_excluded,chart.main)+').</p>'+
    '<p class="small">For the initial batch, Astra reassessed all retained records and carried forward the exclusions. Later records use v0.7 on the first reading and count once in both totals.</p></details>':''
  const metric=(c,t,v)=>'<div class="modelMetric"><span><i class="'+c+'"></i>'+t+'</span><strong>'+count(v)+'</strong><span>'+displayPercent(v,chart.main)+'</span></div>'
  const ring='<circle cx="120" cy="120" r="109" class="modelTrack"/>'+
    (d.main?'<circle cx="120" cy="120" r="109" pathLength="100" stroke-dasharray="'+(100*d.main/mainTotal).toFixed(5)+' 100" transform="rotate(-90 120 120)" class="modelArc"/>':'')
  const initial='<text x="120" y="111" class="modelBig">'+percent+'</text><text x="120" y="144" class="modelSmall">screened</text>'
  return '<div class="modelGraph"><svg aria-label="'+count(d.main)+' of '+count(mainTotal)+' screened. '+detail+'" role="img" viewBox="0 0 240 240">'+
    '<title>'+percent+' screened. '+detail+'</title>'+ring+(split?sector(chart):initial)+'</svg>'+
    '<div class="modelFigures"><div class="modelTitle">'+count(d.main)+' of '+count(mainTotal)+' screened</div>'+
    '<p class="small">'+(split?percent+' complete · ':'')+count(mainTotal-d.main)+' still to screen</p>'+
    (split?'<div class="modelLegend">'+metric('modelRetain','Retained',chart.retained)+metric('modelExclude','Excluded',chart.excluded)+'</div>'+
      comparison+(!revised||lag?'<p class="small">The ring shows progress. The pie shows outcomes for '+(lag?'a snapshot of '+count(chart.main)+' records':'screened records')+'.</p>':'')+
      (chart.technical_failures?'<p class="small">Retained includes '+count(chart.technical_failures)+' technical referrals.</p>':''):
      '<p class="small">'+(chart?'The breakdown appears after 50 saved assessments.':'You can view the totals without revealing individual decisions.')+'</p>')+
      '</div></div>'
}

// Estimate engaged reading time. Never count a hidden tab or the wait for a server response.
export function readingTimer(now=()=>performance.now()){
  let total=0,last=0,until=0,running=false
  const flush=t=>{if(running) total+=Math.max(0,Math.min(t,until)-last)
    last=t}
  function pause(){flush(now())
    running=false}
  function activity(){const t=now()
    flush(t)
    until=t+90000
    running=true}
  return {activity,pause,seconds(){flush(now())
    return Math.min(86400,Math.round(total/1000))},reset(){pause()
    total=0}}
}
export function studyWorkspace({main,modal,html:h,button,dialog,icon,stamp,jump,request,setBusy,route,context,active,isBusy}){
  let board=null, current=null, choosing=false, failure=null, compare=null, importing=false
  const btn=(a,t,cl='plain',attrs='')=>button('study:'+a,t,cl,attrs)
  const call=(op,props={})=>request('study',{p:{op,...props,criteria:context().materials.criteria}})
  const clock=readingTimer()
  const isTest=q=>q.queue==='test'
  const isText=q=>q.queue.startsWith('fulltext')
  const unsaved=()=>!!(choosing||failure||importing)
  const pause=()=>clock.pause()
  const tick=()=>{
    if(!active()||!current||current.summary.submitted_at||isBusy()||failure||document.hidden||!document.hasFocus()||modal.open) return pause()
    clock.activity()
  }
  for(const event of ['focus','pointerdown','keydown','pointermove','scroll','touchstart']) window.addEventListener(event,tick,{passive:true})
  window.addEventListener('blur',pause)
  document.addEventListener('visibilitychange',tick)
  modal.addEventListener('close',tick)
  function leave(){
    endSync()
    current=board=compare=failure=null
    choosing=false
    clock.reset()
  }
  function canLeave(){
    if(!unsaved()) return true
    if(choosing){
      if($('status')) $('status').textContent='Select a reason or cancel the change before leaving.'
      $('studyReason')?.focus()
    }else $('studyError')?.scrollIntoView({block:'nearest'})
    return false
  }
  function checkQueue(q,key){
    requireOk(q&&q.slot===context().sheet.slot&&validKey(q.queue)&&(!key||key===q.queue)&&
      valid(q.total)&&q.total>0&&valid(q.done)&&q.done<=q.total&&valid(q.version)&&
      (q.next==null||(valid(q.next)&&q.next>0&&q.next<=q.total))&&
      (!q.submitted_at||(q.done===q.total&&Date.parse(q.submitted_at)))&&
      typeof q.can_read==='boolean'&&typeof q.can_compare==='boolean')
    return q
  }
  function checkResult(r,queue,pos){
    const q=checkQueue(r.summary,queue),i=r.item
    requireOk(q.can_read&&i&&i.pos===pos&&pos>=1&&pos<=q.total&&typeof i.title==='string'&&typeof i.abstract==='string'&&valid(i.revision))
    if(i.revision){
      requireOk((isText(q)?['Include','Exclude','Pending',...reportStatuses]:['Retain','Exclude']).includes(i.choice)&&Date.parse(i.saved_at)&&
        (i.choice==='Exclude'?(isText(q)?!!i.reason:context().materials.reasons.includes(i.reason)):!i.reason))
    }else requireOk(!i.choice&&!i.reason)
    return r
  }
  function error(note){
    let target=$('studyError')
    if(!target){target=document.createElement('div')
      target.id='studyError'
      main.prepend(target)}
    target.setAttribute('role','alert')
    target.innerHTML='<div class="warning"><p>'+h(note)+'</p>'+btn('home','Check dashboard','plain')+'</div>'
    target.scrollIntoView({block:'nearest'})
  }
  async function busy(fn,fail){
    if(isBusy()||!active()) return
    pause()
    setBusy(true)
    for(const x of main.querySelectorAll('input')) if(!x.disabled){x.disabled=true
      x.dataset.loading='true'}
    try{await fn()}catch(e){
      if(fail) fail(e)
      else error('The server could not confirm this request. Check your connection and reopen My screening before continuing.')
    }finally{
      setBusy(false)
      for(const x of main.querySelectorAll('input[data-loading]')){x.disabled=false
        delete x.dataset.loading}
      tick()
    }
  }
  function progress(q){
    return '<div class="meter"><progress max="'+q.total+'" value="'+q.done+'"></progress><strong>'+count(q.done)+' of '+count(q.total)+(isText(q)?' completed':' saved')+'</strong></div>'
  }
  const forQ=q=>'data-queue="'+h(q.queue)+'"'
  function card(q){
    const locked=!!q.submitted_at
    const start=q.next||1
    const go=btn('open',(locked?'View records':q.done===q.total?'Review decisions':q.done?'Resume':'Start')+' '+icon('right'),locked?'plain':'primary',forQ(q)+' data-pos="'+start+'"')
    const blocked=q.available_at&&Date.parse(q.available_at)>Date.now()?'Available from '+stamp(q.available_at)+'.':
      locked?'Decisions stay hidden until the independent assessments and repeats are complete.':'This round is awaiting release.'
    return '<section class="batch"><div class="batchTitle"><h2>'+h(label(q.queue))+'</h2><span class="small">'+(locked?'Locked · '+h(stamp(q.submitted_at)):q.can_read?(q.done===q.total?'Ready to check':q.done?'In progress':'Ready'):'Waiting')+'</span></div>'+
      progress(q)+(!q.can_read?'<p class="small">'+h(blocked)+'</p>':'')+
      '<div class="actions">'+(q.can_read?go:'')+
      (q.can_read&&q.done===q.total&&!locked?btn('confirm','Submit decisions','plain',forQ(q)):'')+
      (q.can_compare?btn('compare','Compare decisions','primary',forQ(q)):'')+
      (locked&&q.can_read?btn('export','Download backup','plain',forQ(q)):'')+'</div></section>'
  }
  // Aggregate-only model progress. This has no access to a human decision or release.
  let syncFile=null,syncRows=new Map(),timer=null,reading=false
  function syncNote(msg){
    const notice=$('modelSyncNote')
    if(notice)notice.textContent=msg
  }
  function endSync(){
    if(timer!==null)window.clearInterval(timer)
    timer=null
    reading=false
    syncRows.clear()
    syncFile=null
  }
  function showSyncButton(){
    if($('modelSync'))$('modelSync').textContent=syncFile?'Stop syncing':'Sync a results file'
  }
  function scheduleRefresh(){
    if(typeof window.setInterval!=='function'||timer!==null||!window.document?.defaultView)return
    timer=window.setInterval(()=>{
      if(!active()||!$('modelProgress')||board?.slot!==1||current||context().sheet?.slot!==1){
        endSync()
        return
      }
      if(isBusy()||reading||modal.open)return
      if(syncFile)void readSync()
      else if(!document.hidden)void modelProgress(null,'tick')
    },60000)
    timer?.unref?.()
  }
  async function chooseSync(){
    if(context().sheet.slot!==1||board?.slot!==1||!$('modelSync')||current||!active()||isBusy())return
    if(syncFile){
      endSync()
      showSyncButton()
      scheduleRefresh()
      syncNote('File sync stopped. Saved assessments remain on the server.')
      return
    }
    const old=$('modelSync')
    try{
      const [handle]=await window.showOpenFilePicker({multiple:false,excludeAcceptAllOption:true,
        types:[{description:'Masked screening results',accept:{'application/json':['.json']}}]})
      if(!active()||context().sheet?.slot!==1||$('modelSync')!==old)return
      requireOk(handle.name==='Astra masked.json')
      syncFile=handle
      showSyncButton()
      await readSync()
    }catch(e){
      if(e?.name!=='AbortError')syncNote('Choose Astra masked.json or use the single upload option.')
    }
  }
  async function readSync(){
    if(!syncFile||isBusy()||reading)return
    const handle=syncFile
    reading=true
    try{
      const file=await handle.getFile()
      if(handle!==syncFile||isBusy()||!active()||!$('modelSync'))return
      requireOk(file.name==='Astra masked.json'&&file.size>0&&file.size<=6000000)
      const doc=JSON.parse(await file.text()),raw=checkModelImport(doc)
      if(handle!==syncFile||isBusy()||!active()||!$('modelSync'))return
      const updated=new Map(),added=[]
      for(const row of raw){
        const key=row.record+':'+row.phase,sig=doc.prompt_sha256+':'+JSON.stringify(row)
        requireOk(!syncRows.has(key)||syncRows.get(key)===sig)
        if(!syncRows.has(key))added.push(row)
        updated.set(key,sig)
      }
      for(const key of syncRows.keys())requireOk(updated.has(key))
      if(added.length){
        const ok=await modelProgress(new Blob([JSON.stringify({...fixedAstra,prompt_sha256:doc.prompt_sha256,rows:added})]),'sync')
        if(handle!==syncFile)return
        requireOk(ok)
      }
      syncRows=updated
      if(raw.length===mainTotal+91){
        endSync()
        scheduleRefresh()
        showSyncButton()
        syncNote('Sync complete. The saved total includes every planned assessment.')
      }else{
        syncNote('Syncing new assessments from the selected file every minute while this dashboard stays open.')
      }
    }catch(e){
      if(handle!==syncFile)return
      syncNote('Sync interrupted. The same file will be checked again in one minute. Use Check progress to confirm saved totals.')
    }finally{reading=false}
  }
  let frame=0,showSplit=false,lastCounts=null
  function modelPanel(){
    endSync()
    frame++
    showSplit=false
    lastCounts=null
    return '<section class="coordinator modelCard"><div class="batchTitle"><h2>Astra screening</h2>'+
      btn('modelStatus','Check progress','plain')+'</div>'+
      '<div id="modelChart"></div>'+
      '<div class="modelTools">'+btn('modelSplit','Show retained and excluded','link','id="modelToggle" aria-controls="modelChart" aria-expanded="false"')+'</div>'+
      '<p id="modelProgress" role="status" class="small">Loading saved totals…</p>'+
      '<p class="small" role="status" id="modelSyncNote"></p>'+
      '<details><summary>Save private model results</summary>'+
      (typeof window.showOpenFilePicker==='function'?'<p class="small">Choose Astra masked.json to save new assessments each minute. Keep this tab on My screening. Leaving this page stops the sync.</p>'+btn('modelSync','Sync a results file','plain','id="modelSync"'):'')+
      '<p class="small">Use the masked v0.7 results file for new screening. The original decisions remain on record. If the upload stops, choose the same file again.</p>'+
      '<label for="modelFile">Private results file</label> <input type="file" id="modelFile" accept=".json,application/json">'+
      '<p class="small">Use the separate reassessment file only for records originally retained in the first batch.</p>'+
      '<label for="reassessmentFile">Reassessment file</label> <input type="file" id="reassessmentFile" accept=".json,application/json"></details></section>'
  }
  async function modelProgress(file,action='check'){
    const target=$('modelProgress'),chart=$('modelChart'),toggle=$('modelToggle')
    if(!target||!chart||!toggle||current||context().sheet.slot!==1||board?.slot!==1||!active()||isBusy()&&action!=='init') return
    const n=++frame
    const fresh=()=>n===frame&&active()&&$('modelProgress')===target&&context().sheet?.slot===1
    const rpc=async p=>checkModelTotals(await request('review_model',{p}))
    const say=(s,warning=false)=>{
      if(!fresh())return
      target.className=warning?'warning':'small'
      target.textContent=s
      target.setAttribute('role',warning?'alert':'status')
    }
    function draw(d,split){
      if(!fresh())return
      chart.innerHTML=modelGraph(d,split)
      lastCounts=d
      showSplit=Boolean(split)
      toggle.textContent=showSplit?'Hide outcome totals':'Show retained and excluded'
      toggle.setAttribute('aria-expanded',String(showSplit))
      say(count(d.main)+' records saved. Validation '+count(d.validation)+' · Remainder '+count(d.remainder)+' · Separate repeats '+count(d.repeat)+'.'+(split&&split.main<d.main?' Outcome totals refresh in groups of at least 50.':''))
    }
    if(action==='split'&&showSplit){draw(lastCounts,null);return}
    let confirmed=false
    const want=action==='split'||showSplit
    const task=async()=>{
      if(action!=='tick')say('Checking private progress…')
      let d=await rpc({op:'status'})
      if(!fresh()) return
      if(file&&action==='reassess'){
        requireOk(file.size>0&&file.size<=4000000)
        const p=checkReassessment(JSON.parse(await file.text()))
        if(!fresh())return
        say('Checking reassessments against saved records…')
        const saved=await request('review_model_reassessment',{p})
        requireOk(saved?.saved===p.rows.length)
        confirmed=true
        if(!fresh())return
        d=await rpc({op:'status'})
      }else if(file){
        requireOk(file.size>0&&file.size<=6000000)
        const doc=JSON.parse(await file.text()),rows=checkModelImport(doc)
        for(let i=0;i<rows.length;i+=200){
          if(!fresh())return
          say('Saving masked results. '+count(i)+' of '+count(rows.length)+' checked.')
          d=await rpc({op:'store',...fixedAstra,prompt_sha256:doc.prompt_sha256,rows:rows.slice(i,i+200)})
        }
        const final=await rpc({op:'status'})
        requireOk(['main','validation','remainder','repeat'].every(k=>final[k]>=d[k]))
        d=final
        confirmed=true
      }
      if(!fresh())return
      if(want){
        try{
          const pie=modelBreakdown(await request('review_model_chart',{}))
          if(pie.main>d.main) d=await rpc({op:'status'})
          requireOk(pie.main<=d.main)
          return draw(d,pie)
        }catch{
          draw(d,null)
          say('The outcome totals could not be checked. Try again in a moment.',true)
          return
        }
      }
      draw(d,null)
      if(confirmed&&action==='reassess')say('Reassessments saved. '+count(d.main)+' records screened. Select Show retained and excluded to view the revised totals.')
    }
    const fail=()=>say(file?'Save interrupted. Check progress before retrying the same masked results file.':'Progress unavailable. Try again after signing in.',true)
    if(['init','tick'].includes(action))await task().catch(fail)
    else await busy(task,fail)
    const field=action==='reassess'?'reassessmentFile':'modelFile'
    if(file&&fresh()&&$(field)) $(field).value=''
    return fresh()&&confirmed
  }
  function renderBoard(note=''){
    const {sheet}=context(), mine=board.queues.filter(q=>!isTest(q))
    const test=board.queues.find(isTest)
    const stage=sheet.submitted_at?'Calibration submitted':'Calibration · '+sheet.decisions.length+' of 15'
    const intro=mine.length?'Resume at your first unfinished record. You can edit saved decisions until you submit each batch.':
      !sheet.submitted_at?'Start with the 15 practice cases. Your study assignments will appear here when the round opens.':
      !board.team_size?(sheet.slot===1?'Your calibration is complete. Open Manage reviewers to approve requests and prepare the team.':'Your calibration is complete. You can close this page and return when the team is confirmed.'):
      (sheet.slot===1?'The team is confirmed. Compare calibration decisions before you release screening.':'Your calibration is complete. Compare the practice cases with the team before screening begins.')
    const team=board.progress.filter(q=>!isTest(q))
    const lead=sheet.slot===1
    main.innerHTML='<section class="workdesk"><div class="topline"><span class="eyebrow">Reviewer '+sheet.slot+'</span>'+btn('home','Refresh','link')+'</div>'+
      '<h1>My screening</h1><p class="small">15,124 records · 3,000 in validation · 12,124 remaining</p><p class="lead">'+h(intro)+'</p>'+
      (note?'<p class="studyNote" role="status">'+h(note)+'</p>':'')+'<div id="studyError"></div>'+
      '<div class="workspaceLinks">'+button('returnToWork',h(stage)+' '+icon('right'),sheet.submitted_at?'plain':'primary')+button('plan','Your screening plan','link')+(lead?button('manage','Manage reviewers',board.opened?'plain':'primary')+button('releases','Manage releases',board.opened?'primary':'plain'):'')+'</div>'+
      mine.map(card).join('')+
      (lead?'<section class="coordinator"><div class="batchTitle"><h2>Team progress</h2><span class="small">'+
        (board.team_size?board.team_size+' reviewers':'Recruitment open')+'</span></div>'+
      (team.length?'<p class="small">Only completion counts are shown here.</p>'+team.map(q=>'<div class="teamLine"><strong>Reviewer '+q.slot+' · '+h(label(q.queue))+'</strong>'+progress(q)+'<span class="small">'+(q.submitted_at?'Locked':'Open')+'</span></div>').join(''):
        '<p>No study batches have opened yet.</p>')+
      '<p class="small library">'+count(board.loaded)+' of 15,124 library records loaded privately.</p>'+
      (board.loaded<15124&&!board.opened?'<details><summary>Prepare the study library</summary><p class="small">Choose Study library.json from the current private coordinator kit. The reviewer, audit, and model files belong to the same draw. Uploading does not release assignments. You can resume an interrupted upload with the same file.</p><label for="library">Private library file</label><input type="file" accept=".json" id="library"><div id="uploadState" role="status"></div></details>':'')+'</section>':'')+
      (lead?modelPanel():'')+
      (test?'<section class="testPanel"><div><h2>Check automatic saving</h2><p class="small">Two fictional examples. These decisions stay separate from your calibration and the study.</p></div>'+btn('open','Open test','plain',forQ(test)+' data-pos="'+(test.next||1)+'"')+'</section>':'')+
      '<p class="small">Sign out on shared devices. Keep any downloaded backups private.</p></section>'
    if(lead){scheduleRefresh()
      void modelProgress(null,'init')}
    jump()
  }
  async function dashboard(note=''){
    if(isBusy()) return
    leave()
    route('screening')
    main.innerHTML='<section class="notice"><p role="status">Checking saved progress…</p></section>'
    await busy(async()=>{
      const d=await call('dashboard')
      requireOk(d.edition===edition&&d.slot===context().sheet.slot&&[null,4].includes(d.team_size)&&valid(d.loaded)&&d.loaded<=15124&&
        Array.isArray(d.queues)&&Array.isArray(d.progress)&&(d.slot===1||!d.progress.length))
      d.queues.forEach(q=>checkQueue(q))
      board=d
      renderBoard(note)
    })
  }
  function renderItem(reset=true,note=''){
    const {summary:q,item:i}=current, test=isTest(q),full=isText(q),locked=!!q.submitted_at
    const {materials}=context()
    const selected=choosing?'Exclude':i.choice
    const available=full?['Include','Exclude','Pending']:['Retain','Exclude']
    const actions=available.map((name,n)=>btn('choose',(name==='Pending'?'':icon(name==='Include'?'Retain':name))+name+'<kbd>'+(n+1)+'</kbd>',name==='Exclude'?'exclude':'retain',
      'data-choice="'+name+'" aria-pressed="'+(selected===name)+'" '+(locked?'disabled':''))).join('')
    const reason=full?
      '<input type="text" id="studyReason" maxlength="300" placeholder="Reason from the full-text criteria" value="'+h(i.reason||'')+'" '+(locked?'disabled':'')+'>'+(!locked?btn('fullReason','Save exclusion','plain'):''):
      '<select id="studyReason" '+(locked?'disabled':'')+'><option value="" disabled '+(choosing?'selected':'')+'>Select a reason</option>'+
        materials.reasons.map(r=>'<option value="'+h(r)+'" '+(r===i.reason?'selected':'')+'>'+h(r==='E6 background'?'E6 background · Meta-analysis of underlying prevalence only':r)+'</option>').join('')+'</select>'
    const status=failure?'Save unconfirmed':locked?'Submitted · Read only':choosing?'Choose a reason to save this exclusion.':
      i.revision?(full&&i.choice==='Pending'?'Saved as Pending · ':'Saved · ')+stamp(i.saved_at):'Your decision saves automatically.'
    const hint=full?'Read the report in private study storage. Choose Pending while checks are ongoing.':'If in doubt, choose Retain. Select a reason for every exclusion.'
    const tip=test?'Fictional test only. No study record will change.':full?'Use the full report, including any supplements. The abstract alone is insufficient.':''
    main.innerHTML='<div class="studyView"><div class="topline">'+btn('home',icon('left')+' My screening','link')+
      '<span class="eyebrow">'+h(label(q.queue))+'</span></div>'+progress(q)+
      (tip?'<p class="studyNote">'+tip+'</p>':'')+(note?'<p class="studyNote" role="status">'+h(note)+'</p>':'')+
      '<section class="paper"><article><div class="flag"><span>'+h(full&&i.record?i.record:label(q.queue))+'</span> Record '+count(i.pos)+' of '+count(q.total)+'</div>'+
      '<h1 dir="auto">'+h(i.title)+'</h1><h2 class="eyebrow">Abstract</h2>'+
      (i.abstract?'<p class="abstract" dir="auto">'+h(i.abstract)+'</p>':'<p class="absent">'+(full?'No abstract supplied.':'No abstract supplied. Use the title alone. Exclude only if the title gives a clear reason.')+'</p>')+
      '</article><aside><div class="decisionBlock"><h2>Your decision</h2><p class="hint">'+hint+'</p><div class="choices">'+actions+'</div>'+
      (selected==='Exclude'?'<label for="studyReason">Exclusion reason</label>'+reason+
        (choosing?btn('cancel','Cancel change','link cancel'):'<p class="reasonText">'+h(i.reason)+'</p>'):'')+
      (full&&!choosing?'<details class="reportOptions" '+(reportStatuses.includes(i.choice)?'open':'')+'><summary>After retrieval and verification</summary>'+
        '<p class="small">If the report could not be obtained, use Unavailable. If eligibility remains uncertain, use Unresolved.</p>'+
        reportStatuses.map(t=>btn('report',t,'plain','data-choice="'+t+'" aria-pressed="'+(t===i.choice)+'" '+(locked?'disabled':''))).join('')+'</details>':'')+
      '<div id="status" role="status">'+(!choosing&&i.revision&&!failure?icon(locked?'lock':'Retain'):'')+h(full&&reportStatuses.includes(i.choice)&&!choosing&&!failure?i.choice+' · '+status:status)+'</div>'+
      '<div id="studyError" role="alert"></div>'+
      (i.revision&&!choosing&&!failure?btn('history','Decision history','link cancel'):'')+
      '<div class="studyMove">'+btn('prev',icon('left')+' Previous','plain',i.pos===1?'disabled':'')+
      btn('next',(i.pos===q.total?'Finish':'Next')+' '+icon('right'),'primary')+'</div>'+
      '</div></aside></section><div class="jumpRow"><div><label for="jumpPos">Go to record</label><input id="jumpPos" type="number" min="1" max="'+q.total+'" value="'+i.pos+'">'+btn('jump','Go')+'</div>'+
      (q.next&&q.next!==i.pos?btn('first','First unfinished ('+count(q.next)+')','link'):'')+
      (q.done===q.total&&!test&&!locked?btn('confirm','Submit decisions','primary',forQ(q)):'')+'</div>'+
      '<p class="small">Use '+(full?'1, 2, or 3':'1 or 2')+' to decide and the arrow keys to navigate. Wait for Saved before leaving. Active time pauses when you leave this tab or after 90 seconds without activity.</p>'+
      (test?'':'<p class="small credit">'+credit+'</p>')+'</div>'
    if(reset) jump()
    if(choosing) $('studyReason').focus()
    if(failure){
      $('studyError').innerHTML='<div class="warning"><p>'+h(failure.note)+'</p>'+btn('recover','Check saved version','primary')+'</div>'
      for(const e of document.querySelectorAll('main button:not(#studyError button),main select,main input,#user button:not([data-act="rules"])')) e.disabled=true
      $('studyError').scrollIntoView({block:'nearest'})
    }
  }
  async function open(queue,pos){
    if(!validKey(queue)||!valid(pos)||pos===0) return
    await busy(async()=>{
      const got=checkResult(await call('get',{queue,pos}),queue,pos)
      current=got
      failure=compare=null
      choosing=false
      clock.reset()
      renderItem()
    })
  }
  async function choose(choice,reason=null){
    if(!current||failure||isBusy()) return
    const {summary:q,item:i}=current
    if(q.submitted_at) return
    if(choice==='Exclude'&&!reason){
      if(i.choice==='Exclude'&&!choosing) return $('studyReason')?.focus()
      choosing=true
      renderItem(false)
      return
    }
    choosing=false
    if(same(i,{choice,reason})) return renderItem(false)
    pause()
    const {queue}=q, {pos}=i
    const args={queue,pos,revision:i.revision,choice,reason,seconds:clock.seconds()}
    if(isText(q)&&reportStatuses.includes(choice)) args.attempts_confirmed=true
    $('status').textContent='Saving…'
    await busy(async()=>{
      const result=checkResult(await call('save',args),queue,pos)
      requireOk(result.item.revision===i.revision+1&&same(result.item,args)&&result.summary.version>q.version)
      current=result
      clock.reset()
      renderItem(false)
    },e=>{
      failure={args,note:(e.code==='PT409'?'A newer decision exists. ':'The server did not confirm your change. ')+
        'You selected '+choice+(reason?' ('+reason+')':'')+'. Check the saved version before continuing.'}
      renderItem(false)
    })
  }
  async function recover(){
    const {queue,pos}=failure.args
    await busy(async()=>{
      const result=checkResult(await call('get',{queue,pos}),queue,pos)
      const match=same(failure.args,result.item)
      if(match) clock.reset()
      current=result
      failure=null
      for(const b of document.querySelectorAll('#user button')) b.disabled=false
      renderItem(false,match?'The server confirmed your decision.':'This is the latest saved version. Review it and choose again if necessary.')
    },()=>{
      $('studyError').querySelector('p').textContent='Still unable to check this record. Restore your connection and try again, or reload the site and verify your last decision.'
    })
  }
  function qByName(key){
    const q=current?.summary.queue===key?current.summary:board.queues.find(x=>x.queue===key)
    return checkQueue(q,key)
  }
  async function submit(q){
    modal.close()
    let ok=false
    await busy(async()=>{
      const result=checkQueue(await call('submit',{queue:q.queue,version:q.version}),q.queue)
      requireOk(result.submitted_at&&result.done===q.total)
      ok=true
    },()=>{
      failure=null
      current=null
      main.innerHTML='<section class="notice"><h1>Check submission</h1><p>The server did not confirm this submission. Reload your progress and check whether the batch is locked before trying again.</p>'+btn('home','Check dashboard','primary')+'</section>'
    })
    if(ok) return dashboard(label(q.queue)+' submitted. Your decisions are locked.')
  }
  async function history(){
    const q=current.summary, i=current.item
    await busy(async()=>{
      const result=await call('history',{queue:q.queue,pos:i.pos})
      requireOk(result.rows.length>=i.revision)
      const body=result.rows.map(r=>'<li><strong>'+h(r.choice)+'</strong>'+(r.reason?' · '+h(r.reason):'')+'<br><span class="small">'+h(stamp(r.saved_at))+'</span></li>').join('')
      dialog('Decision history','<p>Record '+i.pos+' · '+h(label(q.queue))+'</p><ol class="versionList">'+body+'</ol>'+
        '<p class="small">Estimated active time recorded through your last save is '+h(fmt(i.seconds||0))+'.</p>')
    })
  }
  function comparisonCount(q){
    if(q.compare_total===undefined) return q.total
    requireOk(q.queue==='remainder'&&q.slot===1&&q.can_compare&&q.submitted_at&&valid(q.compare_total)&&q.compare_total>0&&q.compare_total<q.total)
    return q.compare_total
  }
  async function fetchRows(q,op){
    const rows=[]
    const max=op==='export'?q.version:comparisonCount(q)
    while(rows.length<max){
      const res=await call(op,{queue:q.queue,offset:rows.length})
      requireOk(Array.isArray(res.rows)&&res.rows.length>0&&rows.length+res.rows.length<=max)
      if(op==='export'){
        const next=checkQueue(res.summary,q.queue)
        requireOk(next.submitted_at===q.submitted_at&&next.version===q.version)
      }
      if(op==='compare'&&q.compare_total!==undefined) requireOk(res.summary?.compare_total===max&&res.rows.every(x=>valid(x.pos)&&x.pos>0&&x.pos<=q.total))
      rows.push(...res.rows)
    }
    return rows
  }
  async function backup(q){
    await busy(async()=>{
      const rows=await fetchRows(q,'export')
      requireOk(new Set(rows.map(r=>r.pos)).size===q.total)
      const payload={schema:'adhd-screening-v2',criteria:context().materials.criteria,team_size:board.team_size,summary:q,rows}
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:'application/json'}))
      a.download='screening-'+q.queue+'-reviewer-'+q.slot+'-'+new Date().toISOString().slice(0,10)+'.json'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),10000)
    })
  }
  function showComparison(){
    const {q,rows,diff,page}=compare
    const decision=r=>r.choice!==r.peer_choice
    const reason=r=>!decision(r)&&r.reason!==r.peer_reason
    const subset=rows.filter(r=>decision(r)||reason(r)), n=rows.filter(decision).length
    const selected=diff?subset:rows
    const display=(r,name,key)=>'<div><span class="who">'+h(name)+'</span><strong>'+h(r[key+'choice'])+'</strong>'+(r[key+'reason']?'<small>'+h(r[key+'reason'])+'</small>':'')+'</div>'
    const controls='<div class="actions">'+btn('flip',diff?'Show all records':'Show differences ('+subset.length+')','primary')+
       btn('prior','Previous','plain',page?'':'disabled')+btn('more','Next','plain',(page+1)*25>=selected.length?'disabled':'')+
       '<span class="small">'+(selected.length?(page*25+1)+' to '+Math.min((page+1)*25,selected.length)+' of '+selected.length:'No differences')+'</span></div>'
    main.innerHTML='<section class="summary">'+btn('home',icon('left')+' My screening','link')+
      '<h1>'+h(label(q.queue))+' comparisons</h1><p class="lead">'+count(n)+' different decisions and '+count(subset.length-n)+' differences in exclusion reason alone.</p>'+
      (q.compare_total?'<p>'+count(q.compare_total)+' records have two human assessments. Astra comparisons are analysed separately.</p>':'')+
      '<p>Original decisions are locked. Record agreed outcomes separately after discussion.</p>'+controls+
      '<div class="headrow team team3"><div>Record</div><div>You</div><div>Second assessment</div><div>Comparison</div></div>'+
      '<ol class="entries">'+selected.slice(page*25,(page+1)*25).map(r=>'<li class="entry team team3"><div class="title"><span>'+h(r.record)+'</span>'+h(r.title)+'</div>'+
        display(r,'You','')+display(r,'Reviewer '+r.peer_slot,'peer_')+
        '<div class="'+(decision(r)||reason(r)?'different':'match')+'">'+(decision(r)?'Different outcome':reason(r)?'Different reason':'Match')+'</div></li>').join('')+'</ol></section>'
    jump()
  }
  async function compareQueue(q){
    await busy(async()=>{
      const rows=await fetchRows(q,'compare')
      requireOk(new Set(rows.map(r=>r.pos)).size===comparisonCount(q))
      compare={q,rows,diff:true,page:0}
      showComparison()
    })
  }
  async function loadLibrary(file){
    if(board.slot!==1||!file||isBusy()||importing) return
    importing=true
    const ui=$('uploadState')
    const done=board.loaded
    await busy(async()=>{
      ui.textContent='Checking the private library…'
      const raw=await file.arrayBuffer()
      const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',raw))
      const hash=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('')
      if(hash!=='0e215b480406a88d3a66f1ea0deef0927695072fa7de8d25dadaa384947666e1'){
        ui.textContent='This file differs from the approved screening library. No records uploaded.'
        return
      }
      const rows=JSON.parse(new TextDecoder().decode(raw))
      requireOk(Array.isArray(rows)&&rows.length===15124)
      // Only complete, verified batches are stored. Repeat the final incomplete boundary if necessary.
      for(let offset=Math.floor(board.loaded/100)*100;offset<rows.length;offset+=100){
        const resp=await call('import',{edition,rows:rows.slice(offset,offset+100)})
        requireOk(valid(resp.loaded)&&resp.loaded>=Math.min(offset+100,rows.length)&&resp.loaded>=board.loaded&&resp.loaded<=15124)
        board.loaded=resp.loaded
        ui.textContent=count(resp.loaded)+' of 15,124 stored. Keep this tab open.'
      }
      requireOk(board.loaded===rows.length)
    },()=>{
      ui.textContent='Upload interrupted. Select the same file to resume. The server verifies each batch.'
    })
    importing=false
    if($('library')) $('library').value=''
    if(done<15124&&board.loaded===15124) await dashboard('All 15,124 records are stored privately. Screening remains closed until the coordinator opens the round.')
  }
  function change(e){
    if(isBusy()||failure) return
    if(e.target.id==='modelFile'&&e.target.files?.[0]) return modelProgress(e.target.files[0])
    if(e.target.id==='reassessmentFile'&&e.target.files?.[0]) return modelProgress(e.target.files[0],'reassess')
    if(e.target.id==='library') return loadLibrary(e.target.files[0])
    if(!current||e.target.id!=='studyReason') return
    if(!isText(current.summary)&&context().materials.reasons.includes(e.target.value)) return choose('Exclude',e.target.value)
  }
  main.addEventListener('input',e=>{
    if(active()&&current&&isText(current.summary)&&e.target.id==='studyReason'&&!isBusy()){
      choosing=true
      $('status').textContent='Save the exclusion or cancel the change.'
      if(!main.querySelector('[data-act="study:cancel"]')) $('status').insertAdjacentHTML('beforebegin',btn('cancel','Cancel change','link cancel'))
    }
  })
  function key(e){
    if(isBusy()||failure||!current||modal.open||e.repeat||e.metaKey||e.altKey||e.ctrlKey) return
    if(e.target.id==='jumpPos'&&e.key==='Enter') return action('jump')
    if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)) return
    const choices=isText(current.summary)?['Include','Exclude','Pending']:['Retain','Exclude']
    if(['1','2','3'].includes(e.key)&&choices[Number(e.key)-1]){
      e.preventDefault()
      return choose(choices[Number(e.key)-1])
    }
    if(['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault()
      action(e.key==='ArrowLeft'?'prev':'next')
    }
  }
  function action(a,el){
    if(isBusy()) return
    if(a==='recover'&&failure) return recover()
    if(failure) return
    if(a==='choose') return choose(el.dataset.choice)
    if(['report','verifyReport'].includes(a)&&current&&isText(current.summary)&&!current.summary.submitted_at&&!choosing){
      const val=el.dataset.choice
      if(!reportStatuses.includes(val)) return
      if(a==='verifyReport'){
        if(!modal.open) return
        modal.close()
        return choose(val)
      }
      const why=val==='Unavailable'?'The report could not be obtained after documented retrieval attempts.':'Eligibility remains uncertain after the required verification attempts.'
      return dialog('Record '+val+'?','<p>'+why+' This completes the independent assessment without excluding the report. Use Pending if checks are ongoing.</p><div class="actions">'+
        button('close','Go back','plain')+btn('verifyReport','Confirm '+val,'primary','data-choice="'+val+'"')+'</div>')
    }
    if(a==='cancel'){
      choosing=false
      return renderItem(false)
    }
    if(a==='fullReason'){
      const reason=$('studyReason').value.trim()
      if(!reason){$('studyReason').focus()
        $('status').textContent='Give a reason for exclusion.'
        return}
      return choose('Exclude',reason)
    }
    if(!canLeave()) return
    if(a==='modelSync') return chooseSync()
    if(a==='modelSplit') return modelProgress(null,'split')
    if(a==='modelStatus') return modelProgress()
    if(a==='home') return dashboard()
    if(a==='open'){endSync();return open(el.dataset.queue,Number(el.dataset.pos))}
    if(a==='history') return history()
    if(a==='confirm'){
      const q=qByName(el.dataset.queue)
      pause()
      return dialog('Submit '+h(label(q.queue))+'?','<p>All '+count(q.total)+' decisions will be locked. You will no longer be able to edit this batch. Comparisons will remain private until the independent assessments are complete.</p><div class="actions">'+button('close','Keep reviewing','plain')+btn('lock','Submit and lock','primary',forQ(q))+'</div>')
    }
    if(a==='lock') return submit(qByName(el.dataset.queue))
    if(a==='export') return backup(qByName(el.dataset.queue))
    if(a==='compare') return compareQueue(qByName(el.dataset.queue))
    if(compare){
      if(a==='flip'){compare.diff=!compare.diff
        compare.page=0}
      if(a==='more') compare.page++
      if(a==='prior') compare.page--
      return showComparison()
    }
    if(!current) return
    const {summary:q,item:i}=current
    if(a==='jump'&&!$('jumpPos').reportValidity()) return
    if(a==='next'&&i.pos===q.total) return dashboard(q.next?'Check the unfinished records before submitting.':isTest(q)?'Both test decisions are saved.':'Check the batch and submit when you are ready.')
    const pos={first:q.next,prev:i.pos-1,next:i.pos+1,jump:Number($('jumpPos').value)}[a]
    if(valid(pos)&&pos>0&&pos<=q.total) return open(q.queue,pos)
  }
  return {action,change,key,dashboard,canLeave,leave,unsaved}
}
