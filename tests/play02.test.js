const test=require('node:test')
const assert=require('node:assert/strict')
const journey=require('./support/journey')
const {until}=require('./support/mesa')
const world=require('../mundo')
const {keep,line,opening,permission,entry}=require('./fixtures/play01')
const {steps,inn,shop,npc,place,move,say,event,badExit,walk,redundant,shifted}=require('./fixtures/play02')
const at=(db,name)=>world(db).records.find(r=>r.name===name)

async function inside(t){
 const j=await journey(t),ui=await j.open()
 await j.play(ui,opening,'Avançar até a próxima decisão.')
 await j.play(ui,permission,'Posso entrar?')
 await j.play(ui,entry)
 return {...j,ui}
}

test('PLAY.02 saída material com stay não publica caminhada, evento ou memória',async t=>{
 const {read,ui,play,post,audit,prompts}=await inside(t)
 await play(ui,say('Você entra na Estalagem Azul. Ada se junta a você.',move('arrive',inn,{discover:true}),[npc('Ada','Acompanha','','Ada segue você.')]),'Entro na Estalagem Azul.')
 const before=read()
 const r=await post(badExit,{action:walk})
 assert.equal(r.status,422)
 assert.equal(audit().at(-1).code,'unresolved-departure')
 assert.deepEqual(read(),before)
 const count=prompts.length
 await play(ui,say('Você dá dois passos até o balcão.',move('stay')),'Caminho até o balcão.')
 assert.ok(!prompts[count].includes(badExit.memory))
 assert.equal(world(read()).here,inn)
})

test('PLAY.02 descoberta redundante compatível conserva metadados e uma única visita',async t=>{
 const {ui,play,read}=await inside(t)
 await play(ui,redundant,'Entro na Estalagem Azul.')
 const after=read(),p=at(after,inn)
 assert.equal(world(after).hereId,p.entityId)
 assert.equal(p.status,'Visitado')
 assert.equal(p.note,'Fachada de azulejos.')
 assert.equal(p.map,'azul')
 assert.equal(p.place,keep)
 assert.equal(p.history.length,1)
})

test('PLAY.02 linha de chegada preservada após remover Sistema e despedida na origem',async t=>{
 const {open,play,read}=await journey(t)
 const ui=await open()
 await play(ui,opening,'Avançar até a próxima decisão.')
 await play(ui,permission,'Peço licença.')
 const turn=await play(ui,shifted)
 assert.equal(turn.lines.length,2)
 assert.equal(turn.lines[0].speaker,'Ivo')
 assert.notEqual(at(read(),'Ivo').placeId,world(read()).hereId)
 assert.equal(world(read()).here,keep)
})

test('PLAY.02 NPC presente na origem não é transportado por mera declaração no destino',async t=>{
 const {ui,play,post,read}=await inside(t)
 await play(ui,say('Rui aponta o letreiro azul.',null,[npc('Rui','Presente'),place(inn)]),'Pergunto pelo caminho.')
 const before=read()
 const r=await post(say('Você entra na Estalagem Azul.',move('arrive',inn),[npc('Rui','Presente',inn)]),{action:'Entro na Estalagem Azul.'})
 assert.equal(r.status,422)
 assert.deepEqual(read(),before)
})

test('PLAY.02 jornada única desde o portal, dois estabelecimentos, companhia, retorno e Desfazer',async t=>{
 const {open,play,read,prompts,dialogs}=await journey(t)
 let ui=await open(),street,ada,threshold,beforeReturn
 for(const [i,[action,reply]] of steps.entries()){
  const before=read(),origin=world(before).here
  const turn=await play(ui,reply,action)
  const db=read(),atlas=world(db)
  assert.ok(prompts[i].includes('"origin":"'+origin+'"'),String(i))
  assert.equal(turn.authority.requiresApproval,false)
  assert.equal(turn.authority.locationId,atlas.hereId)
  assert.equal(turn.scene,atlas.here)
  assert.equal(db.people[0].scene,atlas.here)
  if(i===3)assert.equal(atlas.here,keep)
  if(i===4){street=atlas.hereId;assert.notEqual(atlas.here,keep)}
  if([5,6].includes(i)){
   assert.equal(atlas.hereId,street)
   assert.equal(at(db,inn).status,'Conhecido')
  }
  if(i===7){assert.equal(atlas.here,inn);ada=at(db,'Ada').entityId}
  if(i>=7)assert.equal(at(db,'Rui').placeId,at(db,inn).entityId)
  if(i===9){
   assert.equal(db.people[0].event,badExit.changes[0].value)
   assert.equal(turn.memory.includes(badExit.memory),true)
  }
  if(i>=9&&i<=11)assert.equal(atlas.hereId,street)
  if(i>=10&&i<=11){
   assert.deepEqual(atlas.routeIds,world(before).routeIds)
   assert.ok(prompts[i].includes(badExit.memory))
  }
  if(i>=9&&i<=12){
   assert.equal(at(db,'Ada').entityId,ada)
   assert.equal(at(db,'Ada').placeId,atlas.hereId)
  }
  if(i>=11)assert.equal(at(db,shop).status,'Conhecido')
  if(i===12){
   threshold=atlas.hereId
   assert.notEqual(threshold,street)
   assert.notEqual(threshold,at(db,shop).entityId)
   assert.ok(!db.people[0].event?.includes('ruas'))
  }
  if(i===13)beforeReturn=db
  if(i>=14){
   assert.equal(atlas.here,inn)
   assert.equal(at(db,'Ada').placeId,threshold)
   assert.equal(at(db,'Ada').status,'Separado')
  }
 }
 assert.deepEqual(dialogs,[])
 assert.equal(prompts.length,steps.length)
 ui=await open()
 assert.equal(world(ui.db()).here,inn)
 for(let i=0;i<2;i++){
  const n=ui.db().log.length
  ui.run('undo()')
  await until(()=>ui.db().log.length===n-1)
 }
 assert.deepEqual(read(),beforeReturn)
 assert.equal(world((await open()).db()).hereId,threshold)
})

