const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),{randomUUID}=require('node:crypto')
const {startMesa,client,until}=require('./support/mesa')
const {campaign}=require('./fixtures/p01')
const legacy='23 GP; recebidos 5 GP pelo relatório.'
const change=(field,value)=>({field,value,region:'',grade:0})
const pay='Pago 1 GP a Rui pela cerveja.'
const narrator=text=>[{speaker:'Narrador',text}]
async function setup(t,system='dnd',adjust=()=>{}){
 let output,requests=[]
 const {fetch}=await startMesa(t,req=>{
  requests.push(req)
  return {output:{...req.fixture,lines:narrator('A conversa continua.'),movement:null,...structuredClone(output)}}
 })
 const db=campaign(system),p=db.people[0]
 if(system==='dnd'){
  Object.assign(p.dnd,{money:'18 GP',resources:'2/2',slots:'1/2',hitDice:'1/1'})
  p.reserve=legacy
 }
 db.log=[{i:0,turn:{id:'base',actor:0,scene:p.scene,lines:narrator('O balcão está livre.'),world:[
  {kind:'Lugar',name:p.scene,status:'Visitado'},
  {kind:'Pessoa',entityId:'seller',name:'Rui',place:p.scene,status:'Presente'}]}}]
 adjust(db)
 fs.writeFileSync('campanha.json',JSON.stringify(db))
 const read=()=>JSON.parse(fs.readFileSync('campanha.json'))
 const open=()=>client(fetch,()=>assert.fail('Confirmação inesperada'))
 const post=async(path,body,version)=>(fetch(path,{method:'POST',headers:{'X-Version':version??(await fetch('/dados')).headers.get('X-Version')},body:JSON.stringify(body)}))
 const send=async(ui,action,result)=>{output=result;return ui.run('actionText.value='+JSON.stringify(action)+';sendTurn()')}
 const propose=(action,result,intentId=randomUUID(),extra={})=>{output=result;return post('/jogar',{index:0,action,intentId,...extra})}
 const pick=async(ui,result,i=0)=>{output=result;return ui.run('chooseReply(latest().suggestions['+i+'])')}
 return {fetch,read,open,post,send,propose,requests,pick}
}
for(const [title,action,value,text] of [
 ['cerveja',pay,'22 GP','Você paga 1 GP e recebe a cerveja.'],
 ['relatório','Entrego o relatório.','23 GP; recebidos 5 GP pelo relatório.','Você recebe 5 GP pelo trabalho.']
])test('QA.1c rejeita saldo monetário em reserve D&D — '+title,async t=>{
 const {read,open,send}=await setup(t,'dnd',db=>{if(title==='relatório')delete db.people[0].reserve})
 const before=read(),ui=await open()
 await send(ui,action,{lines:narrator(text),changes:[change('reserve',value)],dndUpdates:[{key:'money',value:value.slice(0,5)}]})
 const after=read()
 assert.equal(after.people[0].reserve,before.people[0].reserve,JSON.stringify([after.people[0].dnd.money,after.log[0].turn.updates]))
 assert.deepEqual(after,before)
 assert.match(ui.alerts[0],/incompatível|reserva/i)
 assert.equal(ui.run('sessionStorage.getItem(draftKey())'),action)
})

