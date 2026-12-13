const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {randomUUID}=require('node:crypto')
const {startMesa,client,until}=require('./support/mesa')
const {campaign}=require('./fixtures/p01')
const routeFixture=require('./fixtures/p13a2')
const world=require('../mundo')
const {valid}=require('../ai/gateway')

const known=(name,entityId,status='Conhecido')=>({kind:'Lugar',name,entityId,status,note:'',map:'',place:'',giver:'',reward:'',monster:''})
const move=(type,destinationId='',extra={})=>({type,destinationId,name:'',discover:false,blocked:false,reason:'O caminho foi percorrido.',arrivalLine:type==='arrive'?0:null,...extra})
const logs=kind=>fs.readFileSync('data/gameplay/'+kind+'.jsonl','utf8').trim().split('\n').map(JSON.parse)
async function setup(t,system='limiar'){
 const initial=campaign(system)
 initial.log=[{i:0,turn:{id:'base',actor:0,scene:'Ponte Cinza',lines:[],world:[
  known('Ponte Cinza','bridge','Visitado'),known('Mercado','market'),known('Galeria','north'),known('Galeria','south'),known('Muralha','wall','Interditada')]}}]
 let response,calls=0
 const {fetch}=await startMesa(t,req=>{
  calls++
  const output={...req.fixture,memory:'SEGREDO-DO-NARRADOR',...response}
  assert.ok(req.schema.properties.movement)
  assert.ok(!req.schema.properties.scene)
  assert.ok(valid(output,req.schema))
  return {output}
 })
 fs.writeFileSync('campanha.json',JSON.stringify(initial))
 const read=()=>JSON.parse(fs.readFileSync('campanha.json','utf8'))
 const answer=(text,movement=null,world=[],suggestions=[])=>{response={suggestions,lines:[{speaker:'Narrador',text}],movement,world}}
 const open=()=>client(fetch,()=>assert.fail('Confirmação inesperada'))
 const play=async(ui,action)=>{
  ui.run('actionText.value='+JSON.stringify(action))
  await ui.run('sendTurn()')
  assert.deepEqual(ui.alerts,[])
  return ui.db().log[0].turn
 }
 const post=(url,body,version)=>fetch(url,{method:'POST',headers:{'X-Version':version},body:JSON.stringify(body)})
 return {fetch,open,play,read,answer,post,calls:()=>calls}
}

for(const back of [false,true])test('P1.3a.2 '+(back?'retorno livre pelo caminho anterior':'sugestão composta com destino genérico'),async t=>{
 const {db,action,lines,movement}=routeFixture(back)
 const {fetch,read,answer,calls,open}=await setup(t,'dnd')
 fs.writeFileSync('campanha.json',JSON.stringify(db))
 const dialogs=[],requests=[]
 const ui=await client((url,opts)=>{
  if(url==='/jogar')requests.push(JSON.parse(opts.body))
  return fetch(url,opts)
 },message=>{dialogs.push(message);return true})
 answer(lines[0].text,movement)
 if(back)await ui.run('actionText.value='+JSON.stringify(action)+';sendTurn()')
 else await ui.run('chooseReply(latest().suggestions[0])')
 assert.deepEqual(ui.alerts,[])
 assert.equal(requests.length,1)
 assert.equal(requests[0].action,action)
 assert.deepEqual(requests[0].suggestionRef,back?undefined:{source:db.log[0].turn.authority.intentId,position:0})
 const audit=logs('locations')[0]
 assert.equal(audit.suggestion,back?undefined:'current')
 assert.equal(audit.identity,'id')
 assert.equal(world(read()).hereId,movement.destinationId)
 assert.equal(calls(),1)
 assert.equal(dialogs.length,0,[audit.code,audit.confirmationReason,...dialogs].join(' / '))
 assert.equal(audit.authorization,back?'previous-visit':'selected-destination')
 assert.equal(read().log[0].turn.authority.requiresApproval,false)
 assert.equal((await open()).db().people[0].scene,movement.name)
})