test('PLAY.02 referências ambíguas, impedimentos e contradições preservam o estado',async t=>{
 const {ui,play,post,read,audit}=await inside(t)
 await play(ui,say('Há uma estalagem junto à oficina.',null,[place(inn),place(shop),npc('Nilo','Ausente',shop)]),'Olho em volta.')
 const before=read()
 for(const [action,response,code] of [
  ['Vou ao Keep.',entry,'same-origin'],
  ['Entro na Estalagem Azul.',say('A fechadura não cede.',move('arrive',inn,{blocked:true})),'blocked'],
  ['Observo a porta.',say('O vento sopra.',move('local')),'unauthorized'],
  ['Aproximo-me da Estalagem Azul.',say('Você entra na Estalagem Azul.',move('arrive',inn)),'unauthorized'],
  ['Aproximo-me da Estalagem Azul.',say('Você entra na Estalagem Azul.',move('approach',inn)),'visit-conflict'],
  ['Aproximo-me da Oficina do Sol.',say('A porta range.',move('approach',inn)),'different-target'],
  ['Procuro um comerciante.',say('A placa azul aparece.',move('local'),[place(inn,'Visitado')]),'visit-conflict'],
  ['Onde fica a estalagem?',say('A placa azul aparece.',null,[place(inn,'Visitado')]),'unresolved-arrival'],
  ['Grito por Nilo.',{lines:[line('Nilo','Oi!')]},'absent-npc'],
  ['Caminho pelas ruas.',say('Você está na Casa Amarela.',move('local'),[place('Casa Amarela')]),'visit-conflict'],
  ['Observo.',say('Você está na Casa Amarela.',null,[place('Casa Amarela')]),'unresolved-arrival'],
  ['Caminho pelas ruas.',say('Nilo segue você.',move('local'),[npc('Nilo','Acompanha')]),'npc-follow'],
  ['Entro na Estalagem Azul.',say('O salão é escuro.',move('arrive',inn),[place(inn,'Interditado')]),'duplicate-place'],
  ['Entro na Estalagem Azul.',say('O salão é escuro.',move('arrive',inn),[place(inn,'Conhecido','Outro reino')]),'duplicate-place'],
  ['Entro na Estalagem Azul.',{lines:[line('Narrador','Primeiro arco.'),line('Narrador','Segundo arco.')],movement:move('arrive',inn,{arrivalLine:8})},'arrival-line'],
  ['Converso.',{...say('O dia esfria.'),changes:[event('Você está na Oficina do Sol.')]},'spatial-summary'],
  ['Converso.',{...say('O dia esfria.'),memory:'Lia está na Oficina do Sol.'},'spatial-summary'],
  ['Saio.',{lines:[line('Narrador','Você sai da fortaleza.')]},'unresolved-departure']
 ]){
  const r=await post(response,{action})
  assert.equal(r.status,422,action+' '+code)
  assert.equal(audit().at(-1).code,code)
  assert.deepEqual(read(),before)
 }
})

test('PLAY.02 caminhada por uma via até destino explícito preserva autorização e evento independente',async t=>{
 const {ui,play,read,dialogs}=await inside(t)
 const alert='O festival termina ao anoitecer.'
 await play(ui,{...say('Uma bandeira indica o salão.',move('local'),[place(inn)]),changes:[event(alert)]},'Dou uma volta.')
 await play(ui,say('Você entra na Estalagem Azul.',move('arrive',inn)),'Caminho pelas ruas até a Estalagem Azul.')
 assert.equal(world(read()).here,inn)
 assert.equal(read().people[0].event,alert)
 assert.deepEqual(dialogs,[])
})

test('PLAY.02 deslocamentos internos e entrega de objeto não são saídas',async t=>{
 const {ui,play,read}=await inside(t)
 const before=world(read()).routeIds
 for(const text of ['Você deixa a caneca sobre a mesa.','Você dá um passo na direção da porta.','Se vocês deixam a fortaleza, a escolta fica.']){
  const turn=await play(ui,say(text,move('stay')),'Fico aqui.')
  assert.equal(turn.authority.movement,'stay')
 }
 assert.deepEqual(world(read()).routeIds,before)
})

