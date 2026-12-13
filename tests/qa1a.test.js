const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {randomUUID}=require('node:crypto')
const {startMesa,client,until}=require('./support/mesa')
const {campaign}=require('./fixtures/p01')
const world=require('../mundo')

const origin='Portão Norte',destination='Torre da Vigia'
function place(name,extra={}){
 return {kind:'Lugar',name,status:'Visitado',note:'O caminho está livre e a caminhada terminou.',place:'',map:'',giver:'',reward:'',monster:'',...extra}
}
function setup(system){
 const db=campaign(system)
 db.people[0].scene='Vila Alta — '+origin
 db.log=[{i:0,turn:{id:'inicial',actor:0,scene:db.people[0].scene,action:'Espero',lines:[],memory:'MEMORIA_INTERNA',
  world:[place(destination,{status:'Conhecido',entityId:'torre-1',aliases:['Mirante']}),place(origin,{entityId:'portao-1'})]}}]
 return db
}
async function mesa(t,db){
 let next,calls=0
 const {fetch}=await startMesa(t,req=>{
  calls++
  assert.ok(!Object.hasOwn(req.schema.properties,'scene'))
  assert.ok(!req.schema.required.includes('scene'))
  return {output:{...req.fixture,...structuredClone(next)}}
 })
 fs.writeFileSync('campanha.json',JSON.stringify(db))
 const read=()=>JSON.parse(fs.readFileSync('campanha.json','utf8'))
 const answer=(text,fields={})=>{next={lines:[{speaker:'Narrador',text}],...fields}}
 const post=(url,body,version)=>fetch(url,{method:'POST',headers:{'X-Version':version},body:JSON.stringify(body)})
 async function play(ui,action){
  ui.run('actionText.value='+JSON.stringify(action))
  await ui.run('sendTurn()')
  assert.deepEqual(ui.alerts,[])
  return ui.db().log[0].turn
 }
 return {fetch,post,read,answer,play,calls:()=>calls}
}

for(const system of ['limiar','dnd'])test('QA.1a · permanência, viagem, reabertura e Desfazer · '+system,async t=>{
 const {fetch,read,answer,play}=await mesa(t,setup(system))
 const approvals=[]
 let ui=await client(fetch,message=>{approvals.push(message);return true})
 answer('O guarda aponta a estrada.',{scene:'Vila Alta — PORTAO NORTE',world:[place('Vila Alta — PORTAO NORTE')]})
 let turn=await play(ui,'Pergunto ao guarda sobre a Torre da Vigia.')
 assert.equal(turn.authority.movement,'mention')
 assert.equal(turn.scene,origin)
 assert.equal(turn.world[0].entityId,'portao-1')
 assert.equal(world(read()).records.filter(r=>r.kind==='Lugar').length,2)
 answer('As dobradiças estão gastas.')
 turn=await play(ui,'Observo o portão.')
 assert.equal(turn.scene,origin)
 assert.equal(turn.authority.movement,'stay')
 assert.equal(turn.authority.locationId,'portao-1')
 assert.equal(Object.hasOwn(turn.authority.proposed,'scene'),false)
 assert.equal(read().people[0].scene,'Vila Alta — '+origin)
 answer('O guarda comenta que a torre fica longe.',{scene:'Uma conversa tranquila',world:[place(destination)],
  changes:[{field:'scene',value:destination,region:'',grade:0}]})
 turn=await play(ui,'Agradeço ao guarda.')
 assert.equal(turn.world.length,0)
 assert.deepEqual(turn.changes,[])
 assert.ok(turn.authority.discarded.includes('unconfirmed-visit'))
 assert.equal(world(read()).hereId,'portao-1')
 assert.equal(world(read()).records.find(r=>r.entityId==='torre-1').status,'Conhecido')
 answer('Você ainda está no portão. A carroça bloqueia a saída.',{world:[place(destination)]})
 turn=await play(ui,'Quero ir até a Torre da Vigia.')
 assert.equal(turn.authority.movement,'intended')
 answer('Você segue pela estrada. Ainda faltam duas léguas.',{world:[place(destination)]})
 turn=await play(ui,'Sigo para a Torre da Vigia.')
 assert.equal(turn.authority.movement,'travelling')
 assert.equal(world(read()).hereId,'portao-1')
 assert.equal(approvals.length,0)
 const before=read()
 answer('Depois da subida, você finalmente chega ao destino.',{world:[place('Mirante',{entityId:'torre-1'})]})
 turn=await play(ui,'Continuo.')
 assert.equal(approvals.length,1)
 assert.ok(approvals[0].includes(destination))
 assert.equal(turn.authority.movement,'arrived')
 assert.equal(turn.scene,destination)
 assert.equal(turn.authority.locationId,'torre-1')
 ui=await client(fetch)
 assert.equal(ui.db().people[0].scene,destination)
 assert.equal(world(ui.db()).hereId,'torre-1')
 assert.deepEqual(world(ui.db()).route,[origin,destination])
 assert.ok(!JSON.stringify(ui.db()).includes('MEMORIA_INTERNA'))
 ui.run('undo()')
 await until(()=>ui.db().log.length===before.log.length)
 assert.deepEqual(read(),before)
 assert.equal(world((await client(fetch)).db()).hereId,'portao-1')
})