test('P1.3a.2 escolha vinculada à oficina, reenvio e Desfazer',async t=>{
 const {db,lines,movement}=routeFixture(false,'limiar','Oficina das Marés','oficina')
 const {open,read,answer,post,calls}=await setup(t)
 fs.writeFileSync('campanha.json',JSON.stringify(db))
 const ui=await open(),offer=db.log[0].turn
 answer(lines[0].text,movement)
 await ui.run('chooseReply(latest().suggestions[0])')
 assert.deepEqual(ui.alerts,[])
 const after=read(),choice=offer.suggestions[0]
 assert.equal(world(after).hereId,movement.destinationId)
 const stale={action:choice.text,index:0,choice,suggestionRef:{source:offer.authority.intentId,position:0},intentId:randomUUID()}
 assert.equal((await post('/jogar',stale,ui.run('version'))).status,409)
 assert.equal(calls(),1)
 assert.deepEqual(read(),after)
 ui.run('undo()')
 await until(()=>ui.db().log.length===db.log.length)
 assert.deepEqual(read(),db)
})

for(const [scenario,code] of [
 ['substituição','different-target'],['retorno divergente','different-target'],
 ['pergunta','unauthorized'],['ambiguidade','ambiguous'],['impedimento','blocked']
])test('P1.3a.2 proteção contra '+scenario,async t=>{
 const back=scenario==='retorno divergente'
 const {db,lines,movement,action}=routeFixture(back,'limiar','Oficina das Marés','oficina')
 const {open,read,answer,post}=await setup(t)
 const offer=db.log[0].turn
 const position=scenario==='pergunta'?1:0
 if(code==='different-target'){
  movement.name='Salão do Conselho'
  movement.destinationId=world.entityId('Lugar',movement.name)
  lines[0].text='Você chega ao Salão do Conselho.'
 }
 if(code==='ambiguous')offer.world.push(known('Oficina do Vale',world.entityId('Lugar','Oficina do Vale')))
 if(code==='blocked')movement.blocked=true
 fs.writeFileSync('campanha.json',JSON.stringify(db))
 const ui=await open(),payload={action,index:0,intentId:randomUUID()}
 if(!back){
  payload.choice=offer.suggestions[position]
  payload.action=payload.choice.text
  payload.suggestionRef={source:offer.authority.intentId,position}
 }
 answer(lines[0].text,movement)
 assert.equal((await post('/jogar',payload,ui.run('version'))).status,422)
 assert.equal(logs('locations').at(-1).code,code)
 assert.deepEqual(read(),db)
})

for(const system of ['dnd','limiar'])test('P1.3a · trajeto semântico, gravação, reabertura e reversão · '+system,async t=>{
 const {open,play,answer,read,calls}=await setup(t,system)
 let ui=await open()
 answer('As folhas se acumulam entre as pedras.')
 await play(ui,'Observo os arredores.')
 const inn=known('Lua Alta',undefined)
 delete inn.entityId
 inn.note='Taverna indicada pela sentinela.'
 answer('A sentinela recomenda Lua Alta para passar a noite.',null,[inn])
 await play(ui,'Qual é a taverna mais próxima?')
 assert.equal(world(read()).hereId,'bridge')
 const id=world(read()).records.find(r=>r.name==='Lua Alta').entityId
 answer('Uma subida longa separa as duas margens.',move('intend',id))
 await play(ui,'Vou ao lugar indicado pelo guarda.')
 answer('A cada curva, o rumor das vozes fica mais nítido.',move('travel',id))
 await play(ui,'Sigo até a taverna.')
 answer('Um viajante explica os preços do mercado.')
 await play(ui,'Pergunto pelo mercado.')
 answer('O vento está frio.',move('stay'))
 await play(ui,'Observo as nuvens.')
 assert.equal(read().log[0].turn._travel.id,id)
 assert.equal(world(read()).hereId,'bridge')
 assert.equal(ui.db().log[0].turn._travel,undefined)
 const before=read()
 ui=await open()
 answer(system==='dnd'?'Sob o letreiro de Lua Alta, o anfitrião abre espaço para você junto à lareira.':'Do outro lado da soleira, o calor do salão envolve seu rosto.',move('arrive'))
 const arrival=await play(ui,system==='dnd'?'Continuo.':'Eu continuo pelo caminho indicado até a taverna.')
 assert.equal(arrival.authority.locationId,id)
 assert.equal(arrival.scene,'Lua Alta')
 assert.equal(read().people[0].scene,'Lua Alta')
 assert.equal(world(read()).hereId,id)
 assert.equal(read().log[0].turn._travel,undefined)
 ui=await open()
 assert.equal(ui.db().people[0].scene,'Lua Alta')
 assert.equal(calls(),7)
 ui.run('undo()')
 await until(()=>ui.db().log.length===before.log.length)
 assert.deepEqual(read(),before)
})