test('PLAY.02 trânsito não concede a chegada, mantém a viagem e permite desistência',async t=>{
 const {ui,play,read}=await inside(t)
 await play(ui,say('A placa indica o caminho.',null,[place(shop),place(inn)]),'Olho em volta.')
 await play(ui,say('Você toma a estrada.',move('travel',shop)),'Vou à Oficina do Sol.')
 const target=at(read(),shop).entityId
 await play(ui,say('O caminho desvia para uma rua lateral.',move('local')),'Exploro os arredores.')
 const position=world(read()).hereId
 assert.notEqual(position,target)
 assert.equal(read().log[0].turn._travel.id,target)
 assert.equal(at(read(),shop).status,'Conhecido')
 await play(ui,say('Um viajante aponta o caminho.',move('redirect',inn)),'Vou à Estalagem Azul.')
 assert.equal(read().log[0].turn._travel.id,at(read(),inn).entityId)
 await play(ui,say('Você faz uma pausa.',move('cancel')),'Desisto da viagem.')
 assert.equal(read().log[0].turn._travel,undefined)
 assert.equal(world(read()).hereId,position)
})

test('PLAY.02 entrada com índice perdido e uma só linha narrativa, saída livre e despedida',async t=>{
 const {ui,play,read,dialogs}=await inside(t)
 await play(ui,say('Uma porta azul.',null,[place(inn)]),'Observo.')
 await play(ui,say('Você entra na Estalagem Azul.',move('arrive',inn,{arrivalLine:null}),[npc('Ada','Presente')]),'Entro na Estalagem Azul.')
 await play(ui,{lines:[line('Ada','Até amanhã.'),line('Narrador','Ada parte sozinha.')],world:[npc('Ada','Ausente','','Deixou o salão.')]},'Despeço-me.')
 assert.equal(at(read(),'Ada').status,'Ausente')
 await play(ui,say('Você sai da estalagem.',move('local')),'Saio da estalagem.')
 assert.equal(at(read(),world(read()).here).zone,'local')
 assert.notEqual(at(read(),'Ada').placeId,world(read()).hereId)
 assert.deepEqual(dialogs,[])
})

test('PLAY.02 presença temporária exige uma chegada na cena e respeita a partida',async t=>{
 const {ui,play,post,read}=await inside(t)
 await play(ui,say('A banca de Nilo está vazia.',null,[npc('Nilo','Ausente',keep)]),'Observo a banca.')
 const appearance=npc('Nilo','Presente',keep,'Chegou à banca.')
 assert.equal((await post({world:[appearance],lines:[line('Nilo','Olá.')]},{action:'Observo.'})).status,422)
 await play(ui,{world:[appearance],lines:[line('Narrador','Nilo se aproxima da banca.'),line('Nilo','Olá.')]},'Espero o vendedor.')
 assert.equal(at(read(),'Nilo').placeId,world(read()).hereId)
 await play(ui,say('Nilo volta ao trabalho.',move('local')),'Saio.')
 assert.equal(at(read(),'Nilo').status,'Em outro local')
 assert.equal((await post({lines:[line('Nilo','Aqui estou.')]},{action:'Olho para trás.'})).status,422)
})

test('PLAY.02 Limiar legado, homônimos e saída sem criar outra viagem',async t=>{
 const {startMesa,client}=require('./support/mesa')
 const fs=require('node:fs'),{randomUUID}=require('node:crypto')
 const db=require('./fixtures/p01').campaign('limiar')
 db.log=[{i:0,turn:{actor:0,id:'base',scene:'Ponte Cinza',lines:[],world:[
  {...place('Ponte Cinza','Visitado',''),entityId:'ponte'},
  ...['norte','sul'].map(entityId=>({...place('Galeria','Conhecido','Ponte Cinza'),entityId}))
 ]}}]
 let answer=say('Você chega à entrada da galeria.',move('approach','Galeria'))
 const {fetch}=await startMesa(t,req=>({output:{...req.fixture,...answer}}))
 fs.writeFileSync('campanha.json',JSON.stringify(db))
 const ui=await client(fetch,()=>assert.fail('confirmação indevida'))
 const r=await fetch('/jogar',{method:'POST',headers:{'X-Version':ui.run('version')},
  body:JSON.stringify({intentId:randomUUID(),action:'Aproximo-me da Galeria.',index:0})})
 assert.equal(r.status,422)
 assert.match(await r.text(),/ambíguo/)
 answer=say('A trilha contorna a margem.',move('local'))
 await ui.run("actionText.value='Exploro os arredores.';sendTurn()")
 assert.deepEqual(ui.alerts,[])
 assert.equal(ui.db().people[0].reserve,db.people[0].reserve)
 assert.notEqual(world(ui.db()).hereId,'ponte')
 assert.equal(ui.db().people[0].scene,world(ui.db()).here)
})
