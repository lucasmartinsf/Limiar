const {randomUUID}=require('node:crypto')
const {isDeepStrictEqual:equal}=require('node:util')
const pendingSecrets=new Map()
function invalid(message){throw Object.assign(Error(message),{code:'CHECK'})}

function schemaForCheck(schema,resolution){
 const legacy=schema.properties.check.anyOf.find(x=>x.type==='object')
 const typed=structuredClone(legacy)
 typed.properties.basis={type:'string',enum:['fixed','secret','opposed','unknown']}
 typed.required.push('basis')
 schema.properties.check.anyOf.push(typed)
 if(resolution){
  schema.properties.verdict={type:'string',enum:[resolution.outcome]}
  schema.required.push('verdict')
 }
 return schema
}
function adjudicate(db,turn,roll){
 const check=turn.check
 const basis=check.basis??(/\b(?:opost[oa]|resistid[oa]|contestad[oa])\b/iu.test(check.reason)?'opposed':Number.isInteger(check.dc)?'fixed':'unknown')
 const dc=basis==='secret'?db._checkDC?.[turn.id]:check.dc
 const comparable=db.system==='dnd'&&['ability','skill','save'].includes(check.kind)&&
  ['fixed','secret'].includes(basis)&&Number.isSafeInteger(dc)&&Number.isSafeInteger(roll.total)
 return {checkId:turn.id,basis,dc:basis==='fixed'?dc:null,total:Number.isSafeInteger(roll.total)?roll.total:null,
  outcome:comparable?(roll.total>=dc?'sucesso':'falha'):'indeterminado'}
}
function prepare(turn,resolution,campaign){
 const a=turn.authority
 if(resolution){
  if(turn.check||turn.verdict!==resolution.outcome)invalid('Resposta incompatível com a resolução autorizada.')
  const contrary=resolution.outcome==='sucesso'?'falha|falhou|fracassou':resolution.outcome==='falha'?'sucesso|passou|foi bem-sucedid[oa]':''
  const conflicting=contrary&&new RegExp('(?:resultado(?: do teste)?\\s*[:=–-]\\s*|teste (?:foi |deu )?(?:um |uma )?|você (?:obteve |teve )?)('+contrary+')\\b','iu')
  if(turn.lines.some(l=>conflicting&&conflicting.test(l.text)||/\b(?:CD|total|rolagem|modificador|você rolou)\s*[:=]?\s*[+-]?\d/iu.test(l.text)))
   invalid('A narrativa contradiz o resultado do teste.')
  delete turn.verdict
  a.resolution=resolution
  turn.resolved=resolution.checkId
 }
 if(a.outside){turn.check=null;return}
 if(!turn.check)return
 const c=turn.check
 a.checkId=randomUUID()
 a.checkCampaign=campaign
 if(c.basis==='secret'){
  if(!Number.isSafeInteger(c.dc))invalid('CD secreta ausente.')
  const dc=c.dc
  c.dc=null
  // Free text and suggested checks are also sent to the browser.
  const privateNumber=new RegExp('(?:^|[^0-9])'+dc+'(?:$|[^0-9])')
  const repeatsDC=value=>typeof value==='string'?privateNumber.test(value):
   value&&typeof value==='object'&&Object.values(value).some(repeatsDC)
  const {metrics,authority,memory,...publicFields}=turn
  if(repeatsDC(publicFields)||
     turn.suggestions?.some(s=>s.check?.dc===dc))invalid('CD secreta repetida em conteúdo público.')
  if(pendingSecrets.size>=256)pendingSecrets.delete(pendingSecrets.keys().next().value)
  pendingSecrets.set(a.checkId,dc)
 }else if(c.basis==='fixed'&&!Number.isSafeInteger(c.dc)||['opposed','unknown'].includes(c.basis)&&c.dc!==null)
  invalid('Critério e CD incompatíveis.')
}
function keepSecrets(old,next,campaign){
 if(Object.hasOwn(next,'_checkDC'))invalid('CD privada pertence à mesa.')
 const secrets={...old?._checkDC}
 const row=next.log[0]?.turn
 if(row?.authority?.checkId&&next.log.length>(old?.log.length??0)){
  if(row.id!==row.authority.checkId||row.authority.checkCampaign!==campaign)invalid('Solicitação de teste incompatível.')
  if(row.check?.basis==='secret'){
   if(!pendingSecrets.has(row.id))invalid('Solicitação privada expirada.')
   secrets[row.id]=pendingSecrets.get(row.id)
  }
 }
 for(const id of Object.keys(secrets))if(!next.log.some(l=>l.turn?.check&&l.turn.id===id))delete secrets[id]
 if(Object.keys(secrets).length)next._checkDC=secrets
}
function validResolution(turn,db){
 const last=db.log?.find(l=>l.turn)?.turn
 const decision=turn.authority?.resolution
 if(!last?.check)return !decision&&!turn.resolved
 const row=db.log.find(l=>l.dice&&l.checkId===last.id)
 return !!row&&turn.actor===last.actor&&turn.resolved===last.id&&!turn.check&&
  !db.log.some(l=>l.turn?.resolved===last.id)&&equal(decision,row.adjudication??adjudicate(db,last,row.roll??{}))
}
module.exports={schemaForCheck,adjudicate,prepare,keepSecrets,validResolution}
