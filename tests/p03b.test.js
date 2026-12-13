const fs=require('node:fs'),assert=require('node:assert/strict'),test=require('node:test')
const {client,until,startMesa}=require('./support/mesa')
const {campaign,reply}=require('./fixtures/p01')
const {adjudicate}=require('../testes-mesa')

test('classificação usa a CD aplicável e preserva casos indeterminados',()=>{
 const turn={id:'teste',check:{kind:'save',dc:15}}
 const decide=(system,total)=>adjudicate({system},turn,{total}).outcome
 assert.equal(decide('dnd',15),'sucesso')
 assert.equal(decide('dnd',14),'falha')
 assert.equal(decide('limiar',18),'indeterminado')
 turn.check.basis='opposed'
 assert.equal(decide('dnd',20),'indeterminado')
 delete turn.check.basis
 turn.check.dc=null
 assert.equal(decide('dnd',20),'indeterminado')
 turn.check={kind:'initiative',dc:10}
 assert.equal(decide('dnd',20),'indeterminado')
})
test('HTTP · CD privada, interrupções, rejeição, resolução única e Desfazer',async t=>{
 let phase='ask',calls=0
 const {fetch}=await startMesa(t,req=>{
  calls++
  const result=reply(req,phase==='ask'?'check':'resolve','limiar')
  if(phase==='ask')Object.assign(result.output.check,{basis:'secret',dc:731})
  else{
   assert.match(req.prompt,/outcome.{1,12}falha/)
   assert.doesNotMatch(req.prompt,/CD 731|_checkDC/)
   if(phase==='invalid')result.output.lines=null
   if(phase==='wrong')result.output.verdict='sucesso'
   if(phase==='prose')result.output.lines=[{speaker:'Narrador',text:'Você passou no teste.'}]
  }
  return result
 })
 const start=campaign('dnd')
 fs.writeFileSync('campanha.json',JSON.stringify(start))
 const post=(url,data,v)=>fetch(url,{method:'POST',headers:{'X-Version':v},body:JSON.stringify(data)})
 let ui=await client(fetch)
 await ui.run('sendTurn()')
 const asked=ui.db(),id=asked.log[0].turn.id
 assert.equal(asked.log[0].turn.check.dc,null)
 assert.equal(JSON.parse(fs.readFileSync('campanha.json'))._checkDC[id],731)
 assert.ok(!Object.hasOwn(asked,'_checkDC'))
 ui=await client(fetch)
 assert.deepEqual(ui.db(),asked)
 await ui.run('openCheck()')
 phase='invalid'
 await ui.run('submit()')
 await until(()=>ui.alerts.length===1)
 const rolled=ui.db(),v=ui.run('version')
 assert.equal(rolled.log[0].adjudication.outcome,'falha')
 assert.equal(rolled.log[0].adjudication.dc,null)
 assert.equal(rolled.log[0].roll.source,'ficha')
 for(phase of ['wrong','prose']){
  ui=await client(fetch)
  await ui.run('openCheck()')
  assert.equal(ui.alerts.length,1)
  assert.deepEqual((await client(fetch)).db(),rolled)
 }
 let commit
 phase='ok'
 ui=await client(async(url,options)=>{
  if(url==='/dados'&&options?.method==='POST'){
   commit=JSON.parse(options.body)
   const forged=structuredClone(commit)
   forged.log[0].turn.authority.resolution.outcome='sucesso'
   assert.equal((await post('/dados',forged,v)).status,422)
   assert.deepEqual(await (await fetch('/dados')).json(),rolled)
  }
  return fetch(url,options)
 })
 await ui.run('openCheck()')
 assert.deepEqual(ui.alerts,[])
 const done=ui.db(),after=ui.run('version'),count=calls
 assert.equal(done.log[0].turn.resolved,id)
 assert.deepEqual(done.log[0].turn.authority.resolution,rolled.log[0].adjudication)
 assert.equal((await post('/dados',commit,v)).status,409)
 const duplicate=structuredClone(done)
 duplicate.log.unshift(duplicate.log[0])
 assert.equal((await post('/dados',duplicate,after)).status,422)
 assert.equal((await post('/jogar',{index:0,action:'Repito',checkId:id},after)).status,409)
 const replay=await post('/rolar',rolled.log[0].rollIntent,after)
 assert.deepEqual(await replay.json(),done)
 assert.equal(calls,count)
 ui=await client(fetch)
 for(const expected of [rolled,asked,start]){
  ui.run('undo()')
  await until(()=>ui.db().log.length===expected.log.length)
  ui=await client(fetch)
  assert.deepEqual(ui.db(),expected)
 }
 assert.ok(!Object.hasOwn(JSON.parse(fs.readFileSync('campanha.json')),'_checkDC'))
})

