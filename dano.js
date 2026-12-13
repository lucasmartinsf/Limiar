const {randomUUID,createHash}=require('node:crypto')
const {isDeepStrictEqual:equal}=require('node:util')
const {validCommit}=require('./autoridade')

class DamageError extends Error {
 constructor(message,status=422){super(message);this.status=status}
}
function reject(message,status){throw new DamageError(message,status)}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const targetId=(person,index)=>person.entityId??'actor:'+index
function exactKeys(object,keys){
 return !!object&&typeof object==='object'&&equal(Object.keys(object).sort(),[...keys].sort())
}
function validateCommand(c){
 if(!exactKeys(c,['id','target','amount','source'])||typeof c.id!=='string'||!uuid.test(c.id)||
    typeof c.target!=='string'||!c.target||!Number.isFinite(c.amount)||c.amount<=0||
    !['manual','turn'].includes(c.source))reject('Comando de dano inválido.')
}
function health(value){
 if(typeof value==='string'&&/^\d+(?:\.\d+)?$/.test(value))return Number(value)
 return typeof value==='number'?value:NaN
}
function reduced(was,now){
 return Number.isFinite(health(was))&&(!Number.isFinite(health(now))||health(now)<health(was))
}
function absorbDamage(hp,temp,amount){
 const absorbed=Math.min(temp,amount)
 return {hp:Math.max(0,hp-(amount-absorbed)),temp:temp-absorbed,absorbed}
}
function calculate(db,c){
 validateCommand(c)
 const targets=db.people.map(targetId)
 const i=targets.indexOf(c.target)
 if(i<0||targets.lastIndexOf(c.target)!==i)reject('Alvo do dano ausente ou ambíguo.')
 const p=db.people[i],hp=health(p.hp)
 if(db.system==='dnd'){
  const temp=health(p.dnd?.temp??0)
  if(!p.dnd||![hp,temp,c.amount].every(Number.isSafeInteger)||hp<0||temp<0||c.amount>99999)
   reject('Dano D&D exige PV conhecidos e uma quantidade inteira de 1 a 99999.')
  return {i,...absorbDamage(hp,temp,c.amount)}
 }
 if((db.system&&db.system!=='limiar')||hp<0||hp>100||!Number.isInteger(hp*10)||
    !Number.isInteger(c.amount*10)||c.amount>100)reject('Dano no Limiar exige HP conhecido e perda explícita em pontos percentuais, com até uma casa decimal.')
 return {i,hp:Math.max(0,hp*10-c.amount*10)/10}
}
function summary(command,result){
 return result.temp==null?'Dano de '+command.amount+' p.p. · HP '+result.hp+'%':
  'Dano '+command.amount+' · absorvido '+result.absorbed+' · PV '+result.hp+' · PV temporários '+result.temp
}

// Only production gameplay extends the enum. The original Lab schema stays reproducible.
function gameplaySchema(schema){
 schema.properties.changes.items.properties.field.enum.push('damage')
 return schema
}
function prepareTurn(turn,db,campaignId){
 const a=turn.authority,proposals=turn.changes.filter(f=>f.field==='damage')
 const balances=turn.changes.filter(f=>f.field==='hp')
 if(!a.outside&&!proposals.length&&turn.dndUpdates?.some(u=>u.key==='temp'&&health(u.value)<health(db.people[a.index]?.dnd?.temp)))
  reject('Redução isolada de PV temporários. Para dano, informe a quantidade; para expiração, revise a ficha.')
 if(proposals.length){
  const [p]=proposals
  if(proposals.length!==1||balances.length||turn.dndUpdates?.some(u=>u.key==='temp')||
     a.outside||turn.check||p.region!==''||p.grade!==0||!/^\d+(?:\.\d)?$/.test(p.value))
   reject('Proposta de dano ambígua, conflitante ou anterior à resolução.')
  const command={id:randomUUID(),target:a.actorId,amount:Number(p.value),source:'turn'}
  a.damage=command
  a.damageCampaign=campaignId
  a.damagePreview=summary(command,calculate(db,command))
  turn.changes=turn.changes.filter(f=>f.field!=='damage')
 }
 if(!a.outside&&balances.length)a.pendingHealth=true
 const mechanics=/\b(?:HP|PVs?|pontos? de vida|(?:pontos? )?de dano)\b/iu
 const declared=/\b(?:você|seu personagem|sua personagem)\s+(?:fica|ficou|perdeu?|sofreu?|recebeu?|toma|levou)\s+(?:com\s+)?\d+\s*(?:HP|PVs?|pontos? de vida|(?:pontos? )?de dano)\b/iu
 if(!a.outside&&turn.lines.some(l=>(a.damage||a.pendingHealth?mechanics:declared).test(l.text)))
  reject('A narrativa declara um resultado mecânico de dano. A mesa apresenta o resultado confirmado.')
}