test('QA.1a · contradições materiais, diagnóstico privado e reenvio',async t=>{
 const initial=setup('dnd')
 const {fetch,post,answer,read,calls}=await mesa(t,initial)
 const version=(await fetch('/dados')).headers.get('X-Version')
 for(const [action,text,world,expected] of [
  ['Observo.','Você agora está no Salão de Mármore.',[],/chegada/],
  ['Observo.','Você chega à Torre da Vigia.',[place(destination)],/jogador/],
  ['Pergunto como ir à Torre da Vigia.','Você chega ao destino.',[place(destination)],/jogador/],
  ['Vou à Torre da Vigia.','Você chega ao Mercado.',[place(destination)],/diferente/],
  ['Vou à Torre da Vigia.','Você chega à Torre da Vigia.',[],/chegada/],
  ['Vou à Torre da Vigia.','Você chega lá.',[place(destination,{note:''})],/justificativa/],
  ['Vou à Torre da Vigia.','Você chega lá.',[place(destination,{entityId:'forjado'})],/identificador/],
  ['Vou à Torre da Vigia.','Você chega lá.',[place(destination),place('Mercado')],/única/]
 ]){
  answer(text,{world})
  const payload={index:0,action,intentId:randomUUID()},before=calls()
  for(let i=0;i<2;i++){
   const r=await post('/jogar',payload,version)
   assert.equal(r.status,422)
   assert.match(await r.text(),expected)
  }
  assert.equal(calls(),before+1)
  assert.deepEqual(read(),initial)
  assert.equal((await fetch('/dados')).headers.get('X-Version'),version)
 }
 const log=fs.readFileSync('data/gameplay/locations.jsonl','utf8')
 assert.doesNotMatch(log,/MEMORIA_INTERNA|Torre|Mercado|forjado/)
 assert.equal(log.trim().split('\n').length,8)
 assert.ok(log.trim().split('\n').map(JSON.parse).every(r=>r.intentId&&r.code&&r.promptVersion))
})

