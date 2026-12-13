const {randomUUID}=require('node:crypto')
const world=require('./mundo')
const {key}=require('./localizacao')
const privacy=require('./publico')
const lower=s=>String(s||'').trim().toLowerCase()
const names=p=>[p.name,...(p.aliases||[])]
const matches=(p,name)=>names(p).some(n=>key(n)===key(name))
const here=status=>['presente','acompanha'].includes(key(status))
const away=status=>['ausente','mencionado','mencionada','conhecido','conhecida','descoberto','descoberta'].includes(key(status))
function reject(code,message){throw Object.assign(Error(message),{code:'NPC',npcCode:code,status:422})}

// Use the public journal for identity, joining private mechanics only by the same ID.
function roster(db,publicAtlas=world(privacy.publicValue(db,'campaign')),internal=world(db)){
 const visible=publicAtlas.records.filter(p=>p.kind==='Pessoa')
 const stored=new Map(internal.records.filter(p=>p.kind==='Pessoa').map(p=>[p.entityId,p]))
 return visible.map(p=>({...p,monster:stored.get(p.entityId)?.monster}))
}
function find(people,ref){
 const hits=people.filter(p=>ref.entityId?p.entityId===ref.entityId:matches(p,ref.name))
 if(hits.length>1)reject('ambiguous-npc','Há personagens homônimos. Especifique qual deles participa.')
 const p=hits[0]
 if(p&&ref.name&&!matches(p,ref.name))reject('npc-mismatch','O nome e a identidade do personagem divergem.')
 return p
}
function present(p,location){
 if(key(p.status)==='acompanha')return true
 if(away(p.status))return false
 if(p.placeId&&location.locationId)return p.placeId===location.locationId
 return p.place?key(p.place)===key(location.destination):here(p.status)
}
function sheetFor(db,unit,people=roster(db)){
 const sheet=require('./combate').participantSheet(db.people,unit)
 if(sheet&&unit.entityId&&!matches(sheet,unit.name))reject('npc-mismatch','A peça não corresponde à ficha.')
 if(sheet){
  if(!unit.entityId&&people.some(p=>p.entityId!==sheet.entityId&&matches(p,unit.name)))reject('ambiguous-npc','Há uma ficha e um personagem com esse nome. Identifique o participante.')
  return {sheet}
 }
 const p=find(people,unit)
 if(unit.entityId&&!p)reject('unknown-npc','Participante sem identidade válida.')
 return {p,ref:p?.monster||(!p?unit.name:null)}
}
function ready(monster){
 const ac=monster?.ac?.[0]
 return monster?.ac?.length===1&&Number.isInteger(ac?.ac??ac)&&!ac?.condition&&Number.isInteger(monster.hp?.average)&&monster.hp.average>0
}
function validateBoard(db,board){
 const visible=privacy.publicValue(db,'campaign'),atlas=world(visible)
 const hero=board.tokens.find(t=>t.hero)
 if(!hero||require('./combate').participantSheet(db.people,hero)!==db.people[board.player])
  reject('npc-mismatch','A peça do jogador não corresponde à ficha ativa.')
 checkRoster(db,board.tokens,roster(db,atlas),{destination:require('./autoridade').current(visible,board.player,atlas),locationId:atlas.hereId})
}
function checkRoster(db,tokens,people=roster(db),location){
 const dnd=db.system==='dnd'
 const seen=new Set()
 for(const unit of tokens){
  const {sheet,p,ref}=sheetFor(db,unit,people)
  if(sheet){
   if(sheet.entityId)unit.entityId=sheet.entityId
   if(dnd&&(!sheet.dnd||sheet.hp==null||sheet.hp===''||!Number.isFinite(Number(sheet.hp))))reject('missing-sheet','Revise a ficha D&D do participante.')
  }else{
   if(p&&location&&!present(p,location))reject('absent-npc','O participante não está nesta cena.')
   if(dnd&&(!ref||!ready(require('./livros').combatBooks.monsters.get(lower(ref)))))
    reject('missing-sheet','Falta uma ficha de combate válida. Peça ao narrador que prepare o participante com uma ficha compatível do bestiário.')
   if(p)unit.entityId=p.entityId
  }
  const id=unit.entityId||lower(unit.name)
  if(seen.has(id))reject('duplicate-participant','Participante duplicado no encontro.')
  seen.add(id)
 }
}

// Existing structured outputs remain valid. An ID is required only in the second variant.
function extend(schema,customPlaces){
 const props=schema.properties
 for(const field of [props.lines,props.rapport,props.combat.anyOf.find(v=>v.properties?.participants).properties.participants,props.world]){
  const base=field.items
  const properties={...base.properties,entityId:{type:'string',maxLength:180}}
  if(field===props.world)properties.kind={type:'string',enum:customPlaces?['Pessoa','Lugar']:['Pessoa']}
  field.items={anyOf:[base,{...base,properties,required:[...base.required,'entityId']}]}
 }
}

