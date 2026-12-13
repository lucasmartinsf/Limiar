const test=require('node:test')
const assert=require('node:assert/strict')
const journey=require('./support/journey')
const {randomUUID}=require('node:crypto')
const {until}=require('./support/mesa')
const world=require('../mundo')
const {keep,gate,line,guard,opening,permission,entry}=require('./fixtures/play01')

test('PLAY.01 criação pelo portal → passagem livre sem same-origin',async t=>{
 const {open,play,post,read,audit}=await journey(t)
 const ui=await open()
 await play(ui,opening,'Avançar até a próxima decisão.')
 await play(ui,permission,'Peço licença para entrar.')
 const r=await post(entry,{action:'Vou até o Keep on the Borderlands.'})
 assert.equal(r.status,200,audit().at(-1).code)
 assert.equal((await r.json()).authority.requiresApproval,false)
 assert.equal(world(read()).here,gate)
})

test('PLAY.01 marco inicial não invalida a sugestão do turno de origem',async t=>{
 const {open,play,audit,read}=await journey(t)
 const ui=await open()
 await play(ui,opening,'Avançar até a próxima decisão.')
 await ui.run("deliverReward('turn',latest().authority.privateRef,0)")
 assert.equal(read().log[0].reward.kind,'turn')
 await play(ui,{lines:[line('Nara','Basta dizer o que o traz aqui.')]})
 assert.equal(audit().findLast(e=>e.suggestion)?.suggestion,'current')
})


test('PLAY.01 jornada contínua, diálogo, marco, entrada, contexto, reabertura e Desfazer',async t=>{
 const {open,play,read,post,dialogs,prompts,requests,audit}=await journey(t)
 let ui=await open()
 const position=(db,name)=>{
  const atlas=world(db)
  assert.equal(db.people[0].scene,name)
  assert.equal(atlas.here,name)
  assert.equal(atlas.hereId,world.entityId('Lugar',name))
  assert.equal(atlas.records.find(r=>r.name===keep).status,name===keep?'Visitado':'Conhecido')
  return atlas
 }
 assert.deepEqual(position(ui.db(),gate).route,[gate])
 assert.equal(read().log.length,0)
 const first=await play(ui,opening,'Avançar até a próxima decisão.')
 assert.ok(prompts[0].includes('"origin":"'+gate+'"'))
 assert.ok(prompts[0].includes(entry.movement.destinationId))
 const guards=db=>world(db).records.filter(r=>r.kind==='Pessoa')
 assert.equal(guards(read()).length,2)
 for(const p of guards(read())){
  assert.equal(p.status,'Presente')
  assert.equal(p.place,gate)
  assert.equal(p.placeId,world.entityId('Lugar',gate))
 }
 await ui.run("deliverReward('turn',latest().authority.privateRef,0)")
 assert.equal(dialogs.length,1)
 const chat=await play(ui,{lines:[line('Nara','Declare o motivo da visita.')]})
 assert.equal(requests[1].suggestionRef.source,first.authority.intentId)
 assert.equal(chat.lines[0].entityId,guards(read()).find(p=>p.name==='Nara').entityId)
 assert.equal(chat.authority.movement,'stay')
 const pass=await play(ui,permission,'Venho negociar. Posso entrar?')
 assert.equal(pass.authority.movement,'stay')
 const before=read()
 position(before,gate)
 const arrived=await play(ui,entry)
 assert.equal(arrived.authority.movement,'arrived')
 assert.equal(arrived.authority.requiresApproval,false)
 assert.equal(arrived.scene,keep)
 assert.match(arrived.lines[2].text,/entra na fortaleza/)
 assert.equal(audit().findLast(e=>e.suggestion).authorization,'selected-destination')
 assert.equal(dialogs.length,1)
 assert.deepEqual(position(read(),keep).route,[gate,keep])
 assert.deepEqual(guards(read()).map(p=>p.place),[gate,gate])
 ui=await open()
 position(ui.db(),keep)
 await play(ui,{lines:[line('Narrador','No pátio, o mercado fervilha.')]},'Observo o pátio.')
 assert.ok(prompts.at(-1).includes('"origin":"'+keep+'"'))
 assert.ok(prompts.at(-1).includes('"scene":"'+keep+'"'))
 assert.equal(prompts.length,5)
 assert.equal((await post(entry,requests[3])).status,409)
 assert.equal(prompts.length,5)
 for(const count of [before.log.length+1,before.log.length]){
  ui.run('undo()')
  await until(()=>ui.db().log.length===count)
 }
 assert.deepEqual(ui.alerts,[])
 assert.deepEqual(read(),before)
 position((await open()).db(),gate)
})

