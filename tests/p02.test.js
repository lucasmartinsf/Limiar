const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {randomUUID}=require('node:crypto')
const {campaign,reply}=require('./fixtures/p01')
const {startMesa,client,until}=require('./support/mesa')

test('P0.2 · dano na mesa HTTP com arquivo temporário',async t=>{
 let generate,calls=0
 const {fetch}=await startMesa(t,req=>{calls++;return generate(req)})
 const save='campanha.json'
 const disk=()=>fs.readFileSync(save,'utf8')
 const reset=(state=campaign('dnd'))=>fs.writeFileSync(save,JSON.stringify(state))
 const post=(url,body,version)=>fetch(url,{method:'POST',headers:{'X-Version':version},body:JSON.stringify(body)})
 const version=async()=>(await fetch('/dados')).headers.get('X-Version')
 const command=(amount=7,target='actor:0')=>({id:randomUUID(),source:'manual',target,amount})
 const apply=(c,v)=>post('/dano',{command:c},v)
 const undo=(c,v)=>post('/dano/desfazer',{id:c.id},v)
 for(const [name,temp,amount,hp,left] of [
  ['dano inferior',4,2,9,2],['dano igual','4',4,9,0],['dano superior',4,7,6,0],
  ['sem campo temp',undefined,7,2,0],['excesso e piso zero',0,99,0,0]
 ])await t.test(name,async()=>{
  const start=campaign('dnd'),p=start.people[0]
  p.entityId=randomUUID()
  if(temp===undefined)delete p.dnd.temp
  else p.dnd.temp=temp
  reset(start)
  const c=command(amount,p.entityId),r=await apply(c,await version())
  assert.equal(r.status,200)
  const state=await r.json()
  assert.deepEqual(state,JSON.parse(disk()))
  assert.equal(state.people[0].hp,hp)
  assert.equal(state.people[0].dnd.temp,left)
  assert.deepEqual(state.log[0].previous,p)
  assert.deepEqual((await client(fetch)).db(),state)
  assert.deepEqual(await (await undo(c,await version())).json(),start)
  assert.deepEqual((await client(fetch)).db(),start)
  const reverted=disk()
  assert.equal((await apply(c,await version())).status,409)
  assert.equal(disk(),reverted)
 })
 await t.test('comandos inválidos, alvo ambíguo e proposta de saldo final via /dados',async()=>{
  reset()
  const base=await version(),before=disk()
  for(const mod of [{amount:0},{amount:-1},{amount:1.1},{amount:100000},{amount:'7'},
    {target:'actor:2'},{id:'inválido'},{source:'npc'},{hp:0},{source:'turn'}]){
   assert.equal((await apply({...command(),...mod},base)).status,422)
   assert.equal(disk(),before)
  }
  const forged=JSON.parse(before)
  forged.people[0].hp=2
  assert.equal((await post('/dados',forged,base)).status,422)
  assert.equal(disk(),before)
  const duplicate=campaign('dnd')
  duplicate.people[0].entityId=randomUUID()
  duplicate.people.push(structuredClone(duplicate.people[0]))
  reset(duplicate)
  assert.equal((await apply(command(1,duplicate.people[0].entityId),await version())).status,422)
  assert.deepEqual(JSON.parse(disk()),duplicate)
 })
 await t.test('concorrência, reenvio com versão atualizada e proteção do recibo',async()=>{
  reset()
  const base=await version(),c=command()
  const attempts=await Promise.all([apply(c,base),apply(c,base)])
  assert.deepEqual(attempts.map(r=>r.status),[200,200])
  const committed=disk(),after=await version()
  assert.equal(JSON.parse(committed).log.length,1)
  assert.equal((await apply(c,after)).status,200)
  for(const changed of [{amount:6},{target:'actor:1'}])
   assert.equal((await apply({...c,...changed},after)).status,409)
  assert.equal((await apply(command(1),base)).status,409)
  const forged=JSON.parse(committed)
  forged.log[0].previous.hp=99
  assert.equal((await post('/dados',forged,after)).status,422)
  assert.equal(disk(),committed)
  const parallel=await Promise.all([apply(command(1),after),apply(command(2),after)])
  assert.deepEqual(parallel.map(r=>r.status).sort(),[200,409])
  const current=disk()
  const replay=await apply(c,await version())
  assert.deepEqual(await replay.json(),JSON.parse(current))
  assert.equal((await undo(c,await version())).status,409)
  assert.equal(disk(),current)
 })
 await t.test('falha real na escrita e reenvio após perda da resposta HTTP',async()=>{
  reset()
  const before=disk(),base=await version(),c=command()
  fs.mkdirSync(save+'.tmp')
  try{
   assert.equal((await apply(c,base)).status,500)
   assert.equal(disk(),before)
   assert.equal(await version(),base)
  }finally{fs.rmdirSync(save+'.tmp')}
  assert.equal((await apply(c,base)).status,200)
  const committed=disk()
  assert.equal((await apply(c,base)).status,200)
  assert.equal(disk(),committed)
  reset()
  const deliveries=[]
  const ui=await client(async(url,opt)=>{
   const r=await fetch(url,opt)
   if(url==='/dano'){
    deliveries.push(opt.body)
    if(deliveries.length===1){await r.text();throw Error('Resposta perdida')}
   }
   return r
  })
  await ui.run('damageDialog();submit()')
  assert.deepEqual(ui.alerts,[])
  assert.equal(deliveries.length,2)
  assert.equal(deliveries[0],deliveries[1])
  assert.equal(ui.db().log.length,1)
  assert.equal(ui.db().people[0].hp,6)
 })
 await t.test('Limiar usa perda percentual estabelecida e preserva leitura desconhecida',async()=>{
  const state=campaign('limiar')
  state.people[0].hp=9.1
  reset(state)
  const r=await apply(command(0.2),await version())
  assert.equal(r.status,200)
  const saved=await r.json()
  assert.equal(saved.people[0].hp,8.9)
  assert.ok(!Object.hasOwn(saved.people[0],'dnd'))
  assert.ok(!Object.hasOwn(saved.log[0].damage.result,'temp'))
  delete state.people[0].hp
  reset(state)
  assert.equal((await apply(command(),await version())).status,422)
  assert.deepEqual(JSON.parse(disk()),state)
 })
 await t.test('turno atômico, recusa do jogador, reenvio e Desfazer',async()=>{
  const start=campaign('dnd')
  reset(start)
  generate=req=>reply(req,'damage','dnd')
  const beforeCalls=calls,base=await version()
  let ui=await client(fetch,preview=>{assert.match(preview,/PV 6 · PV temporários 0/);return false})
  await ui.run('sendTurn()')
  assert.deepEqual(JSON.parse(disk()),start)
  let body
  ui=await client(async(url,opt)=>{
   if(url==='/dano')body=JSON.parse(opt.body)
   return fetch(url,opt)
  })
  await ui.run('sendTurn()')
  assert.deepEqual(ui.alerts,[])
  assert.equal(calls,beforeCalls+2)
  const saved=disk(),row=JSON.parse(saved).log[0]
  assert.equal(row.turn.id,body.command.id)
  assert.equal(row.damage.result.hp,6)
  assert.match(ui.run('chat()'),/PV 6 · PV temporários 0/)
  assert.equal((await post('/dano',body,await version())).status,200)
  const changed=structuredClone(body)
  changed.turn.lines[0].text='Outro impacto.'
  assert.equal((await post('/dano',changed,await version())).status,409)
  assert.equal(disk(),saved)
  await ui.run('undo()')
  assert.deepEqual((await client(fetch)).db(),start)
  assert.equal((await post('/dano',body,base)).status,409)
  // Also challenge a fresh decision before its first commit.
  const r=await post('/jogar',{action:'Observo',index:0},await version())
  const fresh=await r.json()
  body.turn={...fresh,id:fresh.authority.damage.id,actor:0}
  body.turn.authority.approved=true
  body.command=body.turn.authority.damage
  const before=disk()
  const other=randomUUID()
  fs.mkdirSync('campanhas',{recursive:true})
  const otherFile='campanhas/'+other+'.json'
  fs.writeFileSync(otherFile,before)
  assert.equal((await post('/dano?c='+other,body,await version())).status,422)
  assert.equal(fs.readFileSync(otherFile,'utf8'),before)
  body.person.hp=2
  assert.equal((await post('/dano',body,await version())).status,422)
  body.person.hp=9
  body.command.amount=99
  assert.equal((await post('/dano',body,await version())).status,422)
  assert.equal(disk(),before)
 })
 await t.test('combate, dano e consequência do turno persistem e desfazem juntos',async()=>{
  const start=campaign('dnd')
  start.board={mode:'story',active:0,player:0,round:1,used:{},tokens:[{name:'Lia',hero:true}]}
  reset(start)
  const before=disk(),beforeCalls=calls
  generate=req=>{
   const r=reply(req,'damage','dnd')
   r.output.combat={participants:[],action:'Recuo',bonus:'',movement:'',cell:null,done:true,end:true}
   r.output.changes.push({field:'conditions',value:'Exausta',region:'',grade:0})
   return r
  }
  fs.mkdirSync(save+'.tmp')
  let retries=0
  const ui=await client(fetch,question=>{
   if(question.includes('Reenviar')){
    assert.equal(disk(),before)
    fs.rmdirSync(save+'.tmp')
    retries++
   }
   return true
  })
  await ui.run('sendTurn()')
  assert.deepEqual(ui.alerts,[])
  assert.equal(calls,beforeCalls+1)
  assert.equal(retries,1)
  const state=ui.db()
  assert.equal(state.log.length,1)
  assert.equal(state.board.mode,undefined)
  assert.deepEqual(state.log[0].previousBoard,start.board)
  assert.equal(state.people[0].hp,6)
  assert.equal(state.people[0].conditions,'Exausta')
  const reopened=await client(fetch)
  assert.deepEqual(reopened.db(),state)
  await reopened.run('undo()')
  assert.deepEqual((await client(fetch)).db(),start)
 })
 await t.test('HP absoluto legado aguarda revisão e não cria operação de dano',async()=>{
  reset()
  generate=req=>reply(req,'resolve','dnd')
  const ui=await client(fetch)
  await ui.run('sendTurn()')
  assert.deepEqual(ui.alerts,[])
  const state=ui.db()
  assert.equal(state.people[0].hp,9)
  assert.equal(state.people[0].dnd.temp,4)
  assert.equal(state.log[0].turn.changes[0].value,'2')
  assert.ok(!state.log[0].damage)
  ui.run('editor.querySelectorAll=()=>[{value:0}];review();submit()')
  await until(()=>ui.db().log.length===2)
  assert.equal(ui.db().people[0].hp,2)
  assert.equal(ui.db().people[0].dnd.temp,4)
  assert.equal(ui.db().log[0].healthAdjustment,true)
  ui.run('undo()')
  await until(()=>ui.db().log.length===1)
  assert.deepEqual((await client(fetch)).db(),state)
 })
 await t.test('turno incompatível é descartado por inteiro',async()=>{
  reset()
  const before=disk(),base=await version()
  for(const corrupt of [
   t=>t.changes.push({field:'hp',value:'2',region:'',grade:0}),
   t=>t.dndUpdates.push({key:'temp',value:'1'}),
   t=>t.changes.push(t.changes[0]),
   t=>{t.lines[0].text='Você fica com 2 pontos de vida.'},
   t=>{t.lines[0].text='Você recebe 18 de dano.'},
   t=>{t.changes[0].value='sete?'}
  ]){
   generate=req=>{const r=reply(req,'damage','dnd');corrupt(r.output);return r}
   assert.equal((await post('/jogar',{action:'Avanço',index:0},base)).status,422)
   assert.equal(disk(),before)
  }
 })
})