function sheets(db,records,action,recent,publicAtlas,internal=world(db)){
 const dnd=db.system==='dnd'
 const catalog=new Map(records.filter(r=>r.kind==='monster').map(r=>[lower(r.name),r]))
 const people=roster(db,publicAtlas,internal)
 const hidden=internal.records.filter(p=>p.kind==='Pessoa'&&!people.some(v=>v.entityId===p.entityId))
 const excluded=new Set(['narrador','sistema','mesa'])
 const context=key(action+' '+JSON.stringify(recent.slice(-2)))
 const relevant=people.filter(p=>p.monster&&(context.includes(key(p.name))||db.board?.mode&&db.board.tokens.some(t=>t.entityId?t.entityId===p.entityId:t.name===p.name)))
 const stats=[...new Set(relevant.map(p=>catalog.get(lower(p.monster))?.text))].filter(Boolean)
 const prompt='NPCs públicos [id,nome,aliases,estado,local]: '+JSON.stringify(people.map(p=>[p.entityId,p.name,p.aliases,p.status,p.place]))+
 '. Introduza em world Pessoa com nome público e estado Presente, Acompanha, Mencionado ou Ausente. Só atribua local conhecido. Falas, rapport e participantes usam o mesmo nome e entityId se disponível. Para novo homônimo use new:1 etc. em todas as referências. Nunca revele identidades ocultas. Menção não implica presença. Acompanha exige adesão em cena e motivo em note. Quem fica usa Separado. '+
 (dnd?'Diálogo dispensa ficha. monster vazio salvo preparo explícito (nome inglês exato XMM/HotB antes do combate). Preparar não inicia combate. '+stats.join('\n'):'Use monster vazio.')
 function prepare(turn,location,audit,arrivalLine){
  // Antes da chegada, confira quem estava na origem sem deslocar o NPC com o jogador.
  const crossing=location.movement==='arrived'&&Number.isInteger(arrivalLine)
  const origin={destination:location.origin,locationId:publicAtlas?.hereId}
  const mentions=(l,p)=>key(l.speaker)==='narrador'&&names(p).some(n=>(' '+key(l.text)+' ').includes(' '+key(n)+' '))
  const events=audit.npcs=[],refs=new Map(),facts=new Set()
  function lookup(obj,role,name=obj.name){
   const raw=obj.entityId
   const entry={role,method:raw?'id':'name'}
   events.push(entry)
   const tmp=raw?.startsWith('new:')
   const id=tmp?refs.get(raw):raw
   if(tmp)entry.method='temporary'
   if(hidden.some(p=>id===p.entityId||matches(p,name)&&!people.some(v=>matches(v,name))))
    reject('unknown-npc','Referência de personagem inválida. Use uma identidade pública.')
   entry.reference=String(name||'').slice(0,80)
   const existing=tmp&&!id?null:find(people,{name,entityId:id})
   if(!existing&&raw&&(!tmp||role!=='fact'||!/^new:[1-9]\d{0,3}$/.test(raw)))
    reject('unknown-npc','Referência de personagem inválida. Apresente o personagem antes de usá-lo.')
   if(existing&&!raw&&key(name)!==key(existing.name))entry.method='alias'
   entry.exists=!!existing
   return {existing,entry}
  }
  for(const f of turn.world){
   if(f.kind!=='Pessoa')continue
   if(excluded.has(lower(f.name))||!f.entityId&&db.people.some(p=>matches(p,f.name)))reject('invalid-npc','Nome reservado ou ficha existente. Identifique o NPC distintamente.')
   if(!key(f.name))reject('invalid-npc','Informe um nome público para o personagem.')
   const {existing,entry}=lookup(f,'fact')
   if(!existing&&!here(f.status)&&!away(f.status)&&key(f.status)!=='separado'&&!f.note?.trim()&&!catalog.has(lower(f.monster)))
    reject('invalid-introduction','A introdução precisa de uma descrição ou estado público.')
   const p=existing||{name:f.name.trim(),entityId:randomUUID()}
   if(facts.has(p.entityId))reject('duplicate-npc','Duas propostas para o mesmo personagem. Consolide a apresentação.')
   if(!existing){
    if(f.entityId)refs.set(f.entityId,p.entityId)
    people.push(p)
   }
   f.name=p.name;f.entityId=p.entityId
   facts.add(p.entityId)
   const sheet=dnd&&(catalog.get(lower(p.monster))||catalog.get(lower(f.monster)))
   if(sheet)f.monster=sheet.name
   else{
    if(f.monster)entry.discarded=dnd?'invalid-sheet':'foreign-sheet'
    delete f.monster
   }
   const joins=key(f.status)==='acompanha'&&key(p.status)!=='acompanha'
   if(joins){
    const linked=turn.lines.some(l=>matches(p,l.speaker)||mentions(l,p))||
     recent.at(-1)?.lines.some(l=>matches(p,l.speaker))
    if(!linked||!f.note?.trim()||existing&&!present(p,origin))
     reject('npc-follow','Acompanhamento sem presença ou interação na origem.')
   }
   if(crossing&&existing&&present(p,origin)&&key(p.status)!=='acompanha'&&!joins&&
      (key(f.status)==='presente'||key(f.place)===key(location.destination)))
    reject('npc-transport','A presença na origem não autoriza transportar o personagem.')
   if(existing&&key(f.status)==='presente'&&!present(p,location)&&
     (!f.note?.trim()||!turn.lines.some(l=>mentions(l,p))))
    reject('npc-place','A chegada do personagem precisa estar estabelecida na cena.')
   if(here(f.status)){
    if(existing&&!joins&&p.place&&!present(p,location)&&key(p.place)!==key(location.destination)&&!f.place)
     reject('npc-place','O personagem estava em outro local. Indique explicitamente a nova posição.')
    if(f.place&&key(f.place)!==key(location.destination))reject('npc-place','Presença declarada em outro local.')
    f.place=location.destination;f.placeId=location.locationId
   }else if(key(f.status)==='separado'&&key(p.status)==='acompanha'&&!f.place){
    f.place=origin.destination;f.placeId=origin.locationId
   }else if(f.place)f.placeId=null
   Object.assign(p,f,{status:f.status||p.status,place:f.place||p.place})
   Object.assign(entry,{id:p.entityId,created:!existing,present:present(p,location),mechanical:!!sheet})
  }
  function link(obj,role,lineIndex){
   const name=role==='line'?obj.speaker:obj.name
   if(excluded.has(lower(name))){
    if(role==='participant'||obj.entityId)reject('invalid-npc','Use uma identidade de personagem, não um papel de narração.')
    return role==='line'
   }
   const actors=db.people.filter(p=>obj.entityId?p.entityId===obj.entityId:matches(p,name))
   if(actors.length){
    const actor=actors[0]
    if(actors.length>1||!obj.entityId&&people.some(p=>p.entityId!==actor.entityId&&matches(p,name)))
     reject('ambiguous-npc','Identifique a ficha ou o personagem pelo ID.')
    if(!matches(actor,name))reject('npc-mismatch','A referência não corresponde à ficha.')
    if(actor.entityId)obj.entityId=actor.entityId
    return true
   }
   const {existing:p,entry}=lookup(obj,role,name)
   if(!p){
    if(role==='rapport'){entry.discarded='unknown-rapport';return false}
    // Legacy dialogue without a world fact stays unlinked. Never infer an atlas entry.
    if(role==='line'&&location.contract!=='spatial-1'&&!dnd&&key(name)&&(' '+key(action)+' ').includes(' '+key(name)+' ')){entry.discarded='legacy-unlinked';return true}
    reject('unknown-npc','Personagem não identificado. O narrador precisa apresentá-lo em Pessoa ou usar uma referência conhecida.')
   }
   const farewell=!crossing&&facts.has(p.entityId)&&key(p.status)==='ausente'&&role==='line'&&
    turn.lines.slice(lineIndex+1).some(l=>mentions(l,p))
   const before=farewell||crossing&&role==='line'&&lineIndex<arrivalLine
   const prior=before&&publicAtlas?.records.find(r=>r.kind==='Pessoa'&&r.entityId===p.entityId)
   const available=prior?present(prior,origin):present(p,location)
   Object.assign(entry,{id:p.entityId,present:available,mechanical:dnd&&catalog.has(lower(p.monster))})
   if(role!=='rapport'&&!entry.present)reject('absent-npc','O personagem não está presente nesta cena. Esclareça o encontro ou a localização.')
   obj.entityId=p.entityId
   if(role==='line')obj.speaker=p.name
   else obj.name=p.name
   return true
  }
  turn.lines.forEach((l,i)=>link(l,'line',i))
  if(turn.rapport)turn.rapport=turn.rapport.filter(r=>link(r,'rapport'))
  const participants=turn.combat?.participants||[]
  for(const unit of participants)link(unit,'participant')
  if(participants.length)checkRoster(db,participants,people,location)
  if(!events.length)delete audit.npcs
 }
 return {prompt,prepare,respond(res,t,validate){
  for(const f of t.world)if(f.kind!=='Pessoa')delete f.monster
  const original=t.lines
  t.lines=original.filter(l=>lower(l.speaker)!=='sistema')
  const move=t.movement
  if(move&&['arrive','local','approach'].includes(move.type)){
   const ref=original[move.arrivalLine]
   const narrators=t.lines.filter(l=>lower(l.speaker)==='narrador'&&l.text.trim())
   const target=narrators.includes(ref)?ref:narrators.length===1?narrators[0]:null
   move.arrivalLine=target?t.lines.indexOf(target):null
  }
  if(!t.lines.length)return res.writeHead(502).end('O narrador não retornou cena ou diálogo. Tente novamente.')
  if(validate)validate(t)
  else try{
   const audit={}
   prepare(t,{destination:world(db).here},audit)
   if(audit.npcs?.some(e=>e.discarded==='invalid-sheet'))reject('missing-sheet','Ficha de bestiário inválida.')
  }catch(e){
   if(e.code!=='NPC')throw e
   return res.writeHead(502).end(e.message)
  }
  res.end(JSON.stringify(privacy.publicValue(t,'turn')))
 }}
}
module.exports=Object.assign(sheets,{present,validateBoard,extend,checkRoster,sheetFor,roster})