test('P1.3a · cancelamento, redirecionamento e descoberta com ID atribuído pela mesa',async t=>{
 const {open,play,answer,read}=await setup(t)
 const ui=await open()
 answer('Uma trilha se insinua entre as árvores.',move('travel','',{discover:true,name:'Pedra Fria'}))
 await play(ui,'Caminho até Pedra Fria.')
 const found=world(read()).records.find(r=>r.name==='Pedra Fria')
 assert.equal(found.status,'Conhecido')
 assert.equal(found.entityId,read().log[0].turn._travel.id)
 answer('A rota muda para o sul.',move('redirect','market'))
 await play(ui,'Vou ao mercado.')
 assert.equal(read().log[0].turn._travel.id,'market')
 answer('A marcha cessa.',move('cancel'))
 await play(ui,'Desisto da viagem.')
 assert.equal(read().log[0].turn._travel,undefined)
 assert.equal(world(read()).hereId,'bridge')
 answer('Sob seus pés, a pedra negra do mirante.',move('arrive',found.entityId))
 await play(ui,'Retorno a Pedra Fria.')
 assert.equal(world(read()).hereId,found.entityId)
})

test('P1.3a · recusas preservam rascunho, arquivo e versão sem repetir geração',async t=>{
 const {fetch,post,answer,read,calls,open}=await setup(t)
 const before=read(),base=(await fetch('/dados')).headers.get('X-Version')
 for(const [action,proposal,line,reason] of [
  ['Pergunto sobre o mercado?',move('arrive','market'),'O mercado está cheio.','unauthorized'],
  ['Observo o rio.',move('travel','market'),'O rio corre.','unauthorized'],
  ['Vou à Galeria.',move('arrive','',{name:'Galeria'}),'O teto se abre.','ambiguous'],
  ['Vou à Galeria.',move('arrive','north'),'O teto se abre.','ambiguous'],
  ['Vou ao Mercado.',move('arrive','ghost'),'O teto se abre.','unknown'],
  ['Vou ao Mercado.',move('arrive','wall'),'Você passa pela porta.','different-target'],
  ['Vou à Muralha.',move('arrive','wall'),'A muralha se ergue sobre você.','blocked'],
  ['Vou ao Mercado.',move('arrive','market',{blocked:true}),'A grade permanece fechada.','blocked'],
  ['Vou ao Mercado.',move('arrive','market'),'Você permanece na ponte.','blocked'],
  ['Vou ao Mercado.',move('arrive','market'),'Você chega à Muralha.','different-destination'],
  ['Vou ao Mercado.',move('travel','market'),'Você chega ao Mercado.','unresolved-arrival'],
  ['Observo.',null,'Você é teleportado ao Mercado.','teleport']
 ]){
  answer(line,proposal)
  const payload={action,index:0,intentId:randomUUID()},count=calls()
  for(let i=0;i<2;i++)assert.equal((await post('/jogar',payload,base)).status,422,reason)
  assert.equal(calls(),count+1)
  assert.equal(logs('locations').at(-1).code,reason)
  assert.deepEqual(read(),before)
  assert.equal((await fetch('/dados')).headers.get('X-Version'),base)
 }
 const ui=await open()
 answer('Você chega ao Mercado.',move('stay'))
 await ui.run("actionText.value='Observo o rio.';sendTurn()")
 assert.match(ui.alerts[0],/rascunho/)
 assert.equal(ui.run('actionText.value'),'Observo o rio.')
})

