const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto')
const {startMesa,client,until}=require('./support/mesa')
const {campaign,reply}=require('./fixtures/p01')
const root=path.resolve(__dirname,'..')
test('P0.5a · projeção HTTP, memória privada, reenvio e Desfazer',async t=>{
 const marker='PRIVADO-'+randomUUID(),credential='sk-or-v1-'+randomUUID()

 const {fetch}=await startMesa(t,req=>{
  const result=reply(req,'damage','dnd')
  result.output.memory=marker+' no turno'
  return result
 })
 const initial=campaign('dnd')
 initial.extension={text:marker}
 initial.people[0].gmNotes=marker
 initial.people[0].dnd.apiKey=credential
 initial.board.privateInfo=marker
 initial.log=[{i:0,turn:{id:'anterior',actor:0,scene:'Ponte Cinza',lines:[],world:[],memory:marker+' anterior',metrics:{rawResponse:marker}}}]
 fs.writeFileSync('campanha.json',JSON.stringify(initial))
 fs.mkdirSync('campanhas')
 for(const file of ['index.html','mundo.js','painel.js','jogo.js'])fs.copyFileSync(path.join(root,file),file)
 const disk=()=>JSON.parse(fs.readFileSync('campanha.json','utf8'))
 const inspect=async r=>{
  const text=await r.clone().text()
  assert.ok(!text.includes(marker)&&!text.includes(credential))
  return r
 }
 let command
 const transport=async(url,opts)=>{
  if(url==='/dano')command=structuredClone(opts)
  return inspect(await fetch(url,opts))
 }
 for(const url of ['/','/jogo.js','/painel.js','/mundo.js','/campanhas','/dados']){
  const r=await transport(url);assert.equal(r.status,200,url)
  assert.doesNotMatch(await r.text(),/Vaelrath|Vínculo de Wyrdal|Nhal-Veyr|const wyrdal/i)
 }
 for(const url of ['/ai-lab','/ai-lab/history','/ai-lab/read','/campanha.json','/atlas-legado.js','/livros?source=XDMG'])
  assert.ok((await fetch(url)).status>=400,url)
 const view=await fetch('/dados'),before=await view.json()
 for(const poison of [x=>x.log[0].turn.memory='forjada',x=>x.people[0].gmNotes='forjada',x=>x._checkDC={a:1}]){
  const bad=structuredClone(before);poison(bad)
  assert.equal((await fetch('/dados',{method:'POST',headers:{'X-Version':view.headers.get('X-Version')},body:JSON.stringify(bad)})).status,422)
  assert.deepEqual(disk(),initial)
 }
 let ui=await client(transport)
 await ui.run('sendTurn()')
 assert.deepEqual(ui.alerts,[])
 assert.equal(disk().log[0].turn.memory,marker+' anterior\n'+marker+' no turno')
 assert.deepEqual(disk().log[0].previous,initial.people[0])
 const saved=disk()
 assert.equal((await transport('/dano',command)).status,200)
 assert.deepEqual(disk(),saved)
 ui=await client(transport)
 await ui.run('undo()')
 assert.deepEqual(disk().people,initial.people)
 assert.deepEqual(disk().log,initial.log)
 assert.deepEqual(disk().extension,initial.extension)
 assert.deepEqual(disk().board,initial.board)
})
test('P0.5a · um commit público comum mantém o histórico privado e o teste secreto',async t=>{
 const marker='MEM-'+randomUUID()
 const {fetch}=await startMesa(t,req=>{
  const r=reply(req,'check','dnd');Object.assign(r.output.check,{basis:'secret',dc:141})
  r.output.memory=marker+' CD 141';return r
 })
 const initial=campaign('dnd');initial.people[0].privateNotes=marker
 fs.writeFileSync('campanha.json',JSON.stringify(initial))
 const disk=()=>JSON.parse(fs.readFileSync('campanha.json','utf8'))
 const ui=await client(fetch)
 await ui.run('sendTurn()');assert.deepEqual(ui.alerts,[])
 const id=disk().log[0].turn.id
 assert.equal(disk().log[0].turn.memory,marker+' CD 141')
 assert.equal(disk()._checkDC[id],141)
 const r=await fetch('/dados'),v=await r.json()
 assert.ok(!JSON.stringify(v).includes(marker));assert.equal(v.log[0].turn.check.dc,null)
 v.notes='Nota do jogador'
 assert.equal((await fetch('/dados',{method:'POST',headers:{'X-Version':r.headers.get('X-Version')},body:JSON.stringify(v)})).status,200)
 assert.equal(disk().log[0].turn.memory,marker+' CD 141')
 const reopened=await client(fetch);reopened.run('undo()')
 await until(()=>!disk().log.length)
 assert.deepEqual(disk().people,initial.people)
 assert.equal(disk()._checkDC,undefined)
})

