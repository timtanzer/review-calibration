// Read coordinator files in memory. Only IDs and the source checksum leave the browser.
const plans={
  3:['ARAB1-7170871c59aa','427fd02683a035a9122e01c41eeb81c301d8fc40a93e5db1544f529095725d50'],
  4:['ARABC1-cae4aa6b8d34','d2652afe99235ed67b350bb0bd5d499afbcc76217f8fa20f0948c42db84a5d97']
}
export class ReleaseError extends Error{}
const check=(ok,note)=>{if(!ok) throw new ReleaseError(note)}
export const isID=id=>typeof id==='string'&&/^[APS][0-9-]{4,7}$/.test(id)
const utf8=bytes=>{
  check(bytes.byteLength<=32*1024*1024,'Select the original CSV file, up to 32 MB.')
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
  catch{throw new ReleaseError('Save the CSV as UTF-8 and try again.')}
}
export async function sha(bytes){
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
}
function rows(input,maxCols){
  check(!input.includes('\0'),'The file contains invalid characters.')
  const out=[]
  let row=[],field='',quoted=false,end=false
  for(let i=0;i<=input.length;i++){
    const c=input[i]
    if(quoted){
      check(c!=null,'A quoted field is incomplete.')
      if(c!=='"') field+=c
      else if(input[i+1]==='"'){field+='"'
        i++}
      else{quoted=false
        end=true}
    }else if(c==null||c===','||c==='\n'||c==='\r'){
      if(c==null&&!row.length&&!field&&!end) break
      row.push(field)
      check(row.length<=maxCols,'The file has extra columns. Check the file format.')
      field=''
      end=false
      if(c!==','){
        if(c==='\r'&&input[i+1]==='\n') i++
        out.push(row)
        check(out.length<=8402,'The file is larger than the study library.')
        row=[]
      }
    }else if(!end&&c==='"'&&!field) quoted=true
    else{
      check(!end&&c!=='"','Check the quotation marks in the CSV file.')
      field+=c
    }
  }
  return out
}
export async function readIDs(bytes,pasted=false){
  const raw=utf8(bytes).trim()
  let ids
  if(pasted){
    ids=raw.split(/[,\s]+/u)
    if(ids[0]==='record') ids.shift()
  }else{
    const all=rows(raw,1)
    if(all[0]?.[0]==='record') all.shift()
    ids=all.map(r=>r[0].trim())
  }
  check(ids.length>0&&ids.length<=8401&&ids.every(isID),'Use study record IDs only. For CSV files, supply a single record column.')
  check(new Set(ids).size===ids.length,'This list contains duplicate IDs. Check the original list and remove the duplicates.')
  return {ids,source_sha256:await sha(bytes)}
}
function table(bytes,names){
  const all=rows(utf8(bytes),names.length)
  const header=all.shift()
  check(header?.length===names.length&&names.every(k=>header.includes(k)),'Use the original column names from the confirmed exclusion pool.')
  return all.map((r,i)=>{
    check(r.length===header.length,'Check row '+(i+2)+' for missing or extra fields.')
    return Object.fromEntries(header.map((k,j)=>[k,r[j]]))
  })
}
function coded(r){
  const body=r.match(/^E(?:[1-9]|1[01])[\s:.,-]+(.+)$/su)?.[1]
  return r===r.trim()&&!!body&&/\p{L}/u.test(body)&&!/\bE\d+\b/i.test(body)
}
export async function readPool(bytes,keyBytes,size){
  const plan=plans[size]
  check(plan&&await sha(keyBytes)===plan[1],'Choose the unchanged Remainder key.csv for plan '+(size===3?'AB':'ABC')+' in the private kit.')
  // Read the historical reviewer column names from the verified private key.
  const keyFields=utf8(keyBytes).split(/\r?\n/,1)[0].split(',')
  const lead=keyFields[4].slice('main_'.length).toLowerCase()
  const sides=[lead,'model']
  const fields=[...keyFields,'criteria',...sides.flatMap(name=>['decision','reason','issue'].map(k=>name+'_'+k))]
  const key=new Map(table(keyBytes,keyFields).map(r=>[r.record,r]))
  const ids=[],seen=new Set()
  for(const [index,row] of table(bytes,fields).entries()){
    const base=key.get(row.record),message='Check row '+(index+2)+' of the confirmed pool. '
    check(base&&isID(row.record)&&!seen.has(row.record),message+'The ID is duplicated or outside this plan.')
    check(row.batch===plan[0]&&row.criteria==='v1.2'&&keyFields.every(k=>base[k]===row[k]),
      message+'The allocation, batch, flags, or criteria differ from the original.')
    check(sides.every(k=>row[k+'_decision']==='Exclude'&&!row[k+'_issue']&&coded(row[k+'_reason'])),
      message+'Both assessments must have a valid exclusion reason and no outstanding issues.')
    seen.add(row.record)
    ids.push(row.record)
  }
  return {ids:ids.sort(),source_sha256:await sha(bytes)}
}
export function auditLog(draw){
  const header='record,draw_id,reviewer,date,independent_decision,reason,full_text_retrieved,final_referral_decision,full_text_outcome,error_type,action,resolution_date'
  check(draw.every(isID),'The audit log could not be verified.')
  return '\uFEFF'+[header,...draw.map((id,i)=>id+',D'+String(i+1).padStart(3,'0')+','.repeat(10))].join('\r\n')+'\r\n'
}
