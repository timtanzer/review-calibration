// Content comes exclusively from the enrolled reviewer's Supabase session.
export function guideView({root,guide,sheet,id,html,button,icon,onReturn}) {
  const assignment=guide.assignments?.[String(sheet.slot)]
  const status=sheet.team_size?guide.teams?.[String(sheet.team_size)]:
    sheet.submitted_at?'Your calibration is complete. Recruitment is open. Assigned records will appear in My screening once the team is confirmed and the coordinator opens the round.':guide.teams?.open
  const all=guide.sections.map(s=>s.id==='screening' && assignment && status?
    {...s,blocks:[{title:'Your assignment',paragraphs:[assignment,status]},...s.blocks]}:s)
  const here=all.findIndex(s=>s.id===id)
  const section=all[here]
  const n=sheet.decisions.length
  const launch=button('returnToWork',onReturn+' '+icon('right'),'primary')
  const saveCheck=sheet.submitted_at?'':button('checkSave','Test automatic saving','link')
  const nav=(s,txt,klass='topic',block='')=>button('topic',html(txt),klass,
    'data-topic="'+html(s.id)+'" data-block="'+block+'" '+(s.id===id?'aria-current="page"':''))
  const menu=all.map((s,i)=>([0,3,5,8].includes(i)?
    '<h3>'+({0:'Getting started',3:'Finding evidence',5:'Study selection',8:'Analysis'})[i]+'</h3>':'')+
    nav(s,s.title)).join('')
  const table=t=>'<div class="scrollTable" tabindex="0"><table><thead><tr>'+
    t.headers.map(h=>'<th scope="col">'+html(h)+'</th>').join('')+'</tr></thead><tbody>'+
    t.rows.map(r=>'<tr>'+r.map((c,i)=>i?'<td>'+html(c)+'</td>':'<th scope="row">'+html(c)+'</th>').join('')+'</tr>').join('')+
    '</tbody></table></div>'
  // Only the public registration has an external link. Escape every guide field.
  const paragraph=p=>p==='DOI 10.17605/OSF.IO/NZGV7'?
    '<p><a class="osf-link" href="https://doi.org/10.17605/OSF.IO/NZGV7" target="_blank" rel="noopener noreferrer">'+html(p)+'</a></p>':
    '<p>'+html(p)+'</p>'
  const render=(b,i)=>{
    const copy=(b.paragraphs||[]).map(paragraph).join('')+
      (b.items?'<ul>'+b.items.map(p=>'<li>'+html(p)+'</li>').join('')+'</ul>':'')+
      (b.table?table(b.table):'')+(b.source?'<pre tabindex="0">'+html(b.source)+'</pre>':'')
    return b.source?'<details id="part'+i+'"><summary>'+html(b.title)+'</summary>'+copy+'</details>':
      '<section id="part'+i+'"><h2>'+html(b.title)+'</h2>'+copy+'</section>'
  }
  const progress=sheet.submitted_at?'Calibration submitted':n+' of 15 decisions saved'
  root.innerHTML=`<div class="guidebar"><div><span class="eyebrow">Reviewer guide</span>
    <span class="guide-date">${html(guide.date)}</span></div><div class="actions"><span class="small">${progress}</span>${launch}</div></div>
    <div class="guidegrid"><nav class="sidenav" aria-label="Guide contents">
      <label for="findGuide" class="visuallyHidden">Search the guide</label>
      <input type="search" id="findGuide" placeholder="Search the guide" autocomplete="off" maxlength="100">
      <div id="guideHits" role="region" aria-label="Search results" hidden></div>
      <div id="topicMenu">${menu}</div>
      <label for="mobileTopic" class="visuallyHidden">Go to section</label>
      <select id="mobileTopic">${all.map(s=>'<option value="'+html(s.id)+'" '+(s===section?'selected':'')+'>'+html(s.title)+'</option>').join('')}</select>
    </nav><div class="reading">
      <div class="readHead"><span class="eyebrow">Section ${here+1} of ${all.length}</span>
        ${button('printSection','Print section','link')}</div>
      <h1>${html(section.title)}</h1><p class="introText">${html(section.summary)}</p>
      ${section.id==='start'?'<div class="starter">'+nav(all[1],'Read the criteria','plain')+(assignment?nav(all.find(x=>x.id==='screening'),'Your screening plan','link'):'')+saveCheck+'</div>':''}
      ${section.blocks.map(render).join('')}
      <div class="guideBottom">${here?nav(all[here-1],'‹ '+all[here-1].title,'link'):'<span></span>'}
        ${here<all.length-1?nav(all[here+1],all[here+1].title+' ›','link'):launch}</div>
    </div></div>`
  const find=root.querySelector('#findGuide')
  const hits=root.querySelector('#guideHits')
  const topicMenu=root.querySelector('#topicMenu')
  const picker=root.querySelector('#mobileTopic')
  const terms=x=>x.normalize('NFKD').toLocaleLowerCase('en-AU').replace(/(\d),(?=\d{3})/g,'$1')
  find.addEventListener('input',()=>{
    const q=terms(find.value.trim())
    hits.hidden=!q
    topicMenu.hidden=!!q
    picker.hidden=!!q
    if(!q){hits.replaceChildren();return}
    const words=q.split(/\s+/)
    const found=[]
    for(const s of all) {
      const matches=str=>words.every(w=>terms(str).includes(w))
      const titleMatch=matches(s.title+' '+s.summary)
      if(titleMatch) found.push(nav(s,s.title,'topic'))
      s.blocks.forEach((b,i)=>{
        const text=[b.title,...(b.paragraphs||[]),...(b.items||[]),...(b.table?.headers||[]),...(b.table?.rows.flat()||[])].join(' ')
        if(matches(text)) found.push(nav(s,b.title+' · '+s.title,'topic',i))
      })
    }
    hits.innerHTML='<p role="status" class="small">'+(found.length ? found.length+(found.length===1?' match':' matches'):'No matches. Try a shorter term.')+'</p>'+found.join('')
  })
}
