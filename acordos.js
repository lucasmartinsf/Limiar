// One transition per signed narrative turn. The journal and quest receipts are
// authoritative. No mutable registry, second balance or inference from old prose.
const {randomUUID}=require('node:crypto')
const world=require('./mundo')
const {key}=require('./localizacao')
const {gold,balance,prices,quote,mentions,intention,moneyKeys,reject}=require('./moedas')
const {present}=require('./npc')
const string={type:'string'}
function shape(ops,fields){
 const properties={op:{type:'string',enum:ops},...fields}
 return {type:'object',properties,required:Object.keys(properties),additionalProperties:false}
}
const ref={id:string,revision:{type:'integer'}}
const schema={anyOf:[{type:'null'},
 shape(['offer'],{npcId:string,kind:{type:'string',enum:['quest','work','service','purchase','transfer']},
  subject:string,condition:string,value:string,advance:{type:'boolean'}}),
 shape(['counter','revise'],{...ref,value:string}),
 shape(['revise'],{...ref,value:string,condition:string,advance:{type:'boolean'}}),
 shape(['accept','decline','reject','defer','cancel','complete','default','release','settle'],ref)
]}
const terminal=a=>['closed','declined','cancelled'].includes(a.status)
const actor=(db,i)=>db.people[i].entityId||'actor:'+i
function read(log){
 const states=new Map(),receipts=new Map()
 for(const row of log){
  if(row.reward?.kind==='quest')receipts.set(row.reward.source,row.reward.id)
  const a=row.turn?.authority?.resourcePlan?.agreement
  if(!a||states.has(a.id))continue
  const settlement=receipts.get(a.questId)
  states.set(a.id,settlement?{...a,settlement,status:'closed',op:'settle'}:a)
 }
 return [...states.values()]
}
const byQuest=(log,id)=>id&&read(log).find(a=>a.questId===id)
const here=(p,ctx)=>present(p,{destination:ctx.origin,locationId:ctx.originId})
const relevant=(a,p,ctx)=>p&&(here(p,ctx)||mentions(ctx.action,p)||key(ctx.action).includes(key(a.subject)))
function context(ctx){
 const id=actor(ctx.db,ctx.index)
 const parties=new Map(ctx.locations.records.filter(p=>p.kind==='Pessoa').map(p=>[p.entityId,p]))
 const priority=a=>Number(mentions(ctx.action,parties.get(a.npcId))||includes(ctx.action,a.subject))*2+Number(a.status==='pending')
 return read(ctx.history).filter(a=>a.actorId===id&&!terminal(a)&&relevant(a,parties.get(a.npcId),ctx))
  .sort((a,b)=>priority(b)-priority(a))
  .slice(0,6).map(({origin,actorId,op,...terms})=>terms)
}
function amount(value){
 const {unit,cents}=gold(value)
 if(!cents||cents>99999900)reject('Preço fora dos limites do acordo.','agreement-price')
 return balance('0 '+unit,cents)
}
const words=s=>key(s).split(' ').filter(w=>w.length>=4&&!['para','pela','pelo','voce','como','trabalho','ajudar','servico','proposta','antes','depois'].includes(w))
const includes=(text,s)=>(' '+key(text)+' ').includes(' '+key(s)+' ')
const related=(text,s)=>words(s).some(w=>includes(text,w))||!!key(s)&&includes(text,s)
const actionPrice=text=>{
 const values=prices(text).map(quote)
 if(!values.length){
  const m=key(text).match(/\bpor (\d+|uma?|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)$/)
  if(m)values.push(quote(m[1]+' peças de ouro'))
 }
 return values
}
function checkPrice(text,value,required=false){
 const values=prices(text).map(quote)
 for(const m of text.matchAll(/\b(uma?|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez) peças?\b(?! de ouro)/giu))values.push(quote(m[1]+' peças de ouro'))
 if(required&&!values.length||values.some(v=>v!==gold(value).cents))
  reject('Há valores incompatíveis ou falta confirmar o preço do acordo. Esclareça os termos.','agreement-price')
}
function invalid(){reject('Transição indisponível. Confira a etapa e as condições do acordo.','agreement-state')}
function unclear(){reject('Identifique o serviço ou a missão e a contraparte antes de prosseguir.','agreement-ambiguous')}
function partyFor(f,people){
 const matches=people.filter(p=>f.giver===p.entityId||mentions(f.giver,p))
 return matches.length===1?matches[0]:null
}
function speech(turn,p){
 return turn.lines.filter(l=>l.entityId?l.entityId===p.entityId:mentions(l.speaker,p)||key(l.speaker)==='narrador'&&mentions(l.text,p)).map(l=>l.text).join(' ')
}
const stages={Aceita:'accept',Recusada:'decline',Adiada:'defer',Fracassada:'cancel','Consequência pendente':'complete','Concluída':'complete'}
const statusFor={accept:'Aceita',decline:'Recusada',defer:'Adiada',cancel:'Fracassada',complete:'Consequência pendente',settle:'Concluída'}
// Compatibility is restricted to a new public, priced task, or a reference to
// an already bound ID. Never import stored private proposals or old promises.
function legacy(f,people,ctx,turn){
 if(f.status!=='Oferecida'||!f.name.trim()||!f.note.trim()||!f.reward)return
 const p=partyFor(f,people),values=prices(f.reward)
 if(!p||!here(p,ctx)||values.length!==1||!/^(\d+)\s*(GP|PO)(?:\s+por pessoa)?(?:\s+se concluíd[ao])?\.?$/iu.test(f.reward.trim()))return
 const text=speech(turn,p)
 if(!prices(text).length||!related(text,f.note)||!/\b(trabalho|ajuda|preciso|pago|ofereco|recompensa)\b/.test(key(text)))return
 if(world.namedEntities(ctx.locations.records,'Missão',f.name).some(r=>!partyFor(r,people)||partyFor(r,people)===p))return
 return {op:'offer',kind:'quest',npcId:p.entityId,value:values[0],subject:f.note,condition:f.note,advance:false}
}
function can(a,op){
 if(terminal(a))return false
 switch(op){
 case 'counter':case 'revise':return !a.settlement&&['offered','accepted'].includes(a.status)
 case 'decline':case 'accept':return a.pending?a.pending.by==='npc':a.status==='offered'
 case 'reject':return a.pending?.by==='player'
 case 'cancel':return a.status==='accepted'&&!a.settlement
 case 'complete':return a.status==='accepted'&&['quest','work','service'].includes(a.kind)
 case 'settle':
  // A direct purchase or agreed advance can itself express acceptance. A
  // counteroffer must be resolved first. Work still needs completion.
  return !a.settlement&&(a.status==='pending'||!a.pending&&['offered','accepted'].includes(a.status)&&
   (a.advance||['purchase','transfer'].includes(a.kind)))
 case 'release':return a.status==='pending'||a.withheld&&a.status==='accepted'
 case 'default':return a.status==='pending'||a.status==='accepted'
 case 'defer':return true
 }
 return false
}
function authorize(ctx,a,states,people,op,price){
 const input=key(ctx.action).replace(/^eu /,'')
 const fromPlayer=['accept','decline','counter','settle'].includes(op)
 const named=people.filter(p=>mentions(ctx.action,p))
 if(named.length&&(!named.some(p=>p.entityId===a.npcId)||named.length>1))unclear()
 if(!fromPlayer)return 'npc'
 if(/\b(nao|se|ou|talvez|depois|mas|caso|antes|amanha|outr[ao])\b/.test(input)||
    ctx.action.includes(';')||op!=='counter'&&ctx.action.includes('?'))unclear()
 const given=actionPrice(ctx.action)
 if(given.length>1||given.length&&given[0]!==gold(price).cents)reject('O preço indicado diverge do acordo.','agreement-price')
 if(op==='counter'&&(!given.length||!/\b(por|ofereco|proponho|contraproposta)\b/.test(input)))unclear()
 if(op==='decline'&&!/^recuso\b/.test(input))unclear()
 if(op==='accept'){
  const decision=input.match(/^(aceito|fechado|pode fazer|combinado|confirmo|sim)\b(.*)$/)
  if(!decision)unclear()
  const rest=decision[2].trim()
  if(rest&&!ctx.choice?.status&&!related(rest,a.subject)&&!named.length&&
     !/^(?:(?:o |a )?(?:trabalho|proposta|missao|servico|acordo) ?)?(?:por [\d ]+ (?:gp|po))?$/.test(rest))unclear()
 }
 if(op==='settle'){
  const intent=input==='aqui esta o pagamento'?'debit':intention(ctx)
  if(intent!==a.direction)reject('Indique se deseja receber ou pagar o combinado.','direction-conflict')
  const task=a.questId&&ctx.locations.records.find(f=>f.entityId===a.questId)
  const references=[a.subject,task?.name,...named.flatMap(n=>[n.name,...n.aliases||[]])].filter(Boolean)
  const rest=references.sort((x,y)=>y.length-x.length).reduce((s,term)=>s.replace(' '+key(term)+' ',' '),' '+input+' ')
  // A credit verb alone is not consent to convert a different delivery into gold.
  const ordinary=new Set('a o os as de da do dos das por pelo pela para ao com e eu aqui esta claro tome pagamento adiantado combinado acordo servico missao trabalho recompensa moedas moeda ouro peca pecas valor quantia gp po confirmo aceito receber pago recebo compro entrego dou transfiro recolho'.split(' '))
  if(rest.trim().split(' ').some(w=>w&&!ordinary.has(w)&&!/^\d+$/.test(w)&&!words(a.subject).includes(w)))unclear()
 }
 // A model-selected id alone cannot disambiguate two choices.
 let possible=states.filter(b=>b.actorId===a.actorId&&can(b,op)&&
  (op!=='settle'||b.direction===a.direction)&&(!named.length||named[0].entityId===b.npcId)&&
  people.some(p=>p.entityId===b.npcId&&here(p,ctx)))
 if(ctx.choice?.entityId&&ctx.choice.status)possible=possible.filter(b=>b.questId===ctx.choice.entityId)
 const specific=possible.filter(b=>includes(input,b.subject)||b.questId&&ctx.locations.records.some(f=>f.entityId===b.questId&&includes(input,f.name)))
 if(specific.length)possible=specific
 else if(['accept','decline'].includes(op)&&!ctx.choice?.status&&ctx.locations.records.some(r=>r.kind==='Missão'&&
  ['Oferecida','Adiada'].includes(r.status)&&!states.some(b=>b.questId===r.entityId)&&
  (!named.length||partyFor(r,people)===named[0])))unclear()
 if(possible.length!==1||possible[0].id!==a.id)unclear()
 return ctx.selected?'suggestion':ctx.choice?.status?'quest':'agreement'
}