// Canonical fingerprint also covers the accompanying turn and board on a retry.
function fingerprint(body){
 const ordered=(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v
 return createHash('sha256').update(JSON.stringify(body,ordered)).digest('hex')
}
function apply(db,body,version,expected,campaignId){
 const c=body?.command
 validateCommand(c)
 const narrated=c.source==='turn'
 if(!exactKeys(body,narrated?['command','turn','person','board']:['command']))reject('Conteúdo inesperado no comando de dano.')
 const digest=fingerprint(body)
 const existing=db.log.find(row=>row.damage?.command.id===c.id)
 if(existing){
  if(existing.damage.digest!==digest)reject('Identificador já usado com outro conteúdo.',409)
  return false
 }
 if(db._undoneDamage?.includes(c.id))reject('Esta operação de dano já foi desfeita.',409)
 if(version!==expected)reject('A campanha mudou. Reabra a ficha antes de aplicar dano.',409)
 const result=calculate(db,c),i=result.i,previous=db.people[i]
 let person=structuredClone(previous)
 const message=summary(c,result)
 const entry={i,previous,notes:db.notes,time:new Date().toLocaleString('pt-BR'),message:previous.name+' · '+message,
  damage:{command:c,result,digest}}
 if(narrated){
  const {turn,board}=body
  person=body.person
  if(!person||typeof person!=='object'||!turn?.authority||turn.authority.damageCampaign!==campaignId||
     turn.check||turn.actor!==i||turn.id!==c.id||!equal(turn.authority.damage,c)||
     !Array.isArray(turn.world)||turn.world.some(f=>!f)||!Array.isArray(turn.changes)||!Array.isArray(turn.dndUpdates)||
     turn.changes.some(f=>!f||f.field==='hp')||turn.dndUpdates.some(u=>!u||u.key==='temp')||
     (db.system==='dnd'&&!person.dnd)||
     !equal(targetId(person,i),c.target)||person.hp!==previous.hp||(db.system==='dnd'&&person.dnd?.temp!==previous.dnd?.temp)||
     !validCommit(turn,db,{people:require('./publico').publicValue(db,'campaign').people.map((p,j)=>j===i?person:p)},version)||
     turn.authority.damagePreview!==message||turn.authority.approved!==true)reject('Turno de dano incompatível com a decisão da mesa.')
  const resolvedBoard=require('./encontro').authoritativeBoard(db,turn,board,campaignId)
  entry.turn=turn
  if(!equal(resolvedBoard,db.board??null)){
   if(Object.hasOwn(db,'board'))entry.previousBoard=db.board
   else entry.createdBoard=true
   db.board=resolvedBoard
  }
 }
 person.hp=result.hp
 if(result.temp!=null)person.dnd.temp=result.temp
 db.people[i]=person
 db.log.unshift(entry)
 return true
}
function undo(db,id,version,expected){
 if(version!==expected)reject('A campanha mudou antes de Desfazer.',409)
 const entry=db.log[0]
 if(!entry?.damage||entry.damage.command.id!==id)reject('Só é possível desfazer a última operação.',409)
 db.people[entry.i]=entry.previous
 db.notes=entry.notes
 if(Object.hasOwn(entry,'previousBoard'))db.board=entry.previousBoard
 if(entry.createdBoard)delete db.board
 db.log.shift()
 ;(db._undoneDamage??=[]).push(id)
}
const publicState=db=>require('./publico').publicValue(db,'campaign')
function receipts(db){
 return (db?.log??[]).flatMap((entry,i,log)=>{
  if(!entry.damage)return []
  // Turn ratings remain editable in the journal.
  const row={...entry}
  if(row.turn?.metrics){
   const {rating,...metrics}=row.turn.metrics
   row.turn={...row.turn,metrics}
  }
  return [[log.length-i,row]]
 })
}
function guardSave(old,next){
 if(!next||!Array.isArray(next.people)||!Array.isArray(next.log))reject('Campanha inválida.')
 if(Object.hasOwn(next,'_undoneDamage')||!equal(receipts(old),receipts(next)))reject('O histórico de dano pertence à mesa.')
 // Preserve sheet corrections and legacy undo; ordinary saves cannot replay damage as a delta.
 const last=old?.log[0],entry=next.log[0]
 for(const [i,p] of next.people.entries()){
  const before=old?.people[i]
  if(!before||!(reduced(before.hp,p.hp)||reduced(before.dnd?.temp,p.dnd?.temp)))continue
  if(next.log.length===old.log.length+1&&entry?.healthAdjustment===true&&!entry.turn&&entry.i===i&&equal(entry.previous,before))continue
  if(last?.i===i&&equal(last.previous,p)&&equal(next.log,old.log.slice(1)))continue
  reject('Envie o dano à mesa ou confirme uma correção manual de ficha.')
 }
 if(old?._undoneDamage)next._undoneDamage=old._undoneDamage
}
module.exports={absorbDamage,DamageError,gameplaySchema,prepareTurn,calculate,apply,undo,publicState,guardSave}
