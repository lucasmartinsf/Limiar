const world=require('./mundo')
const decisions=['Aceita','Recusada','Adiada']
function invalid(message){throw Object.assign(Error(message),{code:'CHECK'})}
const clean=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
function allowed(from,to){
 if(!from)return to==='Oferecida'
 if(from==='Oferecida'||from==='Adiada')return decisions.includes(to)
 if(from==='Aceita')return ['Consequência pendente','Fracassada'].includes(to)
 return from==='Consequência pendente'&&to==='Concluída'
}
function lookup(records,f){
 const hits=f.entityId?records.filter(r=>r.entityId===f.entityId&&r.kind==='Missão'):world.namedEntities(records,'Missão',f.name)
 if(hits.length>1)invalid('Missão ambígua. Use o cartão da missão.')
 return hits[0]
}
function communicated(f,lines){
 const terms=clean(f.note).split(/[^a-z0-9]+/).filter(w=>w.length>=4&&!['para','pelo','pela','deve','voce','missao'].includes(w))
 return lines.some(l=>{
  const text=clean(l.text)
  if(!text||/\b(nao (?:pediu|ofereceu|preciso|procuro|ofereco|ha)|ainda nao|sem revelar)\b/.test(text))return false
  const subject=text.includes(clean(f.name))||terms.some(w=>text.includes(w))
  return subject&&(/\b(preciso|procuro|ofereco|pedido|contrato|aviso|cartaz|recompensa|missao|pede|oferece|solicita|consegue|poderia|busque|traga|entregue|encontre)\b/.test(text))
 })
}
function prepare(turn,records,choice,action){
 const offers=records.filter(r=>r.kind==='Missão'&&['Oferecida','Adiada'].includes(r.status))
 let selected
 let facts=turn.world
 if(choice?.status){
  const r=lookup(records,choice)
  if(!r||!decisions.includes(choice.status)||!allowed(r.status,choice.status))invalid('Decisão de missão indisponível.')
  selected=r.entityId
  facts=facts.filter(f=>f.kind!=='Missão'||clean(f.name)!==clean(r.name))
  facts.push({kind:'Missão',name:r.name,entityId:r.entityId,status:choice.status})
 }
 const seen=new Set()
 turn.world=facts.filter(f=>{
  if(f.kind!=='Missão')return true
  const r=lookup(records,f)
  if(!r&&!communicated(f,turn.lines)){
   ;(turn.privateQuests??=[]).push(f)
   return false
  }
  const id=r?.entityId??clean(f.name)
  if(seen.has(id))invalid('Missão repetida no turno.')
  seen.add(id)
  if(r)f.entityId=r.entityId
  if(f.status==='Concluída')f.status='Consequência pendente'
  if(!allowed(r?.status,f.status))invalid('Transição de missão indisponível.')
  if(decisions.includes(f.status)&&(!selected||selected!==id)){
   const phrase=clean(action)
   const verb={Aceita:/^aceito\b/,Recusada:/^recuso\b/,Adiada:/^(vou decidir depois|decido depois|adio)\b/}[f.status]
   const bare=phrase.replace(/[.!]+$/,'').trim()
   const namesMission=phrase.includes(clean(f.name))
   const direct=/^(aceito|recuso|adio)( (a |o )?(proposta|missao|pedido|trabalho))?$|^(vou decidir depois|decido depois)$/.test(bare)
   if(!verb.test(phrase)||/[?]|\b(se|talvez|mas|depende|ou|nao)\b/.test(phrase)||!(namesMission||offers.length===1&&direct))invalid('Decisão ambígua. Confirme pelo cartão da missão.')
  }
  return true
 })
}
function manual(db,row){
 const edits=[row.worldEdit,...(row.worldFixes??[])].filter(f=>f?.kind==='Missão')
 if(!edits.length)return
 const records=world(db).records,seen=new Set()
 for(const f of edits){
  const r=lookup(records,f),key=r?.entityId??f.entityId??clean(f.name)
  if(seen.has(key))invalid('Missão repetida.')
  seen.add(key)
  if(r&&require('./acordos').byQuest(db.log,r.entityId)&&
     (f.status!==r.status||f.reward!==r.reward||f.giver!==r.giver||f.receipt))invalid('Termos vinculados a um acordo. Use a negociação ou entrega.')
  if(r?.reward&&f.reward&&r.reward!==f.reward)invalid('Recompensa já estabelecida.')
  if(f.status==='Concluída')invalid('Transição reservada à operação de recompensa.')
  if(f.status===r?.status&&!f.receipt)continue
  if(!allowed(r?.status,f.status)||f.status==='Concluída'&&!f.receipt?.trim())invalid('Transição manual de missão inválida.')
 }
}
function guardHistory(old,next){
 if(!old)return
 const before=old.log,after=next.log,delta=after.length-before.length
 const facts=row=>[...(row?.turn?.world??[]),row?.worldEdit,...(row?.worldFixes??[])].filter(f=>f?.kind==='Missão')
 for(let i=Math.max(0,-delta);i<before.length;i++){
  if(!require('node:util').isDeepStrictEqual(facts(before[i]),facts(after[i+delta])))invalid('Histórico de missão alterado.')
 }
 if(delta===1)manual(old,after[0])
}
module.exports={prepare,manual,allowed,guardHistory}
