const {createHash,randomUUID}=require('node:crypto')
const intents=new Map(),responses=new Map(),windows=new Map()
let active=null
function limits(){
 const config=JSON.parse(process.env.LIMIAR_GAMEPLAY_LIMITS||'{}')
 if(!config||typeof config!=='object'||Array.isArray(config))throw Error('CONFIG')
 const result={action:1,npcTurn:6,sequence:12,...config}
 for(const key of Object.keys(result)){
  if(!['action','npcTurn','sequence'].includes(key)||!Number.isSafeInteger(result[key])||result[key]<1||result[key]>1000)throw Error('CONFIG')
 }
 return result
}
function remember(map,key,value){
 map.delete(key);map.set(key,value)
 if(map.size>512)map.delete(map.keys().next().value)
}
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
function identify(campaign,version,input){
 const {intentId,sequenceId,resume,...content}=input
 if([intentId,sequenceId].some(id=>id!==undefined&&!uuid.test(id))||resume!==undefined&&typeof resume!=='boolean')throw Error('INVALID')
 const digest=createHash('sha256').update(JSON.stringify([campaign,version,Object.entries(content).sort(([a],[b])=>a.localeCompare(b))])).digest('hex')
 const key=campaign+'/'+(intentId??digest)
 const known=intents.get(key)
 if(known&&known.digest!==digest)throw Error('CONFLICT')
 return {key,digest,cacheKey:content.npc||content.checkId?digest:key,known,id:intentId??randomUUID()}
}
function begin(identity){
 let finish
 const ready=new Promise(resolve=>{finish=resolve})
 active={key:identity.key,digest:identity.digest,ready}
 return (body,status)=>{
  const answer={body,status,operation:identity.id}
  if(status===200)remember(responses,identity.cacheKey,{digest:identity.digest,answer})
  if(status===200||!identity.key.endsWith(identity.digest))remember(intents,identity.key,{digest:identity.digest,answer})
  active=null;finish(answer)
 }
}
function lookup(identity){
 if(identity.known)return identity.known.answer
 const hit=responses.get(identity.cacheKey)
 if(hit){if(hit.digest!==identity.digest)throw Error('CONFLICT');remember(intents,identity.key,hit);return hit.answer}
 if(active&&active.digest!==identity.digest)throw Error(active.key===identity.key?'CONFLICT':'BUSY')
 if(active)return active.ready.then(answer=>{
  remember(intents,identity.key,{digest:identity.digest,answer})
  return answer
 })
}
function budget(campaign,db,input,config){
 let calls=0
 const b=db.board,unit=b?.tokens?.[b.active]
 let window
 if(b?.mode&&unit&&!unit.hero&&input.intent!=='Fora de cena'){
  const encounter=b.encounterId??db.log.find(l=>l.rollIntent?.initiative)?.rollIntent.id??'legacy'
  const turn=JSON.stringify([encounter,b.round,b.active,unit.name])
  window=windows.get(campaign)
  if(!window||window.encounter!==encounter){window={encounter,sequence:0};remember(windows,campaign,window)}
  const hero=db.log.find(l=>{const board=l.previousBoard;return board?.mode&&board.tokens?.[board.active]?.hero})
  const boundary=hero?.encounter?.id??hero?.turn?.id??hero?.rollIntent?.id
  if(boundary!==window.boundary){window.boundary=boundary;window.returned=true}
  const segment=input.sequenceId
  if(window.turn!==turn){window.turn=turn;window.npcTurn=0}
  if(segment&&segment!==window.segment){
   if(input.resume===true||window.segment===undefined||window.returned){
    window.sequence=0
    if(input.resume===true&&window.npcTurn>=config.npcTurn)window.npcTurn=0
    window.segment=segment
   }
  }
  window.returned=false
 }else if(windows.has(campaign)&&unit?.hero)windows.get(campaign).returned=true
 return ()=>{
  if(calls>=config.action||window&&(window.npcTurn>=config.npcTurn||window.sequence>=config.sequence))throw Error('LIMIT')
  calls++
  if(window){window.npcTurn++;window.sequence++}
 }
}
function committed(intentId){
 if(!intentId)return
 for(const [key,row] of intents){
  if(row.answer?.status===200&&row.answer.operation===intentId){
   responses.delete(row.digest);responses.delete(key)
   row.answer={status:409,body:'Esta intenção já foi aplicada.'}
  }
 }
}
function safeLocationText(text){
 return require('../publico').scrub(text).replace(/(?:password|senha|api[_ -]?key|token|chave|authorization)\s*[:=]\s*\S+/gi,'[credencial removida]')
}
function spatialAudit(intentId,metrics,turn,{origin,originId,priorTrip,priorTarget,action}){
 const proposal=turn.movement
 const audit={intentId,requestId:metrics.requestId,promptVersion:metrics.promptVersion,
  contract:Object.hasOwn(turn,'movement')?require('../movimento').version:'legacy',
  before:{name:origin,id:originId??null,trip:priorTrip||priorTarget||null},identity:'unchanged',
  proposal:proposal?{type:proposal.type,destinationId:proposal.destinationId,name:proposal.name,
   discover:proposal.discover,blocked:proposal.blocked,arrivalLine:proposal.arrivalLine}:null}
 if(process.env.LIMIAR_LOCATION_DEBUG==='1'){
  const excerpt=s=>safeLocationText(s).slice(0,240)
  const relevant=turn.lines.filter((l,i)=>l.speaker==='Narrador'&&(proposal?.arrivalLine==null||proposal.arrivalLine===i))
  audit.debug={action:action?excerpt(action):null,lines:relevant.slice(0,2).map(l=>excerpt(l.text))}
 }
 return audit
}
function locationEvent(audit,code,outcome,detail){
 const reasons={'invalid-sheet':'Ficha não encontrada no catálogo. Nenhuma ficha nova vinculada.',
  'foreign-sheet':'Referência ao bestiário ignorada no Limiar.','unknown-rapport':'Vínculo sem identidade válida, sem alteração de relação.',
  'legacy-unlinked':'Fala legada sem apresentação, sem criação automática de personagem.',directions:'Pedido de orientação sem partida','future-plan':'Plano futuro sem partida','unconfirmed-visit':'Visita sem chegada fundamentada','sheet-write':'Tentativa paralela de escrever a localização',
  'stay-target':'Destino descartado em permanência','scene-label':'Rótulo da cena divergente','redundant-visit':'Visita repetida à origem',validated:'Proposta validada, aguardando gravação',
  'confirmation-required':'Aguardando confirmação do jogador',persisted:'Gravação atômica concluída'}
 const record={at:new Date().toISOString(),...audit,code,outcome,reason:detail||reasons[code]||code}
 if(outcome==='rejected')record.after=record.before
 try{
  const json=JSON.stringify(record,(_,v)=>typeof v==='string'?safeLocationText(v):v)
  require('node:fs').mkdirSync('data/gameplay',{recursive:true})
  require('node:fs').appendFileSync('data/gameplay/locations.jsonl',json+'\n',{mode:0o600})
 }catch{console.warn('Registro de decisão espacial indisponível.')}
}
module.exports={spatialAudit,committed,limits,identify,begin,lookup,budget,locationEvent}
