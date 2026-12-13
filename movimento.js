const {randomUUID,createHash}=require('node:crypto')
const {continueTravel,key,withoutArticle,travel,references,evidence,conflict,names,starts}=require('./localizacao')
const version='spatial-1'
const fields={
 type:{type:'string',enum:['stay','intend','travel','arrive','cancel','redirect','local','approach']},
 destinationId:{type:'string',maxLength:180},name:{type:'string',maxLength:120},
 discover:{type:'boolean'},blocked:{type:'boolean'},reason:{type:'string',maxLength:280},
 arrivalLine:{type:['integer','null']}
}
const schema={anyOf:[{type:'null'},{type:'object',properties:fields,required:Object.keys(fields),additionalProperties:false}]}

function prompt(origin,places,trip){
 const catalog=places.map(({entityId,name,aliases,status,place,zone})=>[entityId,name,aliases,status,place,zone])
 return 'Espaço '+version+' [id,nome,aliases,status,local,zona] '+JSON.stringify({origin,trip,catalog})+
 '. Orientações, perguntas e planos futuros usam movement null. Uma decisão clara pode resultar em arrive neste turno se o caminho estiver livre. Interprete referências pelo diálogo. movement null sem deslocamento, stay mantém viagem, intend planeja, travel percorre, redirect troca destino, cancel abandona, arrive só na chegada efetiva autorizada. Informe destinationId conhecido ou name, vazio se inaplicável. discover apenas para lugar novo fundamentado. reason justifica, blocked indica impedimento. Para sair ou circular sem destino use local com nome e ID vazios. Para parar diante de um lugar conhecido use approach com o ID dele, sem entrar. Movimentos dentro da cena não mudam o local. Em arrive, local e approach, arrivalLine aponta a linha do Narrador da transição (desde 0), senão null. A origem e a viagem acima prevalecem sobre memória e eventos. Não imponha ações. Omita scene e changes.scene. A mesa cria a visita. Registre lugares indicados como Lugar Conhecido.\n'
}
const label=s=>withoutArticle(key(s))
const matches=(place,text)=>names(place).some(n=>label(n)===label(text))
const blocked=place=>['interditado','bloqueado','inacessivel','fechado','interditada','bloqueada','fechada'].includes(key(place.status))

function identify(proposal,places,trip,context){
 const {destinationId:id,name,discover}=proposal
 const matchesByName=name?places.filter(p=>matches(p,name)):[]
 let place
 if(discover){
  if(id||!label(name)||matchesByName.length||!key(proposal.reason)||label(name)===label(context.origin))
   conflict('invalid-discovery','Descoberta sem fundamento ou já registrada. Indique um destino distinto.')
  place={name:name.trim(),entityId:randomUUID()}
  context.audit.identity='discovery'
 }else{
  const lookup=id||(!name&&trip?.id)
  const found=lookup?places.filter(p=>p.entityId===lookup):matchesByName
  if(found.length!==1)conflict(found.length?'ambiguous':'unknown','Destino ausente ou ambíguo. Especifique um lugar conhecido ou esclareça a descoberta.')
  place=found[0]
  if(name&&!matches(place,name))conflict('identity-conflict','O nome e o identificador do destino divergem.')
  context.audit.identity=lookup?'id':'name'
 }
 context.audit.resolved={id:place.entityId,name:place.name}
 return place
}

// A request for directions or a later plan supplies no permission to start a journey.
function purpose(action){
 const input=key(action).replace(/^eu /,'')
 if(action.includes('?')||/^(?:onde|como|pergunto|quero saber)\b/.test(input)||
    /^(?:peco|solicito)\b/.test(input)&&/\b(?:indique|indicacoes|orientacoes|direcoes|caminho|rota)\b/.test(input))return 'directions'
 if(/^(?:pretendo|planejo|penso em)\b/.test(input)||/\b(?:mais tarde|amanha|outro dia|depois de descansar)\b/.test(input))return 'future-plan'
 return 'action'
}

function submittedTarget(input,selected){
 const direct=travel(input)
 if(direct)return direct
 // Strip a route adjunct only from a movement command with an explicit endpoint.
 const route=input.match(/^(sigo|caminho|vou|avanco|corro|viajo) (?:pelas?|pelos?|por) (.+?) ate (.+)$/)
 if(route&&!/\b(?:se|mas|nao|sem|antes|e|ou)\b/.test(route[2]))return label(route[3])
 if(selected){
  const path=input.match(/^(?:pego|percorro|tomo) (?:a|o) (?:rua|estrada|trilha|caminho) [\w ]+? ate (.+)$/)
  if(path&&!/\b(?:se|mas|nao|sem|antes|e|ou)\b/.test(input))return label(path[1])
 }
 return ''
}