const debit=(value='1 GP',item='')=>({key:'payment',value,recipientId:'seller',item})
const beer={lines:narrator('Rui serve a cerveja.'),dndUpdates:[debit()]}
const logs=()=>fs.readFileSync('data/gameplay/locations.jsonl','utf8').trim().split('\n').map(JSON.parse)
test('QA.1c cerveja sem confirmação, legado isolado, reabertura e Desfazer',async t=>{
 const {read,open,send,requests}=await setup(t,'dnd',db=>{
  db.log[0].turn.updates=['Aether · ? → '+legacy]
  db.log[0].turn.dndUpdates=[{key:'money',value:'23 GP'}]
  db.log[0].previous=structuredClone(db.people[0])
 })
 const before=read(),ui=await open()
 assert.doesNotMatch(JSON.stringify(ui.db()),/reserve|Aether|23 GP/)
 assert.ok(await send(ui,pay,beer),ui.alerts.join())
 const saved=read()
 assert.equal(saved.people[0].dnd.money,'17 GP')
 assert.equal(saved.people[0].reserve,legacy)
 assert.deepEqual(saved.log[1],before.log[0])
 assert.match(ui.run('chat()'),/Moedas · 18 GP → 17 GP/)
 const reopened=await open()
 assert.equal(reopened.db().people[0].dnd.money,'17 GP')
 assert.doesNotMatch(JSON.stringify(reopened.db()),/reserve|Aether|23 GP/)
 assert.equal(requests.length,1)
 assert.match(requests[0].prompt,/18 GP/)
 assert.doesNotMatch(requests[0].prompt,/23 GP|Aether|Strain|"reserve"/i)
 assert.ok(!requests[0].schema.properties.changes.items.properties.field.enum.includes('reserve'))
 assert.deepEqual(logs().map(l=>l.outcome),['proposed','applied'])
 assert.ok(logs().every(l=>l.intentId&&l.requestId&&l.system==='dnd'&&l.resources[0].after==='17 GP'))
 reopened.run('undo()')
 await until(()=>reopened.db().log.length===1)
 assert.deepEqual(read(),before)
})
test('QA.1c saldo, origem, destinatário e preço exigem autorização',async t=>{
 const {read,propose}=await setup(t)
 const before=read()
 for(const [action,u] of [
  ['Pago 30 GP a Rui.',debit('30 GP')],[pay,debit('2 GP')],[pay,{...debit(),recipientId:'unknown'}],
  ['Quanto custa uma cerveja?',debit()],['Eu pago 1 GP a Rui?',debit()],[pay,debit('-1 GP')],
  [pay,{key:'money',value:'100 GP'}],[pay,{key:'xp',value:'100'}],[pay,debit('1 GP','Elixir')],[pay,{key:'payment',value:'1 GP'}]
 ]){
  assert.equal((await propose(action,{dndUpdates:[u]})).status,422,action)
  assert.deepEqual(read(),before)
 }
 assert.equal((await propose(pay,{lines:narrator('Você paga 1 GP pela cerveja.')})).status,422)
 assert.equal((await propose(pay,{lines:narrator('Rui lhe entrega a cerveja e recolhe as moedas.')})).status,422)
 assert.equal((await propose('Compro 2 velas de Rui por 1 GP.',{dndUpdates:[debit('1 GP','velas')]})).status,422)
 assert.equal((await propose(pay,{...beer,lines:narrator('Você paga 3 GP pela bebida.')})).status,422)
 assert.ok(logs().some(l=>l.code==='insufficient-balance'&&l.outcome==='rejected'))
 assert.deepEqual(read(),before)
})
test('QA.1c compra em PO, assinatura, concorrência, falha de disco e reenvio',async t=>{
 const {read,open,send,fetch,post,requests,propose}=await setup(t,'dnd',db=>{db.people[0].dnd.money='18 PO'})
 const before=read(),ui=await open()
 const action='Compro vela de Rui por 0,25 PO.',result={dndUpdates:[debit('0.25 PO','vela')]}
 const v=ui.run('version'),intent=randomUUID()
 const responses=await Promise.all([propose(action,result,intent),propose(action,result,intent)])
 const [turn,replay]=await Promise.all(responses.map(r=>r.json()))
 assert.deepEqual(turn,replay)
 assert.equal(requests.length,1)
 assert.equal(turn.authority.resourcePlan.payment.after,'17.75 PO')
 const submit=ui.db(),previous=structuredClone(submit.people[0])
 Object.assign(turn,{id:randomUUID(),actor:0,action,name:'Lia',outside:false})
 submit.log.unshift({turn,i:0,previous,notes:submit.notes})
 submit.people[0].dnd.money='17.75 PO'
 assert.equal((await post('/dados',submit,v)).status,422)
 submit.people[0].items+='\n1 × vela'
 const forged=structuredClone(submit)
 forged.log[0].turn.authority.resourcePlan.payment.after='19 PO'
 forged.people[0].dnd.money='19 PO'
 assert.equal((await post('/dados',forged,v)).status,422)
 fs.mkdirSync('campanha.json.tmp')
 try{assert.equal((await post('/dados',submit,v)).status,500)}finally{fs.rmdirSync('campanha.json.tmp')}
 assert.deepEqual(read(),before)
 assert.equal((await post('/dados',submit,v)).status,200)
 assert.equal((await post('/dados',submit,v)).status,409)
 assert.equal((await propose(action,result,intent)).status,409)
 assert.equal(read().people[0].dnd.money,'17.75 PO')
 assert.equal(read().people[0].items,'Corda\n1 × vela')
 assert.equal(requests.length,1)
 assert.deepEqual(logs().map(e=>e.outcome),['proposed','applied'])
})
test('QA.1c D&D bloqueia recurso estrangeiro e mantém recursos de classe e descanso',async t=>{
 const {read,open,send,propose,post}=await setup(t)
 const ui=await open(),before=read()
 for(const result of [{changes:[change('reserve','7 pts')]},{changes:[change('conditions','Strain 2')]},{dndUpdates:[{key:'slots',value:'Aether'}]}])
  assert.equal((await propose('Observo.',result)).status,422)
 for(const mutate of [d=>d.system='limiar',d=>d.people[0].reserve='19 GP',d=>d.people[0].dnd.money='19 GP']){
  const next=ui.db();mutate(next)
  assert.equal((await post('/dados',next)).status,422)
 }
 assert.deepEqual(read(),before)
 assert.ok(await send(ui,'Descanso.',{dndUpdates:[{key:'slots',value:'2/2'},{key:'resources',value:'1/2'},{key:'temp',value:'5'}]}),ui.alerts.join())
 assert.deepEqual(read().people[0].dnd,{...before.people[0].dnd,slots:'2/2',resources:'1/2',temp:'5'})
 assert.equal(read().people[0].reserve,legacy)
})
test('QA.1c Limiar isola ficha D&D legada e conserva Aether e Strain',async t=>{
 const {read,open,send,propose,requests,post}=await setup(t,'limiar',db=>{
  db.board.tokens.push({name:'Lia',temp:6,ac:16})
  db.people[0].dnd={temp:9,money:'37 GP',slots:'3/3',xp:200}
 })
 const ui=await open(),before=read()
 assert.ok(!ui.db().people[0].dnd)
 assert.deepEqual(ui.db().board.tokens,[{name:'Lia'}])
 const wrong=ui.db();wrong.people[0].dnd={money:'100 GP'}
 assert.equal((await post('/dados',wrong)).status,422)
 const forged=ui.db();forged.people[0].reserve='90 GP'
 assert.equal((await post('/dados',forged)).status,422)
 for(const result of [{dndUpdates:[{key:'temp',value:'12'}]},{explored:['caveA']},{changes:[change('reserve','3 GP')]}])
  assert.equal((await propose('Observo.',result)).status,422)
 assert.deepEqual(read(),before)
 assert.ok(await send(ui,'Uso minha técnica.',{changes:[change('reserve','6 pts'),change('conditions','Strain 1')]}),ui.alerts.join())
 assert.equal(read().people[0].reserve,'6 pts')
 assert.equal(read().people[0].conditions,'Strain 1')
 assert.deepEqual(read().people[0].dnd,before.people[0].dnd)
 const req=requests.at(-1)
 assert.doesNotMatch(req.prompt,/37 GP|dndUpdates|xpAward|3 GP|D&D/)
 assert.match(req.prompt,/Aether/)
 assert.equal(req.schema.properties.dndUpdates,undefined)
 assert.equal(req.schema.properties.xpAward,undefined)
 assert.equal((await post('/dano',{command:{id:randomUUID(),source:'manual',amount:2,target:'actor:0'}})).status,200)
 assert.equal(read().people[0].hp,7)
 assert.equal(read().people[0].dnd.temp,9)
 assert.deepEqual(read().board,before.board)
})
test('QA.1c recompensa de missão entrega 5 GP, item e XP juntos sem tocar na reserva',async t=>{
 const {read,post,open}=await setup(t,'dnd',db=>{
  db.people[0].dnd.xp=0;db.people[0].progressMode='xp'
  db.log[0].turn.world.push({kind:'Missão',name:'Relatório',status:'Consequência pendente',reward:'5 GP; 1 × Selo; 10 XP',entityId:'report'})
 })
 const before=read(),op={id:randomUUID(),actor:0,kind:'quest',source:'report'}
 assert.equal((await post('/recompensa',op)).status,200)
 assert.equal((await post('/recompensa',op)).status,200)
 const ui=await open(),p=ui.db().people[0]
 assert.equal(p.dnd.money,'23 GP')
 assert.equal(p.dnd.xp,10)
 assert.deepEqual(logs().map(e=>[e.intentId,e.outcome,e.resources[0].after]),[[op.id,'proposed','23 GP'],[op.id,'applied','23 GP']])
 assert.equal(p.items,'Corda\n1 × Selo')
 assert.equal(p.reserve,undefined)
 assert.equal(read().people[0].reserve,legacy)
 ui.run('undo()');await until(()=>ui.db().log.length===1)
 assert.deepEqual(read().people,before.people)
})

