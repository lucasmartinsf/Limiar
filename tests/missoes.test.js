const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {prepare,manual}=require('../missoes')
const {campaign}=require('./fixtures/p01'),{client,startMesa,until}=require('./support/mesa')
const fact={kind:'Missão',name:'Carta perdida',giver:'Guia',status:'Oferecida',note:'Entregar a carta'}
test('oferta, aceite pelo ID, cumprimento, reabertura e Desfazer na Mesa',async t=>{
 let status='Oferecida',text='Preciso da carta. Você pode trazer a carta perdida?'
 const {fetch}=await startMesa(t,req=>({output:{...req.fixture,world:[{...fact,status,place:'',map:'',reward:'',monster:''}],lines:[{speaker:'Narrador',text}]}}))
 fs.writeFileSync('campanha.json',JSON.stringify(campaign('limiar')))
 let ui=await client(fetch);await ui.run('sendTurn()')
 assert.deepEqual(ui.alerts,[])
 const id=ui.db().log[0].turn.world[0].entityId
 status='Aceita';await ui.run('sendTurn(null,false,'+JSON.stringify({entityId:id,name:fact.name,status})+')')
 assert.deepEqual(ui.alerts,[])
 status='Concluída';text='A carta chegou às mãos da guia.'
 await ui.run('sendTurn()');assert.deepEqual(ui.alerts,[])
 ui=await client(fetch)
 assert.equal(ui.db().log[0].turn.world[0].status,'Consequência pendente')
 ui.run('undo()');await until(()=>ui.db().log.length===2)
 assert.equal((await client(fetch)).db().log[0].turn.world[0].status,'Aceita')
})
test('oferta prematura, ambiguidade, homônimos, recusa e fechamento duplicado',()=>{
 const turn=status=>({world:[{...fact,status}],lines:[{speaker:'Narrador',text:'O guia observa o rio.'}]})
 const early=turn('Oferecida');prepare(early,[],null,'');assert.equal(early.world.length,0);assert.equal(early.privateQuests.length,1)
 const a={...fact,entityId:'a'},b={...fact,entityId:'b'}
 assert.throws(()=>prepare(turn('Aceita'),[a],null,'Aceito se pagar.'),/ambígua/)
 assert.throws(()=>prepare(turn('Aceita'),[a,b],null,'Aceito.'),/ambígua/)
 const refusal=turn('Aceita');prepare(refusal,[a,b],{...b,status:'Recusada'},'');assert.equal(refusal.world[0].entityId,'b');assert.equal(refusal.world[0].status,'Recusada')
 assert.throws(()=>prepare(turn('Concluída'),[a],null,''),/Transição/)
 const edit={...a,status:'Concluída',receipt:'Recebido'}
 assert.throws(()=>manual({people:[],log:[{worldEdit:edit}]},{worldEdit:edit}),/Transição/)
})