// Bind the selected destination to public evidence that predates this proposal.
function offeredDestination(input,offer,places){
 const clauses=input.split(' e ')
 if(clauses.length>2||input.split(' ').some(w=>['se','ou','nao','sem','mas','antes','talvez','caso'].includes(w)))return
 if(clauses.length===2&&!['atravesso','cruzo','saio','passo'].includes(clauses[0].split(' ')[0]))return
 const target=submittedTarget(clauses.at(-1),true)
 if(!target)return
 const options=places.filter(p=>names(p).some(n=>starts(label(n),target)))
 if(options.length>1)conflict('ambiguous','Há mais de um destino para essa sugestão. Especifique o lugar.')
 const only=options[0]
 if(!only)return
 if(matches(only,target))return only
 // A shortened name needs corroboration in the very turn that supplied the choice.
 const indicated=offer?.world?.some(f=>f.kind==='Lugar'&&
  ['conhecido','lugar conhecido','visitado'].includes(key(f.status))&&
  (f.entityId?f.entityId===only.entityId:matches(only,f.name)))
 if(indicated)return only
}

function retracing(input){
 const words=input.split(' ')
 if(words[0]==='saio'&&words[1]==='e')words.splice(0,2)
 return ['volto','retorno','regresso'].includes(words.shift())&&
  ['pelo caminho por onde vim','por onde vim','pelo mesmo caminho'].includes(words.join(' '))
}

// Only independently anchored actions can skip the player's confirmation.
function authorize(place,context,places,trip){
 const {action,history,priorTarget,resolving}=context
 const input=key(action).replace(/^eu /,'')
 if(resolving)return !!trip&&trip.id===place.entityId&&context.travelCheck
 if(!input||purpose(action)!=='action'||/^(?:pergunto|observo|examino|converso|digo|menciono|desisto|cancelo|espero|fico|nao|quero saber|como|onde)\b/.test(input))
  conflict('unauthorized','A ação não autoriza esse deslocamento. Indique se pretende viajar.')
 const continuation=trip&&continueTravel(input)
 if(continuation&&!continuation[1]&&trip.id===place.entityId)return true
 if(retracing(input)){
  const {routeIds,hereId}=context.locations
  const previous=routeIds?.at(-2)
  const arrival=history.find(t=>t.authority?.movement==='arrived')?.authority
  const from=places.find(p=>p.entityId===previous)
  if(from&&previous!==place.entityId)conflict('different-target','O destino não corresponde ao caminho de volta.')
  if(!from||routeIds.at(-1)!==hereId||!arrival||arrival.locationId!==hereId||!matches(from,arrival.origin)){
   context.audit.confirmationReason='uncertain-return-route'
   return false
  }
  context.audit.authorization='previous-visit'
  return true
 }
 if(context.selected){
  const offered=offeredDestination(input,history[0],places)
  if(offered){
   if(offered.entityId!==place.entityId)conflict('different-target','O destino diverge da sugestão escolhida.')
   context.audit.authorization='selected-destination'
   return true
  }
 }
 const target=continuation?.[1]?label(continuation[1]):submittedTarget(input,context.selected)
 if(!target){
  context.audit.confirmationReason='unclear-action'
  return false
 }
 const linked=references(target,history,places)
 if(target===priorTarget&&trip&&!linked.includes(key(trip.name)))linked.push(key(trip.name))
 if(linked.length>1)conflict('ambiguous','Há mais de um lugar possível. Especifique o destino.')
 if(linked.length&&!matches(place,linked[0]))conflict('different-target','A indicação anterior aponta para outro destino.')
 if(matches(place,target)||linked.length){
  if(places.some(p=>p.entityId!==place.entityId&&matches(p,target)))conflict('ambiguous','Escolha um destino pelo alias exclusivo.')
  return true
 }
 // A recent public indication can ground an indirect instruction, never a same-turn assertion.
 const indicated=history.find(t=>t.world?.some(f=>f.kind==='Lugar'&&f.status==='Conhecido'))
 const options=indicated?.world.filter(f=>f.kind==='Lugar'&&f.status==='Conhecido')||[]
 const indirect=['estabelecimento','destino'].includes(target)||/^(?:local|lugar|caminho) indicado\b/.test(target)
 const described=options.filter(f=>(' '+key(f.note)+' ').includes(' '+target+' '))
 const candidates=indirect?options:described
 if(candidates.length){
  if(candidates.length!==1)conflict('ambiguous','Há várias indicações. Informe o nome do destino.')
  const indicatedPlace=candidates[0]
  if(indicatedPlace.entityId===place.entityId||!indicatedPlace.entityId&&matches(place,indicatedPlace.name))return true
 }
 if(places.some(p=>matches(p,target))||candidates.length)conflict('different-target','O destino proposto diverge da ação. Esclareça para onde vai.')
 context.audit.confirmationReason='unresolved-reference'
 return false
}