test('QA.1c sistema da operação e saldo anterior não podem ser substituídos pelo cliente',async t=>{
 const {read,open,send,post,propose,requests}=await setup(t)
 const ui=await open()
 assert.equal((await propose(pay,beer,randomUUID(),{system:'limiar'})).status,422)
 assert.equal(requests.length,0)
 assert.ok(await send(ui,pay,beer))
 const paid=read()
 const forged=ui.db()
 forged.log[0].previous.dnd.money='350 GP'
 assert.equal((await post('/dados',forged)).status,422)
 const insert=ui.db()
 insert.log.unshift({i:0,previous:forged.log[0].previous,message:'nota'})
 assert.equal((await post('/dados',insert)).status,422)
 assert.deepEqual(read(),paid)
 ui.run('undo()')
 await until(()=>ui.db().log.length===1)
 assert.equal(read().people[0].dnd.money,'18 GP')
})

const {history,service,receive,paid,received,line}=require('./fixtures/qa1c1a')
const ledger=(t,kind,extra=()=>{})=>setup(t,'dnd',db=>{history(db,kind);extra(db)})
test('QA.1c.1a A · crédito disfarçado de recurso de classe não publica o turno',async t=>{
 const {open,send,read}=await ledger(t,'conflict')
 const before=read(),ui=await open(),action=receive.slice(0,-1)+' pelo trabalho'
 await send(ui,action,{...received,dndUpdates:[{key:'resources',value:'+6 GP'}]})
 const {money,resources}=read().people[0].dnd
 assert.equal(resources,'2/2',JSON.stringify([money,resources,read().log[0].turn.updates]))
 assert.deepEqual(read(),before)
 assert.equal(ui.run('sessionStorage.getItem(draftKey())'),action)
})
test('QA.1c.1a B · pedido de recebimento nunca autoriza débito e não decide entre 5 e 6',async t=>{
 const {open,pick,read,propose}=await ledger(t,'conflict')
 const ui=await open(),before=read()
 await pick(ui,{...received,dndUpdates:[debit('6 GP')]})
 assert.equal(logs().at(-1).code,'direction-conflict')
 assert.equal(logs().at(-1).suggestion,'current')
 assert.equal((await propose(receive,received)).status,422)
 assert.equal(logs().at(-1).code,'ambiguous-price')
 assert.deepEqual(read(),before)
})
for(const [i,action] of [service,service.slice(0,-1)+' como combinado','Claro, tome o pagamento adiantado','Claro, tome o pagamento adiantado Rui','Entrego a peça de ouro para Rui'].entries()){
 test('QA.1c.1a C · serviço '+i+' · '+action,async t=>{
  const {open,read,pick,send}=await ledger(t,'service')
  const ui=await open(),before=read()
  if(i===0)await pick(ui,paid)
  else await send(ui,action,paid)
  assert.equal(read().people[0].dnd.money,'17 GP',ui.alerts.join()+' '+logs().at(-1).code)
  assert.equal(logs().at(-1).suggestion,i===0?'current':undefined)
  assert.equal(read().log[0].turn.authority.resourcePlan.payment.direction,'debit')
  const reopened=await open()
  assert.equal(reopened.db().people[0].dnd.money,'17 GP')
  reopened.run('undo()')
  await until(()=>reopened.db().log.length===before.log.length)
  assert.deepEqual(read(),before)
 })
}
test('QA.1c.1a crédito por trabalho concluído com preço inequívoco, sem nova confirmação',async t=>{
 const {open,pick,read,propose,requests}=await ledger(t,'work')
 const ui=await open(),before=read()
 await pick(ui,received)
 assert.equal(read().people[0].dnd.money,'24 GP',ui.alerts.join())
 const turn=read().log[0].turn
 assert.equal(turn.authority.resourcePlan.payment.direction,'credit')
 assert.equal((await propose(receive,received,turn.authority.intentId)).status,409)
 assert.equal(requests.length,1)
 assert.equal((await propose(receive,received)).status,422)
 const reopened=await open()
 assert.equal(reopened.db().people[0].dnd.money,'24 GP')
 reopened.run('undo()')
 await until(()=>reopened.db().log.length===before.log.length)
 assert.deepEqual(read(),before)
})
test('QA.1c.1a narrativa de recebimento em fala de NPC exige crédito',async t=>{
 const {propose,read}=await ledger(t,'work')
 const before=read()
 assert.equal((await propose(receive,{lines:received.lines})).status,422)
 assert.deepEqual(read(),before)
})

