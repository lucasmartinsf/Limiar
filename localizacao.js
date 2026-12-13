const {entityId}=require('./mundo')
const key=name=>String(name||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const same=(a,b)=>key(a)===key(b)
const names=r=>[r.name,...(r.aliases||[])]
const starts=(text,name)=>!!name&&(text===name||text.startsWith(name+' '))
const withoutArticle=text=>text.replace(/^(?:a|o|as|os|ao|aos|na|no|nas|nos|em|para|ate) +/,'').replace(/^(?:a|o|as|os|ao|aos) +/,'')
function conflict(code,message){
 throw Object.assign(Error(message),{code:'LOCATION',locationCode:code})
}

// Only the player's own destination can ground a non-literal arrival.
function travel(action){
 if(!action||action.includes('?')||/\b(?:sem chegar|paro antes|nao entro|nao chego|desisto)\b/.test(key(action)))return ''
 const match=key(action).match(/^(?:eu )?(?:(?:quero|decido|vou|pretendo) )?(?:vou|vamos|sigo|seguimos|parto|caminho|ando|viajo|retorno|volto|entro|me dirijo|me desloco|avanco|corro|ir|seguir|viajar|voltar|caminhar|entrar|me dirigir|me deslocar) (?:em direcao |rumo )?((?:a|ao|aos|as|ate|em|no|na|nos|nas|para|pro|pra) .+)$/)
 return match?withoutArticle(match[1].replace(/^(?:pro|pra) /,'para ')):''
}
// Bind descriptions only from earlier public statements, never from the proposed visit itself.
function references(target,history,places){
 const found=new Set()
 if(!target)return []
 for(const place of places){
  if(names(place).some(n=>withoutArticle(key(n))===target))found.add(key(place.name))
 }
 for(const turn of history){
  for(const {text} of turn.lines||[]){
   for(const match of text.matchAll(/([\p{Lu}][\p{L}'’-]*(?: +(?!A |O |Uma? |Um )(?:d[aeo]s? +)?[\p{Lu}][\p{L}'’-]*)*),\s*(?:a|o|uma|um) +([\p{L}]+)/gu)){
    if(key(match[2])===target)found.add(key(match[1]))
   }
   for(const match of text.matchAll(/\b([\p{L}]+) +(?:se chama|chamad[ao]|é [ao]) +[“"]?([\p{Lu}][\p{L}'’-]*(?: +(?:d[aeo]s? +)?[\p{Lu}][\p{L}'’-]*)*)/gu)){
    if(key(match[1])===target)found.add(key(match[2]))
   }
  }
 }
 return [...found]
}

// Restrict factual assertions to the narrator. Dialogue and hypothetical travel are not events.
function evidence(lines,origin=''){
 const arrivals=[]
 let ongoing=false,staying=false,departure=false,exited=false
 for(const line of lines){
  if(!same(line.speaker,'Narrador'))continue
  for(const phrase of line.text.split(/[.!;\n]+/)){
   if(phrase.includes('?'))continue
   const text=key(phrase)
   if(/\b(?:se|quando|caso|assim que|antes de|ate que) voces?\b/.test(text))continue
   if(/\bvoce (?:ainda |continua )?(?:segue|caminha|avanca|viaja|esta a caminho|se dirige)\b/.test(text))ongoing=true
   if(/\bvoce (?:ainda esta|permanece|continua parado|nao saiu|nao chegou)\b/.test(text))staying=true
   if(/\bvoce (?:atravessa a ponte|atravessou a ponte|deixa (?:a|o) (?:vila|torre|ponte)|sai (?:da|do))\b/.test(text))departure=true
   if(/\bvoce (?:e|foi) teleportad[oa]\b/.test(text))conflict('teleport','A narração impõe um teleporte sem autorização da mesa.')
   // A material exit is evidence against stay, never authorization for a new destination.
   const exit=text.match(/\b(?:voce|voces|o grupo) (sai|saiu|sairam|saem|deixa|deixam|deixaram|deixou) (?:da|do|a|o) (.+)/)
   if(exit&&(exit[1].startsWith('sa')||starts(withoutArticle(key(origin)),exit[2].split(' ')[0])||
      /\be (?:caminham|caminha|seguem|segue)\b/.test(exit[2])))exited=true
   // A coordinated verb shares the subject of the motion clause.
   if(/\bvoce (?:ja |agora )?esta (?:agora )?(?:dentro|no interior) (?:da|do|de) /.test(text)){
    arrivals.push({place:text.split(/(?:dentro|no interior) (?:da|do|de) /).at(-1)})
    continue
   }
   const statement=text.replace(/\bvoce (?:segue|caminha|avanca|viaja|percorre|continua) (?:\w+ ){0,12}?e (?:finalmente )?(?=chega\b|alcanca\b|entra\b)/,'voce ')
   const claims=statement.matchAll(/\b(?:voce|voces|o grupo) (?:finalmente |ja |agora )?(?:chega(?:m|ram)?|chegou|alcanca(?:m)?|alcancou|entra(?:m)?|entrou|desembarca(?:m)?|adentra(?:m)?|esta(?:o)? (?:agora |ja )?(?=em |na |no |nas |nos )|se encontra(?: agora)?|se ve(?: agora)? (?=em |na |no |nas |nos )|aparece em)\b/g)
   for(const claim of claims){
    const rest=statement.slice(claim.index+claim[0].length).trim()
    if(/^(?:perto|mais perto|a uma conclusao|a conclusao|a pensar|a imaginar|em seguranca|em perigo|em condicoes|em vantagem|em desvantagem|em contato|em acordo|em silencio|em combate|em alerta|em duvida|em pe|em frente|a ouvir|a ver)\b/.test(rest))continue
    const position=/\b(?:esta(?:o)?|se encontra|se ve|alcanca(?:m)?|alcancou)\b/.test(claim[0])
    const changed=/\b(?:agora|ja)\b/.test(claim[0])||text.startsWith('agora voce ')
    arrivals.push({place:withoutArticle(rest),position:position&&!changed})
   }
  }
 }
 return {arrivals,ongoing,staying,departure,exited}
}

function continueTravel(input){
 return input.match(/^(?:continuo|prossigo|continuamos|sigo em frente|avancar ate a proxima decisao)(?: a viagem| a caminhada| o caminho| pela estrada| pelo caminho(?: indicado)?)?(?: (?:ate|para|rumo a) (.+))?$/)
}

function decide(turn,context){
 const {origin,atlas,locations=atlas,outside,action='',priorTarget='',priorNames,history=[],resolving=false,npcTurn=false}=context
 const places=locations.records.filter(r=>r.kind==='Lugar')
 const byName=name=>places.filter(r=>names(r).some(n=>same(n,name)))
 const current=locations.hereId&&places.find(r=>r.entityId===locations.hereId)
 const matching=byName(origin)
 let originId=locations.hereId??null
 if(!originId&&matching.length===1)originId=matching[0].entityId
 if(!originId&&origin&&!matching.length)originId=entityId('Lugar',origin)
 const proposed={visits:[],sheet:turn.changes.filter(f=>f.field==='scene')}
 if(turn.scene!==undefined)proposed.scene=turn.scene
 const discarded=[]
 const decision={origin,destination:origin,locationId:originId||null,reason:'',reviewNarrative:false,proposed,requiresApproval:false,movement:'stay',discarded}
 turn.changes=turn.changes.filter(f=>f.field!=='scene')
 turn.scene=origin
 if(outside){delete turn.movement;return decision}
 if(Object.hasOwn(turn,'movement')){
  return require('./movimento').decide(turn,{audit:{},...context,locations,action,history},decision)
 }
 // Compatibility with pre-spatial responses and AI Lab snapshots.
 const signal=evidence(turn.lines,origin)
 const input=key(action).replace(/^eu /,'')
 const cancelled=/^(?:desisto|cancelo|interrompo a viagem|volto atras|nao vou mais|decido ficar|fico aqui)\b/.test(input)
 const continuation=continueTravel(input)
 const explicit=npcTurn||resolving||cancelled?'':travel(action)
 const resume=!npcTurn&&!cancelled&&priorTarget&&(resolving||continuation&&!action.includes('?'))
 const target=explicit||(resume?withoutArticle(continuation?.[1]||priorTarget):'')
 const pending=cancelled?'':target||priorTarget
 const linked=references(pending,history,places)
 if(pending&&pending===priorTarget){
  for(const label of priorNames||[])if(!linked.includes(label))linked.push(label)
 }
 const isCurrent=name=>same(name,origin)||current&&names(current).some(n=>same(n,name))
 function identify(f){
  const exact=byName(f.name)
  if(f.entityId){
   const record=places.find(r=>r.entityId===f.entityId)
   if(!record||exact.length&&!exact.includes(record))return {error:'invalid-id'}
   return record
  }
  if(exact.length>1)return {error:'ambiguous'}
  if(exact.length)return exact[0]
  const parts=f.name.split(/\s+[—–-]\s+|\s*:\s+/)
  if(origin&&parts.some(isCurrent))return originId?{name:origin,entityId:originId}:{error:'ambiguous'}
  const name=f.name.trim()
  if(!key(name))return {error:'empty'}
  return {name,entityId:entityId('Lugar',name)}
 }
 const visits=[]
 const kept=[]
 for(const fact of turn.world){
  if(fact.kind!=='Lugar'){kept.push(fact);continue}
  const visit=same(fact.status,'Visitado')
  if(visit)proposed.visits.push(structuredClone(fact))
  const place=identify(fact)
  if(place.error){
   if(visit&&signal.arrivals.length)conflict(place.error,'Chegada sem destino inequívoco. Confira o identificador e os homônimos do atlas.')
   discarded.push(place.error);continue
  }
  const normalized={...fact,name:place.name,entityId:place.entityId}
  if(visit){
   normalized.status='Visitado'
   if(place.entityId!==originId){visits.push({place,fact:normalized});continue}
  }
  kept.push(normalized)
 }
 const mentions=(text,place)=>names(place).some(n=>starts(text,withoutArticle(key(n))))
 function matchesTarget(place){
  // A common prefix (Torre / Torre do Sul) cannot authorize the shorter destination.
  const labels=names(place).map(n=>withoutArticle(key(n)))
  return labels.filter(label=>starts(target,label)&&/^(?:$|e |para |com |sem |pela |pelo |agora$)/.test(target.slice(label.length).trim()))
 }
 const candidates=signal.arrivals.filter(a=>{
  if(!a.place)return true
  if(visits.some(v=>mentions(a.place,v.place)))return true
  if(origin&&mentions(a.place,current||{name:origin}))return false
  return !a.position||places.some(p=>mentions(a.place,p))||visits.length||
   [proposed.scene,...proposed.sheet.map(f=>f.value)].some(n=>n&&!isCurrent(n)&&mentions(a.place,{name:n}))
 })
 if(signal.exited&&!candidates.length)
  conflict('unresolved-departure','A saída narrada precisa de uma posição correspondente.')
 if(candidates.length){
  if(candidates.length!==signal.arrivals.length)conflict('two-positions','A narrativa afirma permanência na origem e chegada a outro lugar.')
  if(!visits.length)conflict('missing-visit','O local da cena mudou na narrativa sem uma proposta de chegada ao destino.')
  if(proposed.visits.length!==1)conflict('multiple-visits','A chegada deve indicar uma única visita no atlas.')
  const {place,fact}=visits[0]
  if(signal.staying)conflict('still-at-origin','A narrativa declara permanência e chegada no mesmo turno.')
  if(turn.check)conflict('pending-check','A chegada depende de um teste ainda pendente.')
  if(target&&linked.length>1)conflict('ambiguous','Mais de um destino corresponde à indicação. Repita o deslocamento com o nome completo.')
  const established=linked.length===1&&names(place).some(n=>same(n,linked[0]))
  if(linked.length&&!established)conflict('different-target','O lugar proposto diverge da indicação anterior. Informe o nome do destino.')
  const labels=established?[target]:matchesTarget(place)
  if(!target||!labels.length)
   conflict('unauthorized','A chegada narrada não corresponde a um destino indicado pelo jogador.')
  if(places.some(p=>p.entityId!==place.entityId&&names(p).some(n=>labels.includes(withoutArticle(key(n))))))
   conflict('ambiguous','Há locais homônimos. Indique um alias exclusivo do destino.')
  const reason=fact.note.trim()
  if(!key(reason)||same(reason,place.name)||/\b(?:a caminho|ainda nao chegou|pretende ir|nao chegou|nao saiu|sem chegar)\b/.test(key(reason)))conflict('reason','A chegada proposta não tem justificativa válida.')
  let direct=true
  for(const {place:text} of candidates){
   if(!starts(text,withoutArticle(key(place.name))))direct=false
   const indirect=/^(?:$|(?:la|ali|destino|seu destino|local combinado|fim da viagem)(?:$| e | apos | depois | onde | com ))/.test(text)
   const head=withoutArticle(key(place.name)).split(' ')[0]
   const shortName=text===head&&head.length>2&&!places.some(p=>p.entityId!==place.entityId&&starts(withoutArticle(key(p.name)),head))
   if(!indirect&&!shortName&&!mentions(text,place)&&!(established&&starts(text,target)))conflict('different-destination','A narrativa indica uma chegada diferente da proposta no atlas.')
  }
  kept.push(fact)
  Object.assign(decision,{destination:place.name,locationId:place.entityId,reason,requiresApproval:!(direct&&established&&byName(place.name).length<=1),movement:'arrived'})
 }else{
  if(visits.some(({fact})=>/\b(?:chegou|entrou|adentrou|alcancou)\b/.test(key(fact.note))&&!/\b(?:nao|sem|antes de|impedido)\b/.test(key(fact.note)))&&!signal.staying)
   conflict('unclear-arrival','A visita indica chegada, mas a narração não confirma a posição. Retome pelo nome do destino.')
  if(visits.length)discarded.push('unconfirmed-visit')
  if(pending){
   turn._travelTarget=pending
   if(pending===priorTarget&&context.priorTrip)turn._travel=context.priorTrip
   if(linked.length)turn._travelNames=linked
  }
  decision.reviewNarrative=signal.departure&&!signal.ongoing
  if(target){
   decision.movement=signal.ongoing?'travelling':'intended'
  }
  else{
   const discussion=' '+key([action,...turn.lines.map(l=>l.text)].join(' '))+' '
   if(places.some(p=>p.entityId!==originId&&names(p).some(n=>discussion.includes(' '+key(n)+' '))))decision.movement='mention'
  }
 }
 if(proposed.scene&&!same(proposed.scene,decision.destination)&&!proposed.scene.split(/\s+[—–-]\s+/).some(n=>same(n,decision.destination)))discarded.push('scene-label')
 if(proposed.sheet.length)discarded.push('sheet-write')
 turn.world=kept
 turn.scene=decision.destination
 return decision
}
module.exports={decide,continueTravel,key,withoutArticle,travel,references,evidence,conflict,names,starts}