test('QA.1a · homônimos exigem referência inequívoca e decisão assinada',async t=>{
 const initial=setup('limiar')
 initial.log[0].turn.world.unshift(place(destination,{entityId:'torre-2',aliases:['Farol'],status:'Conhecido'}))
 const {fetch,answer,post,read}=await mesa(t,initial)
 const response=await fetch('/dados'),base=response.headers.get('X-Version'),db=await response.json()
 const payload={index:0,action:'Vou ao Farol.',intentId:randomUUID()}
 answer('Você chega ao destino.',{world:[place(destination)]})
 assert.equal((await post('/jogar',payload,base)).status,422)
 answer('Você chega ao destino.',{world:[place(destination,{entityId:'torre-2'})]})
 payload.intentId=randomUUID()
 const result=await post('/jogar',payload,base)
 assert.equal(result.status,200)
 const turn=await result.json()
 assert.equal(turn.authority.locationId,'torre-2')
 assert.deepEqual(await (await post('/jogar',payload,base)).json(),turn)
 db.log.unshift({i:0,previous:structuredClone(db.people[0]),turn})
 db.people[0].scene=destination
 assert.equal((await post('/dados',db,base)).status,422)
 turn.authority.approved=true
 turn.world[0].entityId='torre-1'
 assert.equal((await post('/dados',db,base)).status,422)
 turn.world[0].entityId='torre-2'
 assert.equal((await post('/dados',db,base)).status,200)
 assert.equal((await post('/dados',db,base)).status,409)
 const atlas=world(read())
 assert.equal(atlas.hereId,'torre-2')
 assert.equal(atlas.records.filter(r=>r.name===destination).length,2)
 assert.equal(atlas.records.find(r=>r.entityId==='torre-1').status,'Conhecido')
})
test('QA.1a · diálogo, hipótese, privacidade e integridade do histórico',async t=>{
 const initial=setup('limiar')
 initial.log[0].turn.world.push(place('LUGAR_OCULTO',{hidden:true,entityId:'segredo'}))
 const {fetch,answer,play,read,post}=await mesa(t,initial)
 const ui=await client(fetch)
 answer('',{lines:[{speaker:'Nina',text:'Você chega à Torre da Vigia antes da noite se pegar o atalho.'},
  {speaker:'Narrador',text:'Se você chega lá depois do sino, a entrada pode estar fechada.'}]})
 const turn=await play(ui,'Pergunto a Nina sobre o caminho.')
 assert.equal(turn.authority.movement,'mention')
 assert.equal(turn.authority.locationId,'portao-1')
 assert.ok(!JSON.stringify(ui.db()).includes('LUGAR_OCULTO'))
 assert.equal(read().log[1].turn.world.at(-1).name,'LUGAR_OCULTO')
 const view=await fetch('/dados'),changed=await view.json()
 changed.log[0].turn.world.push(place('Pátio'))
 delete changed.log[0].turn.world.at(-1).monster
 assert.equal((await post('/dados',changed,view.headers.get('X-Version'))).status,422)
 assert.deepEqual(read().log[0].turn.world,[])
})

test('QA.1a · saída abreviada exige destino inequívoco, confirmação e versão atual',async t=>{
 const initial=setup('dnd')
 const {answer,fetch,read,play}=await mesa(t,initial)
 const ui=await client(fetch,()=>false)
 answer('Você chega à torre.',{world:[place(destination)]})
 await play(ui,'Vou até a Torre da Vigia.')
 assert.deepEqual(read(),initial)
 const confirmed=await client(fetch)
 const turn=await play(confirmed,'Vou até a Torre da Vigia.')
 assert.equal(turn.authority.locationId,'torre-1')
 assert.equal(world(read()).here,destination)
})