// Spots share a public atlas ID across visits. Crossing a threshold is still a separate arrival.
function territory(place,places){
 if(place.zone==='local')return places.find(p=>p.entityId===place.placeId)||place
 if(place.zone==='approach')place=places.find(p=>p.entityId===place.placeId)||place
 if(!place.place||place.boundary)return place
 const parents=places.filter(p=>place.placeId?p.entityId===place.placeId:matches(p,place.place))
 if(parents.length>1)conflict('ambiguous','O território da posição tem mais de uma referência.')
 return parents[0]?.status==='Visitado'?parents[0]:place
}
function localSpot(proposal,context,places,decision,trip){
 const {action,audit,origin}=context
 const current=places.find(p=>p.entityId===decision.locationId)||{name:origin,entityId:decision.locationId}
 if(!current.entityId||!origin||!context.locations.hereId&&places.filter(p=>matches(p,origin)).length>1)conflict('unknown','A circulação precisa de uma posição de origem.')
 const area=territory(current,places)
 const approach=proposal.type==='approach'
 if(proposal.discover||!approach&&(proposal.name||proposal.destinationId))
  conflict('local-target','Separe a descoberta do passeio. Para se aproximar, indique o lugar já conhecido.')
 const anchor=approach?identify(proposal,places,null,context):area
 if(approach){
  if(anchor.zone||anchor.entityId===current.entityId)conflict('same-origin','A aproximação não pode atravessar a entrada nem repetir a posição.')
  if(trip&&trip.id!==anchor.entityId)conflict('redirect-required','A aproximação aponta para outro destino.')
  if(territory(anchor,places).entityId!==area.entityId)
   conflict('remote-entrance','Não há vínculo local suficiente. Indique primeiro o trajeto até esse lugar.')
 }
 const id=proposal.type+':'+createHash('sha256').update(anchor.entityId).digest('hex').slice(0,24)
 const name=(approach?'Entrada de ':'Ao ar livre · ')+anchor.name
 const old=places.find(p=>p.entityId===id)
 if(old&&(old.zone!==proposal.type||old.placeId!==anchor.entityId)||places.some(p=>p.entityId!==id&&matches(p,name)))
  conflict('ambiguous','Há outra posição com a mesma referência local.')
 if(approach&&id===decision.locationId)conflict('same-origin','Você já está diante da entrada.')
 const input=key(action).replace(/^(?:eu|nos|vamos) /,'')
 if(purpose(action)!=='action'||/^(?:pergunto|observo|examino|converso|olho|nao|fico|espero|se)\b/.test(input))
  conflict('unauthorized','A ação não autoriza sair ou se aproximar.')
 // The player supplies the scope. A local walk never authorizes a named visit.
 let allowed=false
 if(approach){
  const target=input.match(/^(?:(?:me )?aproximo(?: me)? (?:da|do|de)|(?:vou|sigo|caminho) (?:ate |a )?(?:a )?(?:porta|entrada) (?:da|do|de)) (.+)$/)?.[1]
  if(target){
   const hits=places.filter(p=>matches(p,target))
   if(hits.length>1)conflict('ambiguous','Identifique a entrada sem ambiguidade.')
   if(hits.length&&hits[0].entityId!==anchor.entityId)conflict('different-target','A entrada proposta diverge da ação.')
   allowed=hits.length===1
  }
 }else{
  if(submittedTarget(input,context.selected)||/^(?:entro|entrar|aproximo|me aproximo)\b/.test(input))conflict('different-target','Um destino específico exige a transição correspondente.')
  allowed=/^(?:saio|sair|saimos|caminho|caminhar|caminhamos|ando|passeio|passear|exploro|explorar|dou uma volta|dar uma volta|procuro algo)\b/.test(input)
 }
 if(!allowed||context.resolving||/\b(?:se|talvez|caso|antes|ou|sem sair)\b/.test(input)){
  decision.requiresApproval=true
  audit.confirmationReason='unclear-local-action'
 }else audit.authorization=approach?'approach':'local'
 audit.identity='anchored'
 audit.resolved={id,name}
 return old||{name,entityId:id,placeId:anchor.entityId,place:anchor.name,zone:proposal.type}
}