function resolveProposal(proposal,ctx,turn,states,people,tasks,transaction,card){
 const {db,locations,choice}=ctx,actorId=actor(db,ctx.index),fact=tasks[0]
 const facts=tasks.flatMap(f=>{
  if(f.entityId){
   const target=locations.records.find(r=>r.kind==='Missão'&&r.entityId===f.entityId)
   if(!target)reject('Missão não identificada no atlas.','agreement-quest')
   return [target]
  }
  const issuer=partyFor(f,people)
  const same=world.namedEntities(locations.records,'Missão',f.name)
  if(!issuer||same.length<2&&f.status!=='Oferecida')return same
  return same.filter(r=>!partyFor(r,people)||partyFor(r,people)===issuer)
 })
 // The previous public objective + giver can survive a title change. An
 // unqualified similarity between two titles is never an identity key.
 if(!proposal&&!facts.length&&fact?.note){
  const party=partyFor(fact,people)
  const same=states.filter(a=>a.questId&&a.actorId===actorId&&a.npcId===party?.entityId&&
   locations.records.some(f=>f.entityId===a.questId&&key(f.note)===key(fact.note)))
  if(same.length>1)unclear()
  if(same.length)facts.push({entityId:same[0].questId})
 }
 const linked=states.filter(a=>a.questId&&(card&&a.questId===card.entityId||facts.some(f=>f.entityId===a.questId)))
 if(!proposal&&linked.length){
  const a=linked[0]
  const op=transaction?.key==='receipt'&&fact?.status==='Concluída'?'settle':stages[card?choice.status:fact.status]
  if(!op||linked.length!==1)invalid()
  proposal={op,id:a.id,revision:a.revision}
 }
 if(!proposal&&fact&&!ctx.npcTurn&&!turn.check&&!db.board?.mode&&!ctx.resolution)proposal=legacy(fact,people,ctx,turn)
 if(!proposal&&transaction){
  const id=transaction.payerId||transaction.recipientId
  const matches=states.filter(a=>a.actorId===actorId&&a.npcId===id&&
   (transaction.key==='receipt'?a.direction==='credit':a.direction==='debit'&&(!terminal(a)||!prices(ctx.action).length||gold(a.value).cents===gold(transaction.value).cents)))
  if(matches.length){
   const ready=matches.filter(a=>can(a,'settle'))
   if(ready.length!==1)unclear()
   proposal={op:'settle',id:ready[0].id,revision:ready[0].revision}
  }
 }
 return {proposal,linked,facts}
}

