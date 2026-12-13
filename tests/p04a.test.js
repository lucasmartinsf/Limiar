const fs=require('node:fs'),assert=require('node:assert/strict'),test=require('node:test')
const {randomUUID}=require('node:crypto')
const {client,startMesa,until}=require('./support/mesa')
const {campaign}=require('./fixtures/p01')

test('P0.4a · controle HTTP do encontro',async t=>{
 let calls=0,action='Defesa',bonus='',movement=''
 const {fetch}=await startMesa(t,req=>{
  calls++
  const turn=structuredClone(req.fixture)
  turn.combat={participants:[],action,bonus,movement,cell:null,done:true,end:false}
  return {output:turn}
 })
 const version=async()=>(await fetch('/dados')).headers.get('X-Version')
 const post=(url,body,v)=>fetch(url,{method:'POST',headers:{'X-Version':v},body:JSON.stringify(body)})
 for(const mode of ['grid','story'])await t.test(mode,async()=>{
  const start=campaign('dnd')
  start.people[0].dnd.speed=30
  start.people.push({...start.people[0],name:'Ivo'})
  start.board={mode,player:0,setup:true,round:1,active:0,used:{},tokens:[
   {name:'Lia',hero:true,cell:0,init:0},{name:'Ivo',hero:false,cell:80,init:0}]}
  fs.writeFileSync('campanha.json',JSON.stringify(start))
  const initiative={id:randomUUID(),initiative:true,actor:0}
  const r=await post('/rolar',initiative,await version())
  assert.equal(r.status,200)
  const first=await r.json()
  assert.ok(first.board.tokens[0].init>=first.board.tokens[1].init)
  assert.equal((await post('/rolar',{...initiative,id:randomUUID()},await version())).status,409)
  let ui=await client(fetch)
  if(!first.board.tokens[0].hero){action='Esquiva';await ui.run('runNPC()')}
  assert.deepEqual(ui.alerts,[])
  const ready=ui.db(),b=ready.board
  const make=type=>({id:randomUUID(),actor:0,active:b.active,round:b.round,type})
  const wrong={...make('advance'),active:1-b.active},v=await version()
  assert.equal((await post('/encontro',wrong,v)).status,409)
  const forged=structuredClone(ready)
  forged.board.active=wrong.active
  assert.equal((await post('/dados',forged,v)).status,422)
  const beforeCalls=calls
  assert.equal((await post('/jogar',{index:0,npc:true,action:'agir'},v)).status,409)
  assert.equal(calls,beforeCalls)
  const move=make('move')
  if(mode==='grid'){
   move.cell=4
   const attempts=await Promise.all([post('/encontro',move,v),post('/encontro',move,v)])
   assert.deepEqual(attempts.map(x=>x.status),[200,200])
   const moved=await attempts[0].json()
   assert.equal(moved.board.used.feet,20)
   assert.equal(moved.log.length,ready.log.length+1)
   assert.equal((await post('/encontro',{...move,cell:5},await version())).status,409)
   assert.equal((await post('/encontro',{...move,id:randomUUID(),cell:8},await version())).status,422)
   ui=await client(fetch)
   ui.run('undo()')
   await until(()=>ui.db().log.length===ready.log.length)
   assert.deepEqual((await client(fetch)).db(),ready)
   assert.equal((await post('/encontro',move,await version())).status,409)
  }else assert.equal((await post('/encontro',{...move,cell:1},v)).status,422)
  ui=await client(async(url,options)=>{
   if(url==='/dados'&&options?.method==='POST'){
    const forged=JSON.parse(options.body)
    forged.board.round+=1
    assert.equal((await post('/dados',forged,options.headers['X-Version'])).status,422)
    forged.board.round-=1
    forged.log[0].turn.combat.action='Outra'
    forged.board.used.action='Outra'
    assert.equal((await post('/dados',forged,options.headers['X-Version'])).status,422)
   }
   return fetch(url,options)
  })
  action='Defesa';bonus='Marca';movement='15 pés'
  await ui.run('sendTurn()')
  assert.deepEqual(ui.alerts,[])
  const used=ui.db()
  assert.equal(used.board.used.action,'Defesa')
  assert.equal(used.board.used.feet,15)
  const base=await version()
  for(const [a,b,m] of [['Defesa','',''],['','Marca',''],['','','20 pés']]){
   action=a;bonus=b;movement=m
   assert.equal((await post('/jogar',{index:0,action:'Continuo'},base)).status,422)
   assert.equal(await version(),base)
  }
  action='Esquiva';bonus='';movement=''
  const advance=make('advance')
  const passing=await Promise.all([post('/encontro',advance,base),post('/encontro',{...advance,id:randomUUID()},base)])
  assert.deepEqual(passing.map(x=>x.status).sort(),[200,409])
  ui=await client(fetch)
  assert.equal(ui.db().board.tokens[ui.db().board.active].hero,false)
  assert.deepEqual(ui.db().board.used,{})
  const npcState=ui.db()
  assert.equal((await post('/encontro',{...advance,id:randomUUID(),active:npcState.board.active,round:npcState.board.round},await version())).status,409)
  await ui.run('runNPC()')
  assert.deepEqual(ui.alerts,[])
  assert.equal(ui.db().board.round,b.round+1)
  assert.equal(ui.db().board.active,b.active)
  const ended=ui.db()
  await ui.run('endCombat()')
  assert.equal(ui.db().board.mode,undefined)
  ui.run('undo()')
  await until(()=>ui.db().log.length===ended.log.length)
  assert.deepEqual((await client(fetch)).db(),ended)
 })
})
test('preparação via interface, ficha do Limiar e recusa do fim proposto',async t=>{
 const {fetch}=await startMesa(t,req=>{
  const turn=structuredClone(req.fixture)
  turn.combat={participants:[],action:'Defesa',bonus:'',movement:'Avança pelo salão',cell:null,done:true,end:true}
  return {output:turn}
 })
 const start=campaign('limiar')
 fs.writeFileSync('campanha.json',JSON.stringify(start))
 let ui=await client(fetch)
 ui.run("document.getElementById=()=>({value:'story'});chooseCombat([{name:'Guarda',enemy:true}]);submit()")
 await until(()=>ui.db().board.setup)
 const setup=ui.db()
 assert.equal(setup.board.player,0)
 assert.equal(setup.board.round,1)
 const res=await fetch('/rolar',{method:'POST',headers:{'X-Version':ui.run('version')},body:JSON.stringify({id:randomUUID(),actor:0,initiative:true})})
 assert.equal(res.status,200)
 const active=await res.json()
 let confirmations=0
 ui=await client(fetch,question=>{assert.match(question,/Encerrar este encontro/);confirmations++;return false})
 const play=active.board.tokens[active.board.active].hero?'sendTurn()':'runNPC()'
 await ui.run(play)
 assert.deepEqual(ui.alerts,[])
 assert.equal(confirmations,1)
 assert.deepEqual((await client(fetch)).db(),active)
 ui=await client(fetch)
 await ui.run(play)
 assert.deepEqual(ui.alerts,[])
 assert.equal(ui.db().board.mode,undefined)
 assert.equal(ui.db().board.used.movement,'Avança pelo salão')
 assert.equal(ui.db().board.used.feet,undefined)
})