test('P1.3a · auditoria distingue gateway, proposta e commit e protege informação privada',async t=>{
 const {fetch,post,answer,read,calls}=await setup(t)
 const old=process.env.LIMIAR_LOCATION_DEBUG
 t.after(()=>{if(old===undefined)delete process.env.LIMIAR_LOCATION_DEBUG;else process.env.LIMIAR_LOCATION_DEBUG=old})
 process.env.LIMIAR_LOCATION_DEBUG='1'
 const state=await fetch('/dados'),base=state.headers.get('X-Version'),db=await state.json()
 const payload={action:'Vou ao Mercado. Bearer abcdefghijklmnop',intentId:randomUUID(),index:0}
 answer('A feira toma toda a praça.',move('arrive','market'))
 const turn=await (await post('/jogar',payload,base)).json()
 assert.deepEqual(await (await post('/jogar',payload,base)).json(),turn)
 assert.equal(calls(),1)
 const attempt=logs('attempts')[0],proposal=logs('locations')[0]
 assert.equal(attempt.status,'OK')
 assert.equal(proposal.requestId,attempt.requestId)
 assert.equal(proposal.intentId,payload.intentId)
 assert.equal(proposal.contract,'spatial-1')
 assert.equal(proposal.identity,'id')
 assert.equal(proposal.outcome,'proposed')
 assert.ok(proposal.debug.action.includes('Mercado'))
 assert.doesNotMatch(JSON.stringify(proposal),/abcdefghijklmnop|SEGREDO-DO-NARRADOR/)
 assert.equal(world(read()).hereId,'bridge')
 turn.authority.approved=true
 turn.actor=0
 db.log.unshift({turn,i:0,previous:structuredClone(db.people[0])})
 assert.equal((await post('/dados',db,base)).status,422)
 assert.equal(logs('locations').length,1)
 db.people[0].scene='Mercado'
 assert.equal((await post('/dados',db,base)).status,200)
 assert.equal((await post('/dados',db,base)).status,409)
 assert.deepEqual(logs('locations').map(r=>r.outcome),['proposed','applied'])
 assert.equal(world(read()).hereId,'market')
})
test('P1.3a · mencionar uma visita antiga não reproduz a chegada no atlas',async t=>{
 const {open,answer,play,read}=await setup(t)
 const ui=await open()
 answer('A multidão abre espaço para você.',move('arrive','market'))
 await play(ui,'Vou ao Mercado.')
 const route=world(read()).route
 answer('A ponte tem uma história curiosa.',null,[known('Ponte Cinza','bridge')])
 await play(ui,'Pergunto pela ponte.')
 assert.deepEqual(world(read()).route,route)
 assert.equal(world(read()).hereId,'market')
 assert.equal(read().people[0].scene,'Mercado')
})

test('P1.3a · proposta sem autorização independente exige revisão e rejeitar não grava',async t=>{
 const {fetch,answer,read}=await setup(t)
 const before=read()
 let confirmations=0
 const ui=await client(fetch,message=>{assert.match(message,/Mercado/);confirmations++;return false})
 answer('Os toldos coloridos abrigam você da chuva.',move('arrive','market'))
 await ui.run("actionText.value='Pego a viela ladeada de bancas.';sendTurn()")
 assert.equal(confirmations,1)
 assert.deepEqual(read(),before)
 assert.equal(logs('locations').at(-1).code,'confirmation-required')
 assert.equal(logs('locations').at(-1).confirmationReason,'unclear-action')
})

test('P1.3a · indicação pelo estabelecimento, descarte sem prosa no log padrão',async t=>{
 const {open,play,answer,read}=await setup(t)
 const ui=await open()
 answer('O guia indica a rua das barracas.',null,[known('Mercado','market')])
 await play(ui,'Qual é o melhor lugar para comprar pão?')
 answer('O piso começa a subir.',move('travel','market'))
 await play(ui,'Vou até o estabelecimento.')
 answer('A placa fica para trás.',move('stay','market'))
 await play(ui,'Olho ao redor.')
 assert.equal(read().log[0].turn._travel.id,'market')
 const discarded=logs('locations').find(r=>r.outcome==='discarded')
 assert.equal(discarded.code,'stay-target')
 assert.equal(discarded.proposal.destinationId,'market')
 assert.equal(discarded.before.trip.id,'market')
 assert.equal(discarded.after.trip.id,'market')
 if(process.env.LIMIAR_LOCATION_DEBUG!=='1')assert.equal(discarded.debug,undefined)
})