test('PLAY.01 impedimento, posição redundante, presença incompatível e deslocamento imposto preservam o exterior',async t=>{
 const {open,play,read,post,audit,dialogs}=await journey(t)
 const ui=await open()
 await play(ui,opening,'Avançar até a próxima decisão.')
 const initial=read()
 for(const [code,answer,action] of [
  ['blocked',{...entry,movement:{...entry.movement,blocked:true}},'Entro na fortaleza.'],
  ['same-origin',{...entry,lines:[line('Narrador','Você chega ao portão exterior.')],movement:{...entry.movement,destinationId:world.entityId('Lugar',gate),name:gate,arrivalLine:0}},'Vou ao portão exterior.'],
  ['npc-place',{lines:[line('Nara','Ainda não.')],world:[guard('Nara',keep)]},'Posso passar?'],
  ['unauthorized',entry,'Pergunto o nome do guarda.']
 ]){
  const response=await post(answer,{action})
  assert.equal(response.status,422,code)
  assert.equal(audit().at(-1).code,code)
  assert.deepEqual(read(),initial)
 }
 await play(ui,permission,'Solicito entrada.')
 const passed=await play(ui,entry,'Entro no Keep.')
 assert.equal(passed.authority.requiresApproval,false)
 assert.equal(world(read()).here,keep)
 const inside=read()
 assert.equal((await post(entry,{action:'Entro na fortaleza.'})).status,422)
 assert.equal(audit().at(-1).code,'same-origin')
 assert.deepEqual(read(),inside)
 assert.deepEqual(dialogs,[])
})

test('PLAY.01 o recibo de exploração não é um marco puramente administrativo',async t=>{
 const {open,play,audit,read}=await journey(t)
 const ui=await open()
 await play(ui,{...opening,explored:['region1']},'Examino a fronteira.')
 await ui.run("deliverReward('turn',latest().authority.privateRef,0)")
 assert.deepEqual(read().log[0].explored,['region1'])
 await play(ui,{lines:[line('Nara','Diga seu nome.')]})
 assert.equal(audit().findLast(e=>e.suggestion)?.suggestion,'revalidated')
})

test('PLAY.01 abertura protegida contra edição e sem migração implícita',async t=>{
 const {fetch,query,read}=await journey(t)
 const original=read()
 const save=async(q,data)=>fetch('/dados'+q,{method:'POST',headers:{'X-Version':(await fetch('/dados'+q)).headers.get('X-Version')},body:JSON.stringify(data)})
 const legacy=structuredClone(original)
 delete legacy.opening
 assert.equal((await save(query,legacy)).status,422)
 assert.deepEqual(read(),original)
 legacy.people[0].scene=keep
 const other='?c='+randomUUID()
 assert.equal((await save(other,legacy)).status,200)
 assert.equal((await save(other,original)).status,422)
 const old=await (await fetch('/dados'+other)).json()
 assert.equal(old.people[0].scene,keep)
 assert.equal(old.opening,undefined)
 assert.equal(world(old).records.some(p=>p.name===gate),false)
})

test('PLAY.01 guarda pode falar antes da travessia sem aparecer no interior',async t=>{
 const {open,play,read,post,audit,dialogs}=await journey(t)
 const ui=await open()
 await play(ui,opening,'Avançar até a próxima decisão.')
 await play(ui,permission,'Solicito entrada.')
 const call=line('Ivo','Boa viagem!')
 const late={...entry,lines:[...entry.lines,call]}
 assert.equal((await post(late,{action:'Entro na fortaleza.'})).status,422)
 assert.equal(audit().at(-1).code,'absent-npc')
 const early={...entry,lines:[call,...entry.lines.slice(1)]}
 await play(ui,early)
 assert.deepEqual(dialogs,[])
 const atlas=world(read())
 assert.equal(atlas.here,keep)
 assert.equal(atlas.records.find(r=>r.name==='Ivo').place,gate)
})
