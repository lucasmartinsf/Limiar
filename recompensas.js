const {isDeepStrictEqual:equal}=require('node:util')
const world=require('./mundo')
const {gearCounts}=require('./aventura')
const {recordMilestone}=require('./marcos')
function reject(msg,status=422){throw Object.assign(Error(msg),{code:'COMBAT',status})}
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s)
function plan(turn,db,index){
 const award=turn.xpAward,m=turn.milestone
 const explored=[...new Set(turn.explored||[])]
 if(explored.some(x=>!/^cave[A-K]$|^region[1-4]$/.test(x)))reject('Local de exploração desconhecido.')
 const encounter=db.board?.encounterId
 if(award&&(!encounter||!db.board?.mode||!turn.combat?.end||!Number.isSafeInteger(award.amount)||award.amount<=0||award.amount>999999||db.people[index]?.progressMode!=='xp'||db.system!=='dnd'))reject('XP exige um encontro identificado e encerrado em modo XP.')
 if(m?.status==='Concluído'){
  const prior=db.people[index].milestones?.find(r=>r.title.trim().toLowerCase()===m.title.trim().toLowerCase())
  if(!prior||prior.status==='Concluído')reject('Marco sem abertura pendente.')
  for(const field of ['skill','specialization','effect'])if(prior[field]&&m[field]!==prior[field])reject('Consequência divergente do marco registrado.')
 }
 if(!award&&!m&&!explored.length)return
 return {encounter:award?encounter:null,xp:award?.amount??0,explored,milestone:m??null}
}
function questEffects(text){
 const result=[]
 for(const part of (text||'').split(/[;+]/).map(x=>x.trim()).filter(Boolean)){
  const m=part.match(/^(\d+)\s*(GP|PO|XP|[×x]\s+(.+))$/iu)
  if(!m)reject('Promessa sem quantidade ou efeito reconhecido. Revise a recompensa no atlas.')
  const amount=Number(m[1]);if(!Number.isSafeInteger(amount)||amount<1||amount>999999)reject('Quantidade inválida.')
  result.push({type:m[3]?'item':m[2].toUpperCase()==='XP'?'xp':'money',amount,name:m[3]})
 }
 return result
}
function apply(db,c,version,expected){
 if(!c||!uuid(c.id)||!['quest','turn'].includes(c.kind)||typeof c.source!=='string'||!Number.isInteger(c.actor)||!db.people[c.actor]||Object.keys(c).sort().join()!=='actor,id,kind,source')reject('Comando de recompensa inválido.')
 const old=db.log.find(l=>l.reward?.id===c.id)
 if(old){if(!equal(old.reward,c))reject('ID reutilizado.',409);return false}
 if(version!==expected||db._undoneReward?.includes(c.id))reject('Operação desatualizada ou desfeita.',409)
 if(db.log.some(l=>l.reward?.kind===c.kind&&l.reward.source===c.source))reject('Origem já entregue.',409)
 const previous=db.people[c.actor],p=structuredClone(previous)
 const row={reward:c,i:c.actor,previous,notes:db.notes,time:new Date().toLocaleString('pt-BR'),message:'Recompensa entregue'}
 let effects=[]
 if(c.kind==='quest'){
  const quest=world(db).records.find(r=>r.kind==='Missão'&&r.entityId===c.source)
  const agreements=require('./acordos'),a=agreements.byQuest(db.log,c.source)
  if(a?.settlement)reject('Acordo já liquidado.',409)
  if(a&&(!a.released||a.withheld||a.status!=='pending'||a.value!==quest?.reward||a.actorId!==agreements.actor(db,c.actor)))
   reject('Recebimento não liberado. Solicite o pagamento à contraparte.')
  if(quest?.status!=='Consequência pendente')reject('Missão sem cumprimento pendente de confirmação.')
  effects=questEffects(quest.reward)
  row.worldEdit={kind:'Missão',entityId:c.source,name:quest.name,status:'Concluída',receipt:quest.reward||'Cumprimento confirmado'}
  row.message+=' · '+quest.name
 }else{
  const turn=db.log.find(l=>l.turn?.authority?.privateRef===c.source)?.turn,plan=turn?.authority?.rewardPlan
  if(!plan||turn.actor!==c.actor||turn.outside)reject('Proposta indisponível.')
  if(plan.xp){
   if(db.log.some(l=>l.rewardEncounter===plan.encounter))reject('Encontro já premiado.')
   row.rewardEncounter=plan.encounter;effects.push({type:'xp',amount:plan.xp})
  }
  if(plan.explored.length){
   if(db.system!=='dnd')reject('Progressão de exploração incompatível.')
   const done=new Set(db.log.flatMap(l=>l.explored??(l.turn?.authority?.rewardPlan?[]:l.turn?.explored??[])))
   if(plan.explored.some(x=>done.has(x)))reject('Local já contabilizado.')
   row.explored=plan.explored
  }
  if(plan.milestone&&!recordMilestone(p,plan.milestone))reject('Marco já encerrado.')
 }
 for(const {type,amount,name} of effects){
  if(type==='item'){
   if(require('./moedas').monetary(name)||typeof p.items!=='string'||/[\r\n,;]/.test(name)||!Number.isSafeInteger((gearCounts(p).get(name)||0)+amount))reject('Inventário incompatível.')
   p.items=[p.items,amount+' × '+name].filter(Boolean).join('\n')
  }else if(type==='money'){
   if(db.system!=='dnd'||!p.dnd)reject('Moedas GP/PO exigem uma ficha D&D.')
   const before=p.dnd.money
   p.dnd.money=require('./moedas').balance(before,amount*100)
   row.message+=' · Moedas '+before+' → '+p.dnd.money
  }else{
   const xp=Number(p.dnd?.xp)
   if(db.system!=='dnd'||p.progressMode!=='xp'||!/^\d+$/.test(String(p.dnd?.xp))||!Number.isSafeInteger(xp+amount))reject('Ficha sem progressão válida por XP.')
   p.dnd.xp=xp+amount
  }
 }
 db.people[c.actor]=p;db.log.unshift(row);return true
}
function guard(old,next){
 if(!old)return
 const delta=next.log.length-old.log.length
 for(let i=Math.max(0,-delta);i<old.log.length;i++){
  const t=old.log[i].turn,n=next.log[i+delta]?.turn
  if(!equal(t?.authority?.rewardPlan,n?.authority?.rewardPlan)||t?.authority?.rewardPlan&&(t.id!==n?.id||t.actor!==n.actor||t.authority.privateRef!==n.authority.privateRef))reject('Proposta de progressão alterada.')
 }
 const rows=log=>log.flatMap((r,i)=>r.reward?[[log.length-i,r]]:[])
 if(equal(rows(old.log),rows(next.log)))return
 const last=old.log[0]
 if(!last?.reward||!equal(next.log,old.log.slice(1))||!equal(next.people,old.people.map((p,i)=>i===last.i?last.previous:p))||!equal(next.board,old.board)||next.notes!==last.notes)reject('Recibo de recompensa reservado à mesa.')
}
module.exports={apply,guard,plan}
