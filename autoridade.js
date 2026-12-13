const {createHmac,randomBytes}=require('node:crypto')
const world=require('./mundo')
const secret=randomBytes(32)
const {decide}=require('./localizacao')
function current(db,index,atlas){
 const previous=db.log.find(l=>l.turn&&!l.turn.outside)?.turn
 return atlas.here||previous?.authority?.destination||previous?.scene||db.people[index]?.scene||''
}
function conflict(reason){throw Object.assign(Error(reason),{code:'LOCATION'})}
function resolve(turn,context){
 const {atlas,outside,index,version,actorId}=context
 const location=decide(turn,context)
 if(!outside)context.prepareNPC?.(location)
 const entities=[...atlas.records]
 for(const fact of turn.world){
  if(fact.kind==='Pessoa'&&context.prepareNPC&&!outside&&fact.entityId)continue
  if(['Pessoa','Missão'].includes(fact.kind)){
   const matches=fact.entityId?entities.filter(r=>r.entityId===fact.entityId&&r.kind===fact.kind):world.namedEntities(entities,fact.kind,fact.name)
   if(matches.length>1)conflict('Referência ambígua no atlas. Identifique a entidade antes de aplicar o turno.')
   fact.entityId=matches[0]?.entityId??(matches.length?world.entityId(fact.kind,matches[0].name):require('node:crypto').randomUUID())
   if(!matches.length)entities.push(fact)
  }else if(fact.kind!=='Lugar'||outside)fact.entityId=world.entityId(fact.kind,fact.name)
 }
 turn.authority={...(context.prepareNPC?{npcCycle:true}:{}),version:2,base:version,index,actorId:actorId??'actor:'+index,outside,...location}
}
function proof(turn){
 const {signature,approved,...decision}=turn.authority
 const places=decision.outside?[]:turn.world.filter(f=>f.kind==='Lugar')
 const quests=decision.questCycle&&!decision.outside?turn.world.filter(f=>f.kind==='Missão'):null
 const npcs=decision.npcCycle&&!decision.outside
 const persons=npcs?require('./publico').publicValue(turn.world.filter(f=>f.kind==='Pessoa'),'fact'):null
 const signed=[decision,turn.scene,turn.lines,turn.suggestions,decision.outside?null:turn.check,places,quests,
  decision.encounter||npcs?turn.combat:null,persons,npcs?turn.rapport:null,turn.dndUpdates]
 return createHmac('sha256',secret).update(JSON.stringify(signed)).digest('hex')
}
function validCommit(turn,db,next,version){
 const a=turn.authority
 if(!require('./testes-mesa').validResolution(turn,db))return false
 if(!a||a.base!==version||!!turn.outside!==a.outside||proof(turn)!==a.signature)return false
 if(turn.changes?.some(f=>f.field==='scene'||f.field==='damage')||(a.requiresApproval||a.reviewNarrative||a.damage||a.pendingHealth)&&a.approved!==true)return false
 if(a.outside&&turn.world.length)return false
 if(turn.actor!=null&&turn.actor!==a.index)return false
 if(next.people.length!==db.people.length||next.people.some((person,i)=>i!==a.index&&person.scene!==db.people[i].scene))return false
 const resources=require('./recursos')
 const plan=a.resourcePlan??{system:resources.system(db)}
 if(plan.system!==resources.system(db))return false
 const visible=require('./publico').publicValue(db.people,'person',plan.system)
 if(next.people.some((p,i)=>!resources.validPerson(visible[i],p,plan,i===a.index)))return false
 if(a.encounter&&a.npc){
  const resources=p=>[p.items,p.reserve,p.dnd?.resources,p.dnd?.slots,p.dnd?.hitDice]
  if(next.people.some((p,i)=>!require('node:util').isDeepStrictEqual(resources(p),resources(visible[i]))))return false
 }
 if(a.rewardCycle){
  if(!require('node:util').isDeepStrictEqual(turn.explored??[],a.rewardPlan?.explored??[]))return false
 }
 const person=next.people[a.index]
 return !!person&&person.scene===(a.movement==='arrived'?a.destination:db.people[a.index]?.scene)
}
// Existing location events are immutable. Manual atlas edits are separate journal entries.
function guardHistory(old,next){
 if(!old)return
 const delta=next.log.length-old.log.length
 const first=next.log[0]
 const facts=row=>[row?.worldEdit,...(row?.worldFixes??[])].filter(f=>f?.kind==='Lugar'||f?.kind==='Pessoa')
 const snapshot=row=>[row?.turn?.actor,row?.turn?.suggestions,row?.turn?.authority?.intentId,row?.turn?.lines,row?.turn?.scene,row?.turn?.outside,row?.turn?.authority?.destination,row?.turn?.authority?.locationId,
  row?.turn?.world?.filter(f=>f.kind==='Lugar'||f.kind==='Pessoa'),row?.turn?.rapport,row?.turn?.authority?.npcCycle,row?.turn?.authority?.resourcePlan,facts(row),row?.correction,row?.previous?.scene,row?.previous?.dnd?.money]
 const reject=()=>{throw Object.assign(Error('Histórico do atlas incompatível com a campanha.'),{code:'CHECK'})}
 if(delta===1&&first?.turn&&(facts(first).length||first.correction))reject()
 for(let i=Math.max(0,-delta);i<old.log.length;i++){
  if(!require('node:util').isDeepStrictEqual(snapshot(old.log[i]),snapshot(next.log[i+delta])))reject()
 }
}
module.exports={current,resolve,proof,validCommit,guardHistory}
