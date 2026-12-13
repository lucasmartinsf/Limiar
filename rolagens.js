const {randomInt}=require('node:crypto')
const {isDeepStrictEqual:equal}=require('node:util')
const {checkBonus}=require('./modificadores')
class RollError extends Error{
 constructor(message,status=422){super(message);this.status=status}
}
function requireRoll(condition,message,status){if(!condition)throw new RollError(message,status)}
function resolveDice(count,sides,mode,bonus,source,face=n=>randomInt(1,n+1)){
 const dice=Array.from({length:mode==='Normal'?count:2},()=>face(sides))
 const raw=mode==='Vantagem'?Math.max(...dice):mode==='Desvantagem'?Math.min(...dice):dice.reduce((sum,n)=>sum+n,0)
 return {dice,raw,bonus,total:raw+bonus,mode,sides,source}
}
function applyRoll(db,intent,version,expected,face){
 const {id,actor,checkId,initiative}=intent??{}
 requireRoll(typeof id==='string'&&(checkId===id?id.length>0&&id.length<=256:/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))&&Number.isSafeInteger(actor)&&actor>=0&&db?.people[actor],'Operação ou ficha inválida.')
 const fields=checkId?['checkId']:initiative?['initiative']:intent.kind?['kind','key','mode']:['name','count','sides','mode','bonus']
 requireRoll(equal(Object.keys(intent).sort(),['id','actor',...fields].sort()),'Campos inválidos para a rolagem.')
 requireRoll(!db._undoneEncounter?.includes(id),'Operação de encontro desfeita.',409)
 const existing=db.log.find(l=>l.rollIntent?.id===id)
 if(!checkId)requireRoll(!db.log.some(l=>l.turn?.check&&l.turn.id===id),'Identificador reservado ao teste.',409)
 if(existing){
  requireRoll(equal(existing.rollIntent,intent),'Identificador de rolagem reutilizado.',409)
  return false
 }
 requireRoll(version===expected,'A campanha mudou. Reabra a ficha.',409)
 const person=db.people[actor],entry={i:actor,previous:person,notes:db.notes,time:new Date().toLocaleString('pt-BR'),rollIntent:intent}
 if(initiative){
  const board=structuredClone(db.board??{round:1,active:0,tokens:[{name:person.name,cell:53,init:0,enemy:false}]})
  requireRoll(initiative===true&&board?.tokens?.length&&(!board.mode||board.tokens.length>=2)&&!db.log.find(l=>l.turn)?.turn.check,'Iniciativa indisponível.')
  requireRoll(!board.mode||(board.setup&&board.player===actor),'Iniciativa já definida ou ficha incorreta.',409)
  if(board.mode)require('./npc').validateBoard(db,board)
  entry.previousBoard=db.board??null
  entry.initiative=board.tokens.map(token=>{
   const hero=db.system==='dnd'&&require('./combate').participantSheet(db.people,token)
   const roll=resolveDice(1,20,'Normal',hero?.dnd?checkBonus(hero,'initiative',''):0,hero?.dnd?'ficha':'sem-modificador',face)
   token.init=roll.total
   return {name:token.name,roll}
  })
  board.tokens.sort((a,b)=>b.init-a.init)
  Object.assign(board,{active:0,round:1,setup:false})
  db.board=board
  entry.message='Combate · iniciativa d20 · '+board.tokens.map(t=>t.name+' '+t.init).join(', ')
 }else{
  let {mode,bonus,count=1,sides=20,name}=intent,source='manual',dc=null
  if(checkId||intent.kind){
   const turn=db.log.find(l=>l.turn)?.turn
   if(checkId)requireRoll(checkId===id&&turn?.id===id&&turn.actor===actor&&turn.check&&!db.log.some(l=>l.checkId===id),'Teste indisponível ou já confirmado.',409)
   const check=checkId?turn.check:intent
   const key=String(check.key).trim().toLowerCase()
   mode=check.mode
   bonus=db.system==='dnd'?checkBonus(person,check.kind,key,null):null
   source='ficha'
   if(bonus===null){
    requireRoll(checkId&&Number.isSafeInteger(check.bonus),'Modificador ausente na ficha.')
    bonus=check.bonus;source='proposta-ia'
   }
   name=check.reason||key||check.kind
   dc=check.dc??null
  }
  requireRoll(typeof name==='string'&&name.length<=8000&&Number.isInteger(count)&&count>=1&&count<=99&&Number.isInteger(sides)&&sides>=2&&sides<=999&&Number.isSafeInteger(bonus)&&(source!=='manual'||Math.abs(bonus)<=9999)&&['Normal','Vantagem','Desvantagem'].includes(mode)&&(mode==='Normal'||count===1&&sides===20),'Parâmetros de rolagem inválidos.')
  entry.dice=true
  if(checkId)entry.checkId=checkId
  const roll=entry.roll=resolveDice(count,sides,mode,bonus,source,face)
  if(checkId)entry.adjudication=require('./testes-mesa').adjudicate(db,db.log.find(l=>l.turn).turn,roll)
  entry.message=person.name+' · '+name+' · '+count+'d'+sides+(bonus>=0?'+':'')+bonus+' · '+mode+' ['+roll.dice.join(', ')+'] → '+roll.total+(dc===null?'':' · CD '+dc)+(source==='proposta-ia'?' · modificador proposto pela IA':'')
 }
 if(entry.adjudication)entry.message+=' · '+entry.adjudication.outcome
 db.log.unshift(entry)
 return true
}
function guardRolls(old,next){
 const before=old?.log??[],after=next?.log??[]
 const pending=log=>log.flatMap((row,i)=>row.turn?.check?[[log.length-i,row.turn.id,row.turn.actor,row.turn.check]]:[])
 const appended=after.length===before.length+1&&after[0]?.turn
 const removed=after.length===before.length-1&&equal(after,before.slice(1))
 const resolutions=log=>log.flatMap((row,i)=>row.turn?.resolved||row.turn?.authority?.resolution?
  [[log.length-i,row.turn.id,row.turn.resolved,row.turn.authority?.resolution]]:[])
 requireRoll(removed||equal(resolutions(before),resolutions(appended?after.slice(1):after)),'Resolução anterior alterada.')
 if(removed&&before[0].turn?.authority?.resolution){
  const last=before[0]
  requireRoll(equal(next.people,old.people.map((p,i)=>i===last.i?last.previous:p))&&
   equal(next.notes,last.notes)&&equal(next.board,Object.hasOwn(last,'previousBoard')?last.previousBoard:old.board),'Desfazer precisa restaurar a consequência do teste.')
 }
 requireRoll(removed||equal(pending(before),pending(appended?after.slice(1):after)),'Teste pendente alterado.')
 const protectedRows=log=>log.flatMap((l,i)=>l.rollIntent||l.dice||l.checkId?[[log.length-i,l]]:[])
 if(equal(protectedRows(before),protectedRows(after)))return
 const last=before[0]
 requireRoll(last&&equal(after,before.slice(1))&&equal(next.people[last.i],last.previous)&&(!last.previousBoard||equal(next.board,last.previousBoard)),'Registro de rolagem reservado à mesa.')
}
module.exports={applyRoll,guardRolls,RollError,resolveDice}