function mergeVisit(place,facts,visiting,proposal,audit){
 const result={kind:'Lugar',name:place.name,entityId:place.entityId,status:visiting?'Visitado':'Conhecido'}
 const notes=new Set()
 for(const f of facts){
  const status=key(f.status)
  if(!matches(place,f.name)||f.entityId&&f.entityId!==place.entityId||
    !['','conhecido','lugar conhecido',...(visiting?['visitado']:[])].includes(status))
   conflict('duplicate-place','Registros do destino com identidade ou estado incompatível.')
  for(const k of ['place','map','giver','reward']){
   if(!f[k])continue
   const prior=result[k]||place[k]
   if(prior&&key(prior)!==key(f[k]))conflict('duplicate-place','Os dados territoriais ou o mapa do destino divergem.')
   result[k]=f[k]
  }
  if(f.note?.trim())notes.add(f.note.trim())
 }
 result.note=[...notes].join(' · ')||place.note||proposal.reason
 if(facts.length)audit.mergedPlaces=facts.length
 return result
}

function checkPassage(turn,proposal,signal,unresolvedBlock,context){
 const obstacle=turn.lines.some(l=>key(l.speaker)==='narrador'&&/\b(?:ainda nao chegou|impede sua passagem|nao consegue entrar|nao conseguiu chegar|caminho esta bloqueado|ainda falta|ainda esta a caminho)\b/.test(key(l.text)))
 if(unresolvedBlock||proposal.blocked||signal.staying||turn.check||context.failedCheck||obstacle)
  conflict('blocked','A chegada conflita com um impedimento ou teste. Resolva o obstáculo antes de prosseguir.')
 const line=turn.lines[proposal.arrivalLine]
 if(!line||key(line.speaker)!=='narrador'||!key(line.text))conflict('arrival-line','A transição precisa de uma linha narrativa identificável.')
}