test('QA.1c.1a legado monetário preservado sem vazar na ficha, histórico mecânico ou prompt',async t=>{
 const {open,read,send,requests,post}=await ledger(t,'service',db=>{
  db.people[0].dnd.resources='+6 GP'
  const turn=db.log[1].turn
  turn.dndUpdates=[{key:'resources',value:'+6 GP'}]
  turn.authority.resourcePlan={system:'dnd',dnd:{resources:'+6 GP'}}
  turn.updates=['Recursos de classe · +6 GP']
 })
 const before=read(),ui=await open()
 assert.doesNotMatch(JSON.stringify(ui.db()),/\+6 GP/)
 const forged=ui.db()
 forged.people[0].dnd.inspiration='10 GP'
 assert.equal((await post('/dados',forged)).status,422)
 assert.ok(await send(ui,service,paid),ui.alerts.join())
 assert.doesNotMatch(requests[0].prompt,/\+6 GP/)
 assert.equal(read().people[0].dnd.resources,'+6 GP')
 assert.deepEqual(read().log.slice(1),before.log)
 const again=await open()
 assert.equal(again.db().people[0].dnd.money,'17 GP')
 again.run('undo()')
 await until(()=>again.db().log.length===before.log.length)
 assert.deepEqual(read(),before)
})
test('QA.1c.1a sem atalho por inspiração, PV, condições, reserva ou classe',async t=>{
 const {propose,open,send,read}=await setup(t)
 const before=read()
 for(const key of ['inspiration','slots','hitDice','concentration','temp','resources']){
  assert.equal((await propose('Descanso.',{dndUpdates:[{key,value:'+6 GP'}]})).status,422,key)
 }
 for(const key of ['reserve','hp','conditions','items']){
  assert.equal((await propose('Observo.',{changes:[change(key,'6 peças de ouro')]})).status,422,key)
 }
 assert.deepEqual(read(),before)
 const ui=await open()
 assert.ok(await send(ui,'Descanso.',{dndUpdates:[{key:'resources',value:'Surto de Ação 1/1'}]}))
 assert.equal(read().people[0].dnd.resources,'Surto de Ação 1/1')
})
test('QA.1c.1a oferta não liquida, preço, escopo, direção e contraparte são vinculantes',async t=>{
 const {read,propose}=await ledger(t,'service',db=>{
  db.log.at(-1).turn.world.push({kind:'Pessoa',name:'Iara',entityId:'other',place:'Ponte Cinza',status:'Presente'})
 })
 const before=read(),choice=before.log[0].turn.suggestions[0]
 assert.equal((await propose(service,paid,randomUUID(),{choice,suggestionRef:{source:'old',position:0}})).status,409)
 for(const [action,proposal] of [
  ['Quanto custa?',paid],['Confirmo a visita à torre.',paid],['Tome minha bota.',paid],
  ['Pago 2 GP a Rui.',{...paid,dndUpdates:[debit('2 GP')]}],
  ['Pago 1 GP a Iara.',{...paid,dndUpdates:[{...debit(),recipientId:'other'}]}],
  [service,{...paid,dndUpdates:[{...debit(),recipientId:'other'}]}],
  [service,{...paid,dndUpdates:[debit(),{...debit(),key:'transfer'}]}],
  [service,{...paid,lines:narrator('Rui recusa as moedas. A marcação não foi feita.')}],
  [service,{...paid,lines:narrator('Rui aguarda o pagamento.')}],
  [service,{...paid,lines:narrator('A conversa continua.')}],
  [service,{...paid,lines:narrator('Rui entrega 1 GP a você.')}],
  [service,{lines:narrator('Rui termina o serviço e a bota agora traz sua marca.')}],
  [service,{...paid,lines:narrator('Você recebe 1 GP de Rui.')}],
  ['Confirmo e recebo 1 GP.',{...received,dndUpdates:[{key:'receipt',payerId:'seller',value:'1 GP'}]}]
 ])assert.equal((await propose(action,proposal)).status,422,action+' '+proposal.lines[0].text)
 assert.deepEqual(read(),before)
 assert.equal((await propose('Quanto custa?',{lines:[line('Faço o serviço por 1 GP. Confirma?',true)]})).status,200)
})
test('QA.1c.1a seleção inequívoca atual pode aceitar sem repetir preço, nome ou verbo de pagamento',async t=>{
 const {open,pick,read}=await ledger(t,'service',db=>{
  db.log[0].turn.suggestions[0].text='Fechado, faça a marcação.'
 })
 const ui=await open()
 await pick(ui,paid,1)
 assert.equal(read().people[0].dnd.money,'18 GP')
 assert.equal(ui.run('sessionStorage.getItem(draftKey())'),'Pergunto se posso observar.')
 await pick(await open(),paid)
 assert.equal(read().people[0].dnd.money,'17 GP',ui.alerts.join())
 assert.equal(logs().at(-1).resources[0].basis,'suggestion')
})
test('QA.1c.1a promessa de missão não pode ser recebida como serviço ou narrada como entrega',async t=>{
 const {read,propose,post}=await ledger(t,'work',db=>{
  db.log.at(-1).turn.world.push({kind:'Missão',name:'Forja',status:'Aceita',reward:'6 GP',giver:'Rui',entityId:'job'})
 })
 const before=read()
 assert.equal((await propose(receive,received)).status,422)
 assert.equal(logs().at(-1).code,'quest-required')
 assert.equal((await propose('Como vai o trabalho?',{lines:narrator('Rui entrega a recompensa da missão.')})).status,422)
 assert.equal((await post('/recompensa',{actor:0,id:randomUUID(),kind:'quest',source:'job'})).status,422)
 assert.deepEqual(read(),before)
})
test('QA.1c.1a transferência direta validada sem gerar uma compra',async t=>{
 const {read,open,send}=await setup(t)
 const ui=await open()
 assert.ok(await send(ui,'Transfiro 2 PO para Rui.',{lines:narrator('Rui recolhe as duas moedas.'),dndUpdates:[{key:'transfer',value:'2 PO',recipientId:'seller',item:''}]}),ui.alerts.join())
 assert.equal(read().people[0].items,'Corda')
 assert.equal(read().people[0].dnd.money,'16 GP')
 assert.equal(read().log[0].turn.authority.resourcePlan.payment.kind,'transfer')
})
test('QA.1c.1a transferência sem lastro e conclusão prematura não geram crédito',async t=>{
 const {read,propose}=await ledger(t,'work',db=>{
  db.log[0].turn.lines=[line('Se terminar o serviço, pago 6 GP.',true)]
 })
 const before=read()
 assert.equal((await propose(receive,received)).status,422)
 assert.equal((await propose('Aceito por 6 GP e começo a ajudar Rui.',{...paid,dndUpdates:[debit('6 GP')]})).status,422)
 assert.deepEqual(read(),before)
})

