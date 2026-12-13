const {isDeepStrictEqual:equal}=require('node:util')
const money=require('./moedas')
const {reject,gold,monetary}=money
const limiarFields=['reserve','maximum','capacity','efficiency','regen','flow','discover','wounds','fatigue']
const dndFields=['dnd','progressMode','awards','creation']
const dndKeys=['max','temp','ac','speed','hitDice','slots','resources','concentration','death','inspiration']
const system=db=>db.system??'limiar'
const incompatible=(rules,field)=>(rules==='dnd'?limiarFields:dndFields).includes(field)
function misplaced(kind,k,v){
 if(kind==='dnd')return (dndKeys.includes(k)||k==='xp')&&monetary(v)
 if(kind==='person')return ['hp','reserve','conditions','maximum','capacity','efficiency','regen','flow'].includes(k)&&monetary(v)
 return ['hp','damage','conditions','reserve','items','wounds','fatigue'].includes(k)&&monetary(v)
}

function specialize(schema,dnd){
 const p=schema.properties
 const field=p.changes.items.properties.field
 field.enum=field.enum.filter(k=>!incompatible(dnd?'dnd':'limiar',k))
 if(!dnd){
  for(const k of ['dndUpdates','xpAward','explored'])delete p[k]
  schema.required=schema.required.filter(k=>Object.hasOwn(p,k))
  return
 }
 const update=p.dndUpdates.items
 update.properties.key.enum=dndKeys
 p.dndUpdates.items={anyOf:[update,...money.variants()]}
}

