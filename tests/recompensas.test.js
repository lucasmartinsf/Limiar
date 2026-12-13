const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {randomUUID}=require('node:crypto')
const {startMesa,client,until}=require('./support/mesa'),{campaign}=require('./fixtures/p01')
const rewards=require('../recompensas')
test('HTTP · missão homônima, atomicidade, concorrência, reabertura e Desfazer',async t=>{
 const {fetch}=await startMesa(t)
 const db=campaign('dnd'),p=db.people[0]
 Object.assign(p,{progressMode:'xp',privateNotes:'privado'})
 Object.assign(p.dnd,{xp:295,money:'1 GP'})
 const complete=randomUUID(),other=randomUUID()
 const quest=(entityId,status)=>({worldEdit:{kind:'Missão',entityId,name:'Entrega',status,reward:'2 × Anel; 3 GP; 10 XP'}})
 db.log=[quest(other,'Aceita'),quest(complete,'Consequência pendente')]
 fs.writeFileSync('campanha.json',JSON.stringify(db))
 const initial=(await fetch('/dados')).headers.get('X-Version')
 const cmd={id:randomUUID(),actor:0,kind:'quest',source:complete}
 const post=(c,v=initial)=>fetch('/recompensa',{method:'POST',headers:{'X-Version':v},body:JSON.stringify(c)})
 assert.equal((await post({...cmd,source:other})).status,422)
 const rename=t.mock.method(fs,'renameSync',()=>{throw Error('disco sintético')})
 assert.equal((await post(cmd)).status,500);rename.mock.restore()
 assert.deepEqual(JSON.parse(fs.readFileSync('campanha.json')),db)
 for(const r of await Promise.all([post(cmd),post(cmd)]))assert.equal(r.status,200)
 const ui=await client(fetch),state=ui.db()
 assert.equal(state.people[0].dnd.xp,305);assert.equal(state.people[0].dnd.money,'4 GP')
 assert.equal(state.people[0].items,'Corda\n2 × Anel');assert.equal(state.log.length,3)
 assert.equal((await post({...cmd,id:randomUUID()},ui.run('version'))).status,409)
 assert.equal((await post({...cmd,source:other},ui.run('version'))).status,409)
 ui.run('undo()');await until(()=>ui.db().log.length===2)
 const disk=JSON.parse(fs.readFileSync('campanha.json'))
 assert.deepEqual(disk.people,db.people);assert.deepEqual(disk.log,db.log)
 assert.equal((await post(cmd,ui.run('version'))).status,409)
})
test('marco Limiar requer abertura e entrega única sem XP',()=>{
 const db=campaign('limiar'),source=randomUUID()
 const m={title:'Estudo',status:'Concluído',skill:'Trama',effect:'Reconhecer padrões'}
 assert.throws(()=>rewards.plan({milestone:m},db,0))
 db.people[0].milestones=[{...m,status:'Aberto'}]
 const rewardPlan=rewards.plan({milestone:m},db,0)
 db.log=[{turn:{actor:0,id:'turn',authority:{privateRef:source,rewardPlan}}}]
 const cmd={actor:0,id:randomUUID(),source,kind:'turn'}
 assert.ok(rewards.apply(db,cmd,'v','v'))
 assert.equal(db.people[0].skills.length,1);assert.equal(db.people[0].dnd,undefined)
 assert.equal(rewards.apply(db,cmd,'v2','v'),false)
})

test('encontro identificado e exploração D&D não contam duas vezes por propostas distintas',()=>{
 const db=campaign('dnd'),p=db.people[0]
 p.progressMode='xp';p.dnd.xp=0
 db.board={mode:'story',encounterId:randomUUID()}
 const turn={combat:{end:true},xpAward:{amount:25},explored:['caveA']}
 const rewardPlan=rewards.plan(turn,db,0)
 const refs=[randomUUID(),randomUUID()]
 db.log=refs.map(privateRef=>({turn:{actor:0,authority:{privateRef,rewardPlan}}}))
 const claim=source=>rewards.apply(db,{actor:0,id:randomUUID(),source,kind:'turn'},'v','v')
 claim(refs[0]);assert.equal(p.dnd.xp,0);assert.equal(db.people[0].dnd.xp,25)
 assert.deepEqual(db.log[0].explored,['caveA'])
 assert.throws(()=>claim(refs[1]),/premiado/)
 delete db.board.encounterId
 assert.throws(()=>rewards.plan(turn,db,0),/identificado/)
})