function decide(turn,context,decision){
 const {origin,locations,priorTarget,priorNames,npcTurn,audit}=context
 let trip=context.priorTrip
 const places=locations.records.filter(r=>r.kind==='Lugar')
 const proposal=turn.movement
 delete turn.movement
 const purposeCode=context.resolving?'action':purpose(context.action)
 let type=proposal?.type??'stay'
 if(type==='intend'&&purposeCode!=='action'){
  decision.discarded.push(purposeCode)
  type='stay'
 }
 const arriving=type==='arrive'
 const local=type==='local'||type==='approach'
 const unresolvedBlock=trip?.blocked&&!(context.travelCheck&&context.successfulCheck)
 decision.contract=version
 if(proposal?.blocked&&type==='stay'&&trip&&purposeCode==='action')trip={...trip,blocked:true}
 const signal=evidence(turn.lines,origin)
 if(!arriving&&!local&&signal.exited)
  conflict('unresolved-departure','A narrativa descreve uma saída sem posição correspondente. Esclareça a transição ou use circulação local.')
 const visits=turn.world.filter(f=>f.kind==='Lugar'&&key(f.status)==='visitado')
 decision.proposed.visits=structuredClone(visits)
 turn.world=turn.world.filter(f=>!visits.includes(f))
 const mentioned=turn.world.filter(f=>f.kind==='Lugar')
 for(const fact of mentioned){
  const hits=places.filter(p=>fact.entityId?p.entityId===fact.entityId:matches(p,fact.name))
  if(hits.length>1||fact.entityId&&!hits.length)conflict('ambiguous','Referência de lugar inválida ou ambígua no atlas.')
  if(hits.length){
   if(!matches(hits[0],fact.name))conflict('identity-conflict','A referência de lugar combina nome e ID divergentes.')
   fact.name=hits[0].name
   fact.entityId=hits[0].entityId
   // A mention of a previously visited place must never replay its visit in mundo.js.
   if(blocked(hits[0])||hits[0].status==='Visitado'&&key(fact.status)==='conhecido')fact.status=''
  }
 }
 // New discoveries can contradict the narration, but cannot authorize a visit.
 const described=[...places,...mentioned.filter(f=>!f.entityId)]
 const assignIds=()=>{for(const fact of turn.world)if(fact.kind==='Lugar'&&!fact.entityId)fact.entityId=require('./mundo').entityId('Lugar',fact.name)}
 if(!arriving&&!(proposal?.discover&&['intend','travel','redirect'].includes(type)))assignIds()
 if(decision.proposed.sheet.length)decision.discarded.push('sheet-write')
 if(decision.proposed.scene&&key(decision.proposed.scene)!==key(origin))decision.discarded.push('scene-label')
 if(npcTurn&&type!=='stay')conflict('npc-movement','O turno de um NPC não autoriza mudar a viagem do jogador.')
 if(local){
  if(!key(proposal.reason))conflict('missing-reason','Falta a justificativa do movimento.')
  const spot=localSpot(proposal,context,places,decision,trip)
  if(turn.world.some(f=>f.kind==='Lugar'&&matches(spot,f.name)))
   conflict('duplicate-place','A posição local é determinada pela mesa. Esclareça o registro concorrente.')
  if(blocked(spot))conflict('blocked','O acesso ao ambiente está impedido.')
  checkPassage(turn,proposal,signal,unresolvedBlock,context)
  const atSpot=text=>starts(text,label(spot.name))||spot.zone==='approach'&&
   starts(text.replace(/^entrada (?:da|do) /,'entrada de '),label(spot.name))
  if(visits.length||signal.arrivals.some(a=>!atSpot(a.place)&&
   (!a.position||described.some(p=>names(p).some(n=>starts(a.place,label(n)))))))
   conflict('visit-conflict','Uma aproximação ou passeio não autoriza uma visita a outro lugar.')
  if(trip){turn._travel=trip;turn._travelTarget=priorTarget}
  if(spot.entityId===decision.locationId)return decision
  const {name,entityId,place,placeId,zone}=spot
  turn.world.push({kind:'Lugar',name,entityId,place,placeId,zone,status:'Visitado',note:proposal.reason})
  turn.scene=name
  return Object.assign(decision,{movement:'arrived',destination:name,locationId:entityId,reason:proposal.reason})
 }
 if(!arriving){
  if(proposal?.arrivalLine!=null||visits.some(f=>!matches({name:origin},f.name))||
   signal.arrivals.some(a=>!a.position&&!starts(a.place,label(origin))||described.some(p=>p.entityId!==decision.locationId&&starts(a.place,label(p.name)))))
   conflict('unresolved-arrival','A narração ou o atlas indica chegada sem uma transição correspondente. Esclareça a posição.')
  if(visits.length)decision.discarded.push('redundant-visit')
 }
 if(type==='stay'){
  if(proposal?.type==='stay'&&(proposal.discover||proposal.destinationId||proposal.name))decision.discarded.push('stay-target')
  if(priorTarget)turn._travelTarget=priorTarget
  if(priorNames)turn._travelNames=priorNames
  if(trip)turn._travel=trip
  return decision
 }
 if(type==='cancel'){
  if(!priorTarget||proposal.destinationId&&proposal.destinationId!==trip?.id)conflict('no-trip','Viagem a cancelar não identificada.')
  decision.requiresApproval=!/^(?:eu )?(?:desisto|cancelo|interrompo|volto atras|nao vou mais)\b/.test(key(context.action))
  if(decision.requiresApproval)audit.confirmationReason='unclear-cancellation'
  decision.movement='cancelled'
  return decision
 }
 if(type==='redirect'&&!priorTarget)conflict('no-trip','Não existe viagem em curso para redirecionar.')
 audit.identity='unresolved'
 const place=identify(proposal,places,trip,context)
 if(place.entityId===decision.locationId)conflict('same-origin','Esse lugar já é a posição atual.')
 if(trip&&trip.id!==place.entityId&&type!=='redirect')conflict('redirect-required','Há uma viagem para outro local. Indique a mudança de destino.')
 if(!key(proposal.reason))conflict('missing-reason','Falta a justificativa do movimento.')
 if(type==='redirect'&&trip?.id===place.entityId)conflict('same-target','A nova rota aponta para o destino já escolhido.')
 if(arriving&&!submittedTarget(key(context.action).replace(/^eu /,''),context.selected)&&
    /^(?:eu )?(?:me aproximo|aproximo|observo|procuro|exploro|dou uma volta|caminho pelas|vamos caminhar pelas)\b/.test(key(context.action)))
  conflict('unauthorized','Procurar ou se aproximar não autoriza entrar.')
 const automatic=authorize(place,context,places,trip)
 decision.requiresApproval=!automatic
 if(!automatic&&context.resolving)audit.confirmationReason='unrelated-check'
 if(!automatic&&type==='redirect')audit.confirmationReason='destination-change'
 decision.reason=proposal.reason
 decision.targetName=place.name
 if(arriving){
  if(blocked(place))conflict('blocked','O destino está interditado.')
  checkPassage(turn,proposal,signal,unresolvedBlock,context)
  if(visits.some(f=>!matches(place,f.name)||f.entityId&&f.entityId!==place.entityId||!f.entityId&&places.filter(p=>matches(p,f.name)).length>1))
   conflict('visit-conflict','A visita não corresponde ao destino autorizado.')
  for(const claim of signal.arrivals){
   const claimed=described.filter(p=>names(p).some(n=>starts(claim.place,label(n))))
   if(!claimed.length&&!claim.position&&claim.place&&!names(place).some(n=>starts(claim.place,label(n)))&&!['destino','seu destino','ali','la'].includes(claim.place)){
    decision.requiresApproval=true
    audit.confirmationReason='uncertain-arrival-reference'
   }
   if(claimed.length&&!claimed.some(p=>p.entityId?p.entityId===place.entityId:matches(place,p.name)))
    conflict('different-destination','A narrativa posiciona o personagem em outro local.')
  }
  turn.scene=place.name
  Object.assign(decision,{movement:'arrived',destination:place.name,locationId:place.entityId})
 }else{
  decision.movement={intend:'intended',travel:'travelling',redirect:'redirected'}[type]
  turn._travel={id:place.entityId,name:place.name,blocked:proposal.blocked||!!(unresolvedBlock&&type!=='redirect')}
  turn._travelTarget=key(place.name)
 }
 if(arriving||proposal.discover){
  const related=turn.world.filter(f=>f.kind==='Lugar'&&matches(place,f.name))
  const fact=mergeVisit(place,[...related,...visits],arriving,proposal,audit)
  turn.world=turn.world.filter(f=>!related.includes(f))
  turn.world.push(fact)
  assignIds()
 }
 return decision
}
// Only current assertions are checked. A summary can never authorize travel.
function checkContinuity(turn,ctx,memory){
 const a=turn.authority,actor=ctx.db.people[ctx.index]
 const event=turn.changes.find(c=>c.field==='event')
 const places=[...ctx.locations.records,...turn.world].filter(p=>p.kind==='Lugar')
 const changed=a.movement==='arrived'
 const current=places.find(p=>p.entityId===a.locationId)||{name:a.destination}
 for(const text of [event?.value,memory]){
  if(!text)continue
  for(const phrase of text.split(/[.!;\n]/)){
   let s=key(phrase)
   if(s.startsWith(key(actor.name)+' '))s='voce '+s.slice(key(actor.name).length+1)
   if(!/^(?:agora )?(?:voce|voces|o grupo) (?:agora )?(?:esta|estao|permanece|permanecem|sai|saem|deixa|deixam|entra|entram)\b/.test(s))continue
   const claim=evidence([{speaker:'Narrador',text:s}],a.origin)
   if(!changed&&claim.exited||changed&&claim.staying&&!s.includes(label(current.name))||
    claim.arrivals.some(c=>!names(current).some(n=>starts(c.place,label(n)))&&
     places.some(p=>p.entityId!==a.locationId&&names(p).some(n=>starts(c.place,label(n))))))
    conflict('spatial-summary','O resumo do turno contradiz a posição autorizada. Esclareça onde a cena termina.')
  }
 }
 // A scene event stays in its original journal entry, not on the new scene.
 if(changed&&!event&&actor.event){
  const activity=key(actor.event)
  const previous=places.find(p=>p.entityId===ctx.originId)
  const outing=previous?.zone==='local'&&/^(?:caminhando|passeando|explorando|nas ruas)\b/.test(activity)
  if(outing||a.origin&&starts(withoutArticle(activity),label(a.origin)))
   turn.changes.push({field:'event',value:'',region:'',grade:0})
 }
}
module.exports={version,schema,prompt,decide,checkContinuity}