function prepare(turn,ctx,audit){
 const {db,index,outside}=ctx,rules=system(db),dnd=rules==='dnd',p=db.people[index]
 audit.system=rules
 const plan={system:rules},events=audit.resources=[]
 function event(type,requested){
  const row={type,requested,authorized:null}
  events.push(row)
  return row
 }
 const seen=new Set()
 // A resolved check can carry an unused legacy resource hint. Discard only a
 // points-only annotation with no transaction, resource or cost in the prose.
 if(dnd&&ctx.resolution&&!turn.lines.some(l=>/aether|strain|\b(?:GP|PO|reserva|pontos|gasto|custo|pagamento)\b/i.test(l.text))){
  turn.changes=turn.changes.filter(c=>{
   if(c.field!=='reserve'||!/^\d+ pts$/i.test(c.value))return true
   event('change',c.field).discarded='foreign-annotation'
   return false
  })
 }
 for(const c of turn.changes){
  if(incompatible(rules,c.field)||misplaced('change',c.field,c.value)||
     dnd&&c.field==='conditions'&&/\b(Aether|Strain)\b/i.test(c.value)){
   event('change',c.field)
   reject('Recurso incompatível com a campanha. Confira as consequências propostas.')
  }
  if(!['reserve','conditions','event'].includes(c.field)||outside)continue
  if(seen.has(c.field))reject('Alterações duplicadas para o mesmo recurso.')
  seen.add(c.field)
  if(c.field==='reserve')event('change',c.field).authorized=c.field
  plan.fields??={}
  plan.fields[c.field]=c.value
 }
 if(!dnd&&(turn.xpAward||turn.explored?.length)){
  event('progression',turn.xpAward?'xp':'explored')
  reject('Progressão D&D incompatível com o Limiar.')
 }
 const updates=[]
 for(const u of turn.dndUpdates||[]){
  const row=event('update','dnd.'+([...dndKeys,'money','xp',...money.moneyKeys].includes(u.key)?u.key:'unknown'))
  if(!dnd||u.key==='money'||u.key==='xp')reject('Atualização incompatível. Use uma operação autorizada de pagamento ou recompensa.')
  if(!p?.dnd||seen.has(u.key))reject('Ficha ausente ou recurso duplicado.')
  seen.add(u.key)
  if(money.moneyKeys.includes(u.key)){
   if(plan.payment)reject('Uma única operação monetária por turno.','duplicate-transfer')
   gold(p.dnd.money);row.before=p.dnd.money
   plan.payment=money.authorize(u,ctx,p,turn,row)
   row.authorized='dnd.money';row.after=plan.payment.after
   continue
  }
  if(misplaced('dnd',u.key,u.value))reject('Dinheiro incompatível com esse recurso. Use uma operação de moedas.','misplaced-money')
  if(!dndKeys.includes(u.key)){
   if(!u.value.trim()){row.discarded='empty-update';continue}
   reject('Campo de ficha D&D incompatível com esta operação.')
  }
  if(['max','temp','ac','speed'].includes(u.key)&&(!/^\d{1,7}$/.test(u.value)||u.key==='max'&&+u.value<1))reject('Valor inválido para a ficha D&D.')
  if(/\b(Aether|Strain)\b/i.test(u.value))reject('Recurso do Limiar incompatível com D&D.')
  row.authorized=row.requested
  if(!outside)(plan.dnd??={})[u.key]=u.value
  updates.push(u)
 }
 if(ctx.agreement){
  const a=ctx.agreement
  if(!dnd||turn.authority.movement==='arrived'||(a.op==='settle')!==!!plan.payment)
   reject('Conclua o acordo em uma interação na mesma cena.','agreement-state')
  if(ctx.questFact)a.questId=ctx.questFact.entityId
  audit.agreement.questId=a.questId
  plan.agreement=a
 }
 if(dnd){
  try{money.verifyNarrative(turn,ctx,plan.payment)}
  catch(e){if(!plan.payment)event('transfer','narrative');throw e}
 }
 turn.dndUpdates=updates
 if(!events.length)delete audit.resources
 turn.authority.resourcePlan=plan
}
function validPerson(before,after,plan,actor){
 const p=structuredClone(before)
 if(actor){
  Object.assign(p,plan.fields)
  if(plan.dnd)Object.assign(p.dnd,plan.dnd)
  if(plan.payment){
   p.dnd.money=plan.payment.after
   if(plan.payment.item)p.items=[p.items,'1 × '+plan.payment.item].filter(Boolean).join('\n')
  }
 }
 return ['entityId','dnd','stats','level','progressMode','reserve','conditions','event','items','milestones','awards','specialization','resources'].every(k=>equal(p[k],after[k]))
}
function guard(old,next){
 if(old&&old.system!==next.system||!['dnd','limiar'].includes(system(next)))reject('O sistema da campanha não pode ser alterado.')
 if(!old)return
 if(system(old)==='limiar'){
  if(next.people?.some((p,i)=>p.reserve!==old.people[i]?.reserve&&monetary(p.reserve)))
   reject('A reserva de Aether não pode receber valores em GP ou PO.')
  return
 }
 if(!Array.isArray(next.log)||!Array.isArray(next.people))reject('Campanha inválida.')
 const delta=next.log.length-old.log.length,entry=next.log[0]
 for(let i=Math.max(0,-delta);i<old.log.length;i++){
  const prior=old.log[i]
  if(prior.turn?.authority?.resourcePlan?.agreement&&
     (!equal(prior.previous,next.log[i+delta]?.previous)||prior.i!==next.log[i+delta]?.i))reject('Snapshot do acordo alterado.')
 }
 if(delta===1&&entry?.turn?.authority?.resourcePlan?.agreement&&
    (entry.i!==entry.turn.authority.index||!equal(entry.previous,old.people[entry.i])))reject('Snapshot do acordo incompatível.')
 if(delta===-1&&old.log[0]?.turn?.authority?.resourcePlan?.agreement){
  const row=old.log[0]
  if(!equal(next.log,old.log.slice(1))||!equal(next.people,old.people.map((p,i)=>row.i===i?row.previous:p)))reject('Desfaça o acordo integralmente.')
 }
 if(delta===1&&entry?.previous&&entry.previous.dnd?.money!==old.people[entry.i]?.dnd?.money)
  reject('Saldo anterior incompatível com a ficha.')
 for(const [i,p] of next.people.entries()){
  const before=old.people[i]
  if(!before||p.dnd?.money===before.dnd?.money)continue
  if(delta===1&&entry.i===i&&equal(entry.previous,before)){
   if(entry.turn?.authority?.resourcePlan?.payment)continue
   if(!entry.turn&&entry.healthAdjustment===true){gold(p.dnd?.money);continue}
  }
  if(delta===-1&&old.log[0].i===i&&equal(p,old.log[0].previous)&&equal(next.log,old.log.slice(1)))continue
  reject('Alteração de moedas sem pagamento, recompensa ou correção de ficha.')
 }
}
module.exports={system,incompatible,misplaced,specialize,prepare,validPerson,guard}