function questTransition(ctx,a,old,p,fact,card){
 const {locations}=ctx,{op}=a
 const r=old&&locations.records.find(f=>f.kind==='Missão'&&f.entityId===old.questId)
 if(old&&!r)invalid()
 let status=op==='offer'?'Oferecida':statusFor[op]
 if(op==='decline'&&old.pending||op==='defer'&&old.status!=='offered')status=undefined
 if(fact&&fact.status!==(status||r?.status)&&!(op==='complete'&&fact.status==='Concluída'))invalid()
 if(status){
  if(status!==r?.status&&!require('./missoes').allowed(r?.status,status))invalid()
  ctx.questFact={kind:'Missão',name:r?.name||fact.name,giver:p.name,reward:a.value,status,
   ...(r?{entityId:r.entityId}:{entityId:'new:'+a.id,note:fact.note,place:fact.place}),
   ...(a.settlement?{receipt:a.value}:{})}
 }
 ctx.handledChoice=!!card
}

function prepare(turn,ctx,audit){
 let proposal=turn.agreement
 delete turn.agreement
 const {db,index,locations,history,choice}=ctx
 if(db.system!=='dnd'||ctx.outside){
  if(proposal)invalid()
  return
 }
 const actorId=actor(db,index),states=read(history)
 const people=locations.records.filter(r=>r.kind==='Pessoa')
 const tasks=turn.world.filter(f=>f.kind==='Missão')
 const transaction=turn.dndUpdates?.find(u=>moneyKeys.includes(u.key))
 const fact=tasks[0],card=choice?.status&&locations.records.find(r=>r.kind==='Missão'&&r.entityId===choice.entityId)
 const {linked,facts,proposal:resolved}=resolveProposal(proposal,ctx,turn,states,people,tasks,transaction,card)
 if(!resolved)return
 proposal=resolved
 const {op}=proposal,old=states.find(a=>a.id===proposal.id)
 const trace=audit.agreement={proposed:op,actorId,id:old?.id,questId:old?.questId,npcId:old?.npcId,
  previous:old?.value,revision:old?.revision,requestedRevision:proposal.revision}
 if(!old&&op!=='offer')reject('Acordo não identificado. Confira o compromisso indicado.','agreement-unknown')
 if(old&&old.revision!==proposal.revision)reject('Os termos mudaram. Confira a proposta vigente.','agreement-stale')
 if(old?.settlement&&op==='settle')reject('Este compromisso já foi liquidado.','agreement-paid')
 if(ctx.npcTurn||ctx.resolution||turn.check||db.board?.mode||turn.combat||tasks.length>1||transaction&&op!=='settle'||
    turn.changes.some(c=>['damage','hp','items'].includes(c.field)))invalid()
 if(old&&(old.actorId!==actorId||!can(old,op)))invalid()
 const p=people.find(p=>p.entityId===(old?.npcId||proposal.npcId))
 if(!p||!here(p,ctx))reject('Contraparte ausente ou não identificada.','agreement-party')
 trace.npcId=p.entityId
 const text=speech(turn,p),lines=turn.lines.map(l=>l.text).join(' ')
 const value=proposal.value!==undefined?amount(proposal.value):op==='accept'&&old.pending?old.pending.value:old?.value
 trace.requestedValue=value
 if(['offer','revise','release','reject','default'].includes(op)&&!text)invalid()
 if(['offer','revise','accept','release','complete'].includes(op)&&/\b(nao aceito|sem acordo|recuso|nao ofereco|nao posso pagar)\b/.test(key(lines)))invalid()
 if(['offer','revise','accept','complete','settle','release'].includes(op)){
  checkPrice(lines,value)
  if(op==='offer'||op==='revise')checkPrice(text,value,true)
  for(const s of turn.suggestions||[])if(/^(aceito|recebo|pago|confirmo|fechado)\b/.test(key(s.text)))checkPrice(s.text,value)
 }
 const kind=old?.kind||proposal.kind
 if(op==='offer'||op==='revise'){
  if(['quest','work'].includes(kind)?/\b(cobro|custa|voce me paga|me pague)\b/.test(key(text)):
     /\b(pago|pagarei|voce recebe)\b/.test(key(text)))invalid()
  if(proposal.condition!==undefined){
   const {subject,condition,advance}=proposal
   if(condition.length>200||condition&&!related(text,condition)||
      ['quest','work'].includes(kind)&&!key(condition)||
      advance&&(kind!=='service'||!/\b(adiantad[oa]s?|antes|antecipad[oa]s?|adiantamento)\b/.test(key(text))))invalid()
   if(op==='offer'&&(!key(subject)||subject.length>140||!related(text,subject)))invalid()
  }
 }
 if(linked.some(a=>a!==old)||card&&card.entityId!==old?.questId||kind!=='quest'&&fact)invalid()
 if(kind==='quest'){
  if(op==='offer'&&(!fact||!fact.name.trim()||fact.status!=='Oferecida'||facts.length))invalid()
  if(card&&stages[choice.status]!==op)invalid()
  if(fact){
   if(fact.giver&&partyFor(fact,people)!==p||fact.entityId&&fact.entityId!==old?.questId||
      facts.some(f=>f.entityId!==old?.questId))invalid()
   if(fact.reward){
    checkPrice(fact.reward,value)
    if(!/^\d+\s*(GP|PO)(?:\s+por pessoa)?(?:\s+se concluíd[ao])?\.?$/iu.test(fact.reward.trim()))invalid()
   }
   turn.world=turn.world.filter(f=>f!==fact)
  }
  if(!Number.isInteger(gold(value).cents/100))invalid()
 }
 let a
 if(op==='offer'){
  const {subject,condition,advance}=proposal
  if(kind==='quest'&&!related(text,fact.note||fact.name))invalid()
  if(states.some(b=>b.actorId===actorId&&b.npcId===p.entityId&&key(b.subject)===key(subject)&&!terminal(b)))unclear()
  if(kind==='work'&&locations.records.some(f=>f.kind==='Missão'&&partyFor(f,people)===p))invalid()
  if(kind==='quest'&&states.some(b=>b.npcId===p.entityId&&b.questId&&
     locations.records.some(f=>f.entityId===b.questId&&key(f.note)===key(fact.note))))unclear()
  a={id:randomUUID(),origin:audit.intentId,actorId,npcId:p.entityId,subject,condition,advance,kind,
   direction:['quest','work'].includes(kind)?'credit':'debit',status:'offered',revision:1,value,op}
  trace.basis='public-offer'
 }else{
  trace.basis=authorize(ctx,old,states,people,op,value)
  a={...old,op,revision:old.revision+1}
  switch(op){
  case 'counter':case 'revise':
   a.pending={by:op==='counter'?'player':'npc',value}
   if(op==='revise'&&proposal.condition!==undefined){
    a.pending.condition=proposal.condition
    a.pending.advance=proposal.advance
   }
   break
  case 'accept':
   a.status='accepted';a.value=value
   if(a.pending?.condition!==undefined){a.condition=a.pending.condition;a.advance=a.pending.advance}
   delete a.pending
   break
  case 'decline':
   if(!a.pending)a.status='declined'
   delete a.pending
   break
  case 'reject':delete a.pending;break
  case 'cancel':
   if(!/^cancelo\b/.test(key(ctx.action))&&!/\b(cancelad[oa]|cancelo|desisto|desfeito)\b/.test(key(text)))invalid()
   a.status='cancelled';delete a.pending
   break
  case 'defer':break
  case 'complete':
   if(!related(lines,a.subject)&&!related(lines,a.condition)&&
      !(text&&/\b(trabalho|servico|tarefa|missao)\b/.test(key(lines))))invalid()
   if(states.some(b=>b!==old&&b.actorId===actorId&&b.npcId===p.entityId&&can(b,op))&&
      !related(lines+' '+ctx.action,a.subject)&&!related(lines+' '+ctx.action,a.condition))unclear()
   if(!/\b(terminou|termino|pront[ao]|concluid[ao]|cumprid[ao]|finalizad[ao]|terminad[ao])\b/.test(key(lines))||
      /\b(nao|ainda falta concluir|se terminar)\b/.test(key(lines)))invalid()
   a.status=a.settlement?'closed':'pending';delete a.pending
   break
  case 'default':a.withheld=true;delete a.released;break
  case 'release':
   if(!/\b(pode receber|pode pagar|autorizo|disponivel|pagamento pronto|pagamento esta pronto)\b/.test(key(text))||includes(text,'não'))invalid()
   delete a.withheld;a.released=true
   break
  case 'settle':
   if(a.withheld)invalid()
   a.settlement=audit.intentId
   a.status=a.advance&&a.status!=='pending'?'accepted':'closed'
   delete a.pending
   if(!transaction){
    const entry=a.direction==='credit'?{key:'receipt',payerId:p.entityId}:
     {key:kind==='transfer'?'transfer':'payment',recipientId:p.entityId,item:kind==='purchase'?a.subject:''}
    turn.dndUpdates.push({...entry,value:a.value})
   }
   break
  }
 }
 if(kind==='quest')questTransition(ctx,a,old,p,fact,card)
 ctx.agreement=a
 Object.assign(trace,{id:a.id,revision:a.revision,value:a.value,proposedValue:a.pending?.value,status:a.status,settlement:a.settlement})
}
module.exports={schema,read,context,prepare,byQuest,actor}
