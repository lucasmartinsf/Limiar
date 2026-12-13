const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs')
const {campaign,reply}=require('./fixtures/p01')
const {client,until,startMesa}=require('./support/mesa')

test('P0.1 · replay HTTP e persistência de duas mesas',async t=>{
 let phase,system,calls=0
 const {fetch}=await startMesa(t,req=>{calls++;return reply(req,phase,system)})
 for(system of ['dnd','limiar'])await t.test(system,async()=>{
  const start=campaign(system)
  fs.writeFileSync('campanha.json',JSON.stringify(start))
  let ui=await client(fetch)
  const base=ui.run('version')
  phase='check'
  await ui.run('sendTurn()')
  assert.deepEqual(ui.alerts,[])
  const asked=ui.db()
  assert.equal(asked.log[0].turn.scene,'Ponte Cinza')
  assert.ok(asked.log[0].turn.check)
  assert.equal(ui.run('modal.open'),true)
  // Drop the first resolution after the die was committed, then reopen from disk.
  phase='invalid'
  await ui.run('submit()')
  await until(()=>ui.alerts.length===1)
  assert.match(ui.alerts[0],/resposta inválida/i)
  const rolled=ui.db(),roll=rolled.log[0].roll
  assert.equal(rolled.log.length,2)
  assert.equal(rolled.log[0].checkId,asked.log[0].turn.id)
  assert.ok(roll.raw>=1&&roll.raw<=20)
  assert.equal(roll.bonus,system==='dnd'?2:5)
  assert.equal(roll.total,roll.raw+roll.bonus)
  ui=await client(fetch)
  assert.deepEqual(ui.db(),rolled)
  const version=ui.run('version'),beforeCalls=calls
  phase=system==='dnd'?'damage':'resolve'
  await ui.run('openCheck()')
  assert.deepEqual(ui.alerts,[])
  const done=ui.db()
  assert.equal(calls,beforeCalls+1)
  assert.equal(done.log.length,3)
  assert.equal(done.log[0].turn.resolved,asked.log[0].turn.id)
  assert.equal(done.log.filter(l=>l.dice).length,1)
  assert.equal(done.people[0].scene,'Ponte Cinza')
  if(system==='dnd'){
   assert.equal(done.people[0].hp,6)
   assert.equal(done.people[0].dnd.temp,0)
  }else{
   assert.equal(done.people[0].reserve,'6 pts')
   assert.equal(done.people[0].hp,9)
   assert.ok(!done.people[0].dnd)
  }
  const post=(url,body,v)=>fetch(url,{method:'POST',headers:{'X-Version':v},body:JSON.stringify(body)})
  assert.equal((await post('/dados',done,version)).status,409)
  assert.equal((await post('/jogar',{action:'Outra ação',index:0},base)).status,409)
  assert.equal(calls,beforeCalls+1)
  phase='conflict'
  await ui.run('sendTurn()')
  assert.equal(ui.alerts.length,1)
  assert.match(ui.alerts[0],/local da cena/i)
  ui=await client(fetch)
  assert.deepEqual(ui.db(),done)
  for(const expected of [rolled,asked,start]){
   ui.run('undo()')
   await until(()=>ui.db().log.length===expected.log.length)
   ui=await client(fetch)
   assert.deepEqual(ui.db(),expected)
  }
  if(system==='dnd'){
   ui.run('damageDialog();submit()')
   await until(()=>ui.db().log.length===1)
   ui=await client(fetch)
   assert.equal(ui.db().people[0].hp,6)
   assert.equal(ui.db().people[0].dnd.temp,0)
   ui.run('undo()')
   await until(()=>ui.db().log.length===0)
   assert.deepEqual((await client(fetch)).db(),start)
  }
 })
})