test('QA.1a · conversa durante trajeto não autoriza chegada e teleporte é rejeitado',async t=>{
 const {fetch,answer,play,read}=await mesa(t,setup('limiar'))
 const ui=await client(fetch)
 answer('Você caminha pelo bosque.')
 await play(ui,'Vou ao Mirante.')
 const before=read()
 answer('Você chega ao destino.',{world:[place(destination)]})
 await ui.run("actionText.value='Continuo conversando com a guia.';sendTurn()")
 assert.match(ui.alerts[0],/jogador/)
 answer('Você foi teleportado para o Mirante.',{world:[place(destination)]})
 await ui.run("actionText.value='Vou ao Mirante.';sendTurn()")
 assert.match(ui.alerts[1],/teleporte/)
 assert.deepEqual(read(),before)
})
for(const system of ['limiar','dnd'])test('QA.1a.1 · indicação pública, caminho e chegada sem scene · '+system,async t=>{
 const {fetch,answer,play,read,calls}=await mesa(t,setup(system))
 const reopen=()=>client(fetch,()=>assert.fail('Chegada ordinária pediu confirmação'))
 let ui=await reopen()
 answer('A guia indica a estrada. Procure o Corvo Azul, a taverna.')
 await play(ui,'Como faço pra chegar a uma taverna por aqui?')
 answer('Você aguarda junto ao portão.')
 await play(ui,'Pretendo visitar a taverna mais tarde, por enquanto fico aqui.')
 answer('Você parte pela passagem indicada. Ainda não chegou à taverna.')
 await play(ui,'Sigo em direção à taverna')
 assert.equal(read().log[0].turn._travelTarget,'taverna')
 answer('A guia comenta que o mercado está fechado.')
 await play(ui,'Pergunto pelo mercado.')
 assert.equal(read().log[0].turn._travelTarget,'taverna')
 const before=read()
 ui=await reopen()
 const visit=place('Corvo Azul',{place:'Vila Alta',note:'Lia chegou à taverna pelo caminho indicado.'})
 answer('Você segue o caminho indicado e finalmente chega ao Corvo Azul. O aroma de pão escapa pelas portas.',{world:[visit]})
 const arrival=await play(ui,'Eu continuo pelo caminho indicado até a taverna.')
 assert.equal(arrival.authority.movement,'arrived')
 assert.equal(arrival.authority.requiresApproval,false)
 assert.equal(arrival.scene,'Corvo Azul')
 assert.equal(arrival.authority.proposed.scene,undefined)
 assert.equal(read().people[0].scene,'Corvo Azul')
 assert.equal(world(read()).here,'Corvo Azul')
 assert.equal(read().log[0].turn._travelTarget,undefined)
 answer('Você observa o salão movimentado.',{world:[visit]})
 await play(ui,'Observo o interior do estabelecimento')
 ui=await reopen()
 assert.equal(world(ui.db()).here,'Corvo Azul')
 assert.equal(ui.db().people[0].scene,'Corvo Azul')
 assert.equal(calls(),6)
 for(const length of [before.log.length+1,before.log.length]){
  ui.run('undo()')
  await until(()=>ui.db().log.length===length)
  ui=await reopen()
 }
 assert.deepEqual(read(),before)
})

test('QA.1a.1 · ambiguidade, impedimento, descarte registrado, cancelamento e troca',async t=>{
 const {fetch,answer,play,read}=await mesa(t,setup('limiar'))
 const ui=await client(fetch)
 answer('Procure o Corvo Azul, a taverna. Outra opção é o Gato Preto, uma taverna.')
 await play(ui,'Onde há uma taverna?')
 answer('Você parte. Ainda não chegou à taverna.')
 await play(ui,'Sigo em direção à taverna')
 const visit=place('Corvo Azul')
 answer('Você segue a estrada e finalmente chega ao Corvo Azul.',{world:[visit]})
 await ui.run("actionText.value='Eu continuo pelo caminho indicado até a taverna.';sendTurn()")
 assert.match(ui.alerts.pop(),/Mais de um destino/)
 answer('Você não chegou. A estrada está bloqueada.',{world:[visit]})
 await play(ui,'Continuo.')
 assert.equal(world(read()).here,origin)
 assert.equal(read().log[0].turn._travelTarget,'taverna')
 const events=fs.readFileSync('data/gameplay/locations.jsonl','utf8').trim().split('\n').map(JSON.parse)
 assert.deepEqual(events.map(e=>e.outcome),['rejected','discarded'])
 assert.equal(events[1].code,'unconfirmed-visit')
 answer('A estrada continua vazia.')
 await play(ui,'Sigo para a Torre da Vigia.')
 assert.equal(read().log[0].turn._travelTarget,'torre da vigia')
 await play(ui,'Desisto da viagem.')
 assert.equal(read().log[0].turn._travelTarget,undefined)
 answer('Você chega à Torre da Vigia.',{world:[place(destination)]})
 await ui.run("actionText.value='Continuo.';sendTurn()")
 assert.match(ui.alerts.pop(),/jogador/)
 assert.equal(world(read()).here,origin)
})