test('QA.1c.1a falha de gravação de crédito, recuperação e reenvio sem duplicação',async t=>{
 const {open,read,pick,requests}=await ledger(t,'work')
 const ui=await open(),before=read()
 const rename=t.mock.method(fs,'renameSync',()=>{throw Error('disco sintético')})
 try{await pick(ui,received)}finally{rename.mock.restore()}
 assert.deepEqual(read(),before)
 assert.equal(ui.run('sessionStorage.getItem(draftKey())'),receive)
 assert.deepEqual(logs().map(e=>e.outcome),['proposed'])
 ui.run("modal.close();sessionStorage.removeItem(draftKey())")
 await pick(ui,received)
 assert.equal(requests.length,1)
 assert.equal(read().people[0].dnd.money,'24 GP')
 assert.deepEqual(logs().map(e=>e.outcome),['proposed','applied'])
})
test('QA.1c.1a uma oferta verbal anterior não autoriza duas liquidações nem outro pagador',async t=>{
 const {read,propose}=await ledger(t,'work',db=>{
  db.log.at(-1).turn.world.push({kind:'Pessoa',name:'Lina',entityId:'lina',status:'Presente',place:'Ponte Cinza'})
 })
 const before=read()
 for(const lines of [
  narrator('Lina entrega 6 GP a você.'),
  narrator('Rui entrega 6 GP. Rui entrega mais 6 GP.'),
  narrator('Rui aguarda o pagamento.'),
  narrator('Você paga 6 GP a Rui.')
 ])assert.equal((await propose(receive,{...received,lines})).status,422,lines[0].text)
 assert.deepEqual(read(),before)
})
test('QA.1c.1a crédito indisponível sem fonte, oferta de preço e condição futura não são entregas',async t=>{
 const {propose,read}=await setup(t)
 const before=read()
 assert.equal((await propose(receive,received)).status,422)
 assert.equal((await propose('Tem trabalho?',{lines:[line('Pago 6 GP pelo trabalho quando terminar.',true)]})).status,200)
 assert.equal((await propose('E o relatório?',{lines:narrator('O pagamento combinado agora é seu.')})).status,422)
 assert.deepEqual(read(),before)
})