for(const system of ['dnd','limiar'])test('P1.3a.1 · orientações, sugestão vinculada, chegada direta e Desfazer · '+system,async t=>{
 const {open,answer,play,read,calls,post}=await setup(t,system)
 let ui=await open()
 const ask={text:'Eu peço à guia que me indique o caminho até o Mercado.',check:null}
 const go={text:'Eu sigo pela rua principal até o Mercado.',check:null}
 answer('O Mercado fica ao norte.',move('intend','market'),[],[ask])
 await play(ui,'Onde fica o mercado?')
 assert.equal(read().log[0].turn._travel,undefined)
 answer('Você encontra a primeira banca no fim da rua.',move('intend','market'),[],[go])
 await ui.run('chooseReply(latest().suggestions[0])')
 assert.deepEqual(ui.alerts,[])
 const before=read()
 assert.equal(before.log[0].turn.authority.movement,'stay')
 assert.equal(before.log[0].turn._travelTarget,undefined)
 assert.equal(world(before).hereId,'bridge')
 const version=ui.run('version')
 const source=before.log[0].turn.authority.intentId
 const stale={action:go.text,index:0,choice:go,suggestionRef:{source,position:0},intentId:randomUUID()}
 answer('O burburinho das bancas envolve você.',move('arrive','market'))
 await ui.run('chooseReply(latest().suggestions[0])')
 assert.deepEqual(ui.alerts,[])
 assert.equal(world(read()).hereId,'market')
 assert.equal(read().people[0].scene,'Mercado')
 assert.equal(logs('locations').at(-1).suggestion,'current')
 ui=await open()
 assert.equal(ui.db().people[0].scene,'Mercado')
 assert.equal((await post('/jogar',stale,version)).status,409)
 assert.equal((await post('/jogar',stale,ui.run('version'))).status,409)
 assert.equal(calls(),3)
 ui.run('undo()')
 await until(()=>ui.db().log.length===before.log.length)
 assert.deepEqual(read(),before)
})

test('P1.3a.1 · ação livre, referência indireta, viagem preservada e bloqueio anterior',async t=>{
 const {open,answer,play,read,post}=await setup(t)
 const ui=await open()
 answer('A rua estará mais tranquila ao cair da tarde.',move('intend','market'))
 await play(ui,'Pretendo ir ao Mercado mais tarde.')
 assert.equal(read().log[0].turn._travel,undefined)
 answer('As primeiras bancas aparecem ao longe.',move('travel','market'))
 await play(ui,'Eu sigo pela rua principal até o Mercado.')
 answer('O guarda aponta para a galeria.',move('intend','north'))
 await play(ui,'Solicito orientações para a galeria.')
 assert.equal(read().log[0].turn._travel.id,'market')
 answer('Um portão interrompe a marcha.',move('travel','market',{blocked:true}))
 await play(ui,'Continuo.')
 const before=read()
 answer('O mercado está movimentado.',move('arrive','market'))
 const payload={action:'Continuo.',index:0,intentId:randomUUID()}
 for(let i=0;i<2;i++)assert.equal((await post('/jogar',payload,ui.run('version'))).status,422)
 assert.deepEqual(read(),before)
 assert.equal(logs('locations').at(-1).code,'blocked')
})

test('P1.3a.1 · sugestão válida não autoriza outro destino ou texto adulterado',async t=>{
 const {open,answer,play,read,post,calls}=await setup(t)
 const ui=await open()
 const choice={text:'Pego a rua principal até o Mercado.',check:null}
 answer('O guia indica a rua.',null,[],[choice])
 const offer=await play(ui,'Peço orientações.')
 const payload={action:choice.text,index:0,choice,suggestionRef:{source:offer.authority.intentId,position:0}}
 const version=ui.run('version')
 assert.equal((await post('/jogar',{...payload,action:'Vou à Galeria.'},version)).status,409)
 assert.equal(calls(),1)
 answer('O salão se abre.',move('arrive','north'))
 assert.equal((await post('/jogar',{...payload,intentId:randomUUID()},version)).status,422)
 assert.equal(world(read()).hereId,'bridge')
 answer('Você ouve as ofertas dos vendedores.',move('arrive','market'))
 await ui.run('chooseReply(latest().suggestions[0])')
 assert.deepEqual(ui.alerts,[])
 assert.equal(world(read()).hereId,'market')
})
