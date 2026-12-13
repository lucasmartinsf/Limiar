const {isDeepStrictEqual:equal}=require('node:util')
const {randomUUID}=require('node:crypto')
const pending=new Map()
const resources=require('./recursos')
const fields={
 preference:'provider model effort',
 campaign:'opening narratorPreference people log notes photos board system title',
 person:'aliases entityId name role photo stats resources skills conditions items level event scene reserve capacity maximum efficiency regen flow discover bonds hp wounds fatigue milestones specialization dnd equipment creation physique relations progressMode awards',
 entry:'reward rewardEncounter explored turn message time i previous notes previousBoard createdBoard applied corrected correction healthAdjustment worldEdit worldFixes dice checkId adjudication roll rollIntent initiative damage attack attackSecond encounter',
 turn:'scene mood lines changes used milestone dndUpdates explored xpAward check world combat suggestions rapport action actor name id updates metrics authority resolved outside proposals combatSummary',
 board:'encounterId title hall round active tokens map image mode player setup used',
 token:'entityId name cell init enemy hero hp temp ac conditions',
 metrics:'provider model cost usage requestId task promptVersion promptChars ms attempts system narrator mode rating',
 attempt:'provider model cost profile status usage ms',
 authority:'resourcePlan npcCycle contract targetName rewardCycle rewardPlan questCycle intentId version base index actorId outside origin destination locationId movement discarded reason reviewNarrative proposed requiresApproval signature approved resolution checkId checkCampaign damage damageCampaign damagePreview pendingHealth encounter endEncounter npcSpeed npc privateRef',
 check:'kind key reason bonus dc mode basis',
 fact:'zone placeId aliases kind name status note place map giver reward entityId receipt portrait',
 dnd:'level subclass species background max temp ac speed hitDice saves trained expert feat attacks spells slots magic resources concentration death inspiration money xp details resist immune vulnerable resistances immunities vulnerabilities',
 usage:'input_tokens output_tokens cached_input_tokens cache_write_tokens reasoning_output_tokens total_tokens',
 roll:'dice raw bonus total mode sides source',
 adjudication:'checkId basis dc total outcome',
 change:'field value region grade',
 milestone:'title status goal stakes result specialization skill effect pending',
 update:'key value',
 award:'encounter amount reason',
 combat:'participants action bonus movement cell done end',
 participant:'entityId name enemy init cell hero',
 suggestion:'text check',
 rapport:'entityId name friendship romance reason',
 line:'entityId speaker text'
}
const allow=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,new Set(v.split(' '))]))
const child={narratorPreference:'preference',changes:'change',milestone:'milestone',dndUpdates:'update',xpAward:'award',combat:'combat',participants:'participant',suggestions:'suggestion',rapport:'rapport',dnd:'dnd',usage:'usage',roll:'roll',adjudication:'adjudication',resolution:'adjudication',people:'person',previous:'person',log:'entry',turn:'turn',board:'board',previousBoard:'board',tokens:'token',metrics:'metrics',attempts:'attempt',authority:'authority',check:'check',world:'fact',proposals:'fact',worldEdit:'fact',worldFixes:'fact',visits:'fact',lines:'line'}
function scrub(text){
 let clean=text.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+|\bsk-(?:or-v1-)?[A-Za-z0-9_-]{12,}/gi,'[credencial removida]')
 if(!text)return text
 for(const name of ['LIMIAR_OPENROUTER_KEY','LIMIAR_TTS_KEY','OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY']){
  const value=process.env[name]
  if(value&&clean.includes(value))clean=clean.replaceAll(value,'[credencial removida]')
 }
 return clean
}
const privateKey=/^_|(?:secret|private|hidden|gmOnly|gmNotes|dmOnly|dmNotes|credential|password|api.?key|access.?token|authorization|memory|prompt$|payload|rawResponse|reasoningContent)/i
function reject(){throw Object.assign(Error('Estado público incompatível com a campanha.'),{code:'CHECK'})}
function concealed(v){return v&&typeof v==='object'&&(v.hidden===true||v.private===true||v.gmOnly===true||v.dmOnly===true||['private','hidden','secret'].includes(v.visibility))}
function visibleKey(kind,k,rules){
 if(rules==='limiar'&&kind==='token'&&['temp','ac'].includes(k))return false
 if(rules&&kind==='person'&&resources.incompatible(rules,k))return false
 if(kind==='authority'&&k==='privateRef')return true
 return !['__proto__','constructor','prototype','monster'].includes(k)&&!privateKey.test(k)&&(allow[kind]?.has(k)??true)
}
function publicValue(value,kind,rules){
 if(kind==='campaign'&&value)rules=resources.system(value)
 if(Array.isArray(value))return value.filter(v=>!concealed(v)).map(v=>publicValue(v,kind,rules))
 if(typeof value==='string')return scrub(value)
 if(!value||typeof value!=='object')return value
 const result={}
 for(const [k,v] of Object.entries(value)){
  if(!visibleKey(kind,k,rules)||concealed(v)||scrub(k)!==k)continue
  if(rules&&['dnd','person'].includes(kind)&&resources.misplaced(kind,k,v)){result[k]='';continue}
  result[k]=k==='dc'&&value.basis==='secret'?null:publicValue(v,child[k],rules)
 }
 if(kind==='turn'&&rules){
  if(result.changes)result.changes=result.changes.filter(c=>!resources.incompatible(rules,c.field)&&!resources.misplaced('change',c.field,c.value))
  if(rules==='dnd'){
   if(result.updates)result.updates=result.updates.filter(s=>!/^Aether\s*·/i.test(s)&&(/^Moedas\s*·/.test(s)||!resources.misplaced('dnd','resources',s)))
   if(result.dndUpdates)result.dndUpdates=result.dndUpdates.filter(u=>u.key!=='money'&&!resources.misplaced('dnd',u.key,u.value))
  }else{
   if(result.dndUpdates?.length)result.dndUpdates=[]
   if(result.xpAward)result.xpAward=null
   if(result.explored?.length)result.explored=[]
  }
 }
 if(kind==='turn'&&!value.world&&Array.isArray(value.lines)){
  const facts=require('./atlas-legado')(result,'')
  if(facts.length)result.world=facts
 }
 return result
}
function assertPublic(value,kind,rules){if(!equal(value,publicValue(value,kind,rules)))reject()}
// A save contains the public view. Retain server-owned extensions on the corresponding stored object.
function merge(stored,next,kind,rules){
 if(stored===undefined)return next
 if(equal(publicValue(stored,kind,rules),next))return structuredClone(stored)
 if(Array.isArray(next)&&Array.isArray(stored)){
  const visible=stored.filter(v=>!concealed(v))
  const result=next.map((v,i)=>merge(visible[i],v,kind,rules))
  stored.forEach((v,i)=>{if(concealed(v))result.splice(i,0,v)})
  return result
 }
 if(!next||typeof next!=='object'||Array.isArray(next)||!stored||typeof stored!=='object'){
  if(!equal(stored,publicValue(stored,kind)))reject()
  return next
 }
 const result={...next}
 for(const [k,v] of Object.entries(stored)){
  if(!visibleKey(kind,k,rules)||concealed(v)||k==='dc'&&stored.basis==='secret')result[k]=v
  else if(rules&&['dnd','person'].includes(kind)&&resources.misplaced(kind,k,v)&&next[k]==='')result[k]=v
  else if(rules&&kind==='turn'&&['changes','dndUpdates','updates','xpAward','explored'].includes(k)){
   if(!equal(publicValue({[k]:v},kind,rules)[k],next[k]))reject()
   result[k]=v
  }else if(Object.hasOwn(next,k))result[k]=merge(v,next[k],child[k],rules)
  else if(!equal(v,publicValue(v,child[k])))reject()
 }
 return result
}
function stage(turn,campaign,version,priorMemory,trace){
 turn.authority.privateRef=randomUUID()
 const ref=turn.authority.privateRef
 if(pending.size>=512)pending.delete(pending.keys().next().value)
 pending.set(ref,{campaign,version,trace,turn:structuredClone(turn),memory:turn.authority.outside?priorMemory:turn.memory})
}
function restoreTurn(turn,campaign,version){
 const p=pending.get(turn.authority?.privateRef)
 if(!p||p.campaign!==campaign||p.version!==version)reject()
 const complete=merge(p.turn,turn,'turn')
 const payment=p.turn.authority.resourcePlan?.payment
 if(!payment&&complete.updates?.some(line=>/^Moedas\s*·/.test(line)))reject()
 if(payment){
  const other=(complete.updates||[]).filter(line=>!/^Moedas\s*·/.test(line))
  complete.updates=[payment.summary,...other]
 }
 if(p.memory!==undefined)complete.memory=p.memory
 else delete complete.memory
 return complete
}
function restoreSave(old,next,id,version){
 if(!old)return next
 const rules=resources.system(old)
 const visibleLog=old.log.filter(v=>!concealed(v))
 const delta=next.log.length-visibleLog.length
 if(Math.abs(delta)>1)reject()
 const result={...next}
 for(const [k,v] of Object.entries(old)){
  if(!visibleKey('campaign',k))result[k]=v
  else if(!['people','log'].includes(k)&&Object.hasOwn(next,k))result[k]=merge(v,next[k],child[k],rules)
 }
 if(next._checkDC)result._checkDC=next._checkDC
 else delete result._checkDC
 if(next._undoneEncounter)result._undoneEncounter=[...new Set([...(old._undoneEncounter||[]),...next._undoneEncounter])]
 result.log=next.log.map((entry,i)=>{
  if(delta===1&&i===0){
   const row={...entry}
   if(row.previous)row.previous=merge(old.people[row.i],row.previous,'person',rules)
   if(row.previousBoard)row.previousBoard=merge(old.board,row.previousBoard,'board',rules)
   if(row.turn)row.turn=restoreTurn(row.turn,id,version)
   return row
  }
  const original=visibleLog[i-delta]
  if(original?.turn&&(original.turn.id!==entry.turn?.id||!entry.turn))reject()
  return merge(original,entry,'entry',rules)
 })
 // Hidden journal entries keep their relative position when a public row is appended or undone.
 old.log.forEach((row,i)=>{if(concealed(row))result.log.splice(Math.max(0,i+delta),0,row)})
 const undo=delta===-1?visibleLog[0]:null
 result.people=next.people.map((person,i)=>{
  const source=undo?.i===i&&undo.previous?undo.previous:undo?.attackSecond?.i===i?undo.attackSecond.previous:old.people[i]
  return merge(source,person,'person',rules)
 })
 if(undo?.previousBoard&&next.board)result.board=merge(undo.previousBoard,next.board,'board',rules)
 return result
}
function applied(ref){
 const trace=pending.get(ref)?.trace
 pending.delete(ref)
 if(trace)require('./ai/gameplay').locationEvent(trace,'persisted','applied')
}
module.exports={applied,scrub,publicValue,assertPublic,merge,stage,restoreTurn,restoreSave}
