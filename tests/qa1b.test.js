const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),{randomUUID}=require('node:crypto')
const {startMesa,client,until}=require('./support/mesa')
const {campaign}=require('./fixtures/p01')
const world=require('../mundo')
const fact=(name,status='Presente',extra={})=>({kind:'Pessoa',name,status,place:'',note:'Vende tecidos.',monster:'',giver:'',reward:'',map:'',...extra})
const line=(speaker,extra={})=>({speaker,text:'A ponte fica ao norte.',...extra})
const people=db=>world(db).records.filter(r=>r.kind==='Pessoa')
async function setup(t,system='dnd',facts=[]){
 let output,calls=0
 const {fetch}=await startMesa(t,req=>{calls++;return {output:{...req.fixture,movement:null,...structuredClone(output)}}})
 fs.writeFileSync('biblioteca/data/bestiary/bestiary-xmm.json',JSON.stringify({monster:[{source:'XMM',name:'Guard',type:'humanoid',ac:[16],hp:{average:11},speed:{walk:30}}]}))
 const db=campaign(system)
 db.log=[{i:0,turn:{id:'first',actor:0,scene:'Ponte Cinza',world:[{kind:'Lugar',name:'Ponte Cinza',status:'Visitado'},...facts],lines:[line('Narrador')]}}]
 fs.writeFileSync('campanha.json',JSON.stringify(db))
 const read=()=>JSON.parse(fs.readFileSync('campanha.json'))
 const post=async(url,body,v)=>(fetch(url,{method:'POST',headers:{'X-Version':v??(await fetch('/dados')).headers.get('X-Version')},body:JSON.stringify(body)}))
 const submit=(result,payload={})=>{output=result;return post('/jogar',{action:'Pergunto o caminho.',index:0,intentId:randomUUID(),...payload})}
 const open=()=>client(fetch,()=>assert.fail('Confirmação inesperada'))
 const send=async(ui,result,action='Pergunto o caminho.')=>{
  output=result
  return ui.run('actionText.value='+JSON.stringify(action)+';sendTurn()')
 }
 const play=async(ui,result,action)=>{
  await send(ui,result,action)
  assert.deepEqual(ui.alerts,[])
  return read().log[0].turn
 }
 return {read,submit,post,open,play,send,fetch,calls:()=>calls}
}
for(const system of ['dnd','limiar'])test('QA.1b '+system+' apresentação, vínculo, diálogo e Desfazer',async t=>{
 const {read,open,play}=await setup(t,system)
 const before=read()
 let ui=await open()
 const first=await play(ui,{lines:[line('Narrador'),line('Tecelã')],world:[fact('Tecelã')],rapport:[{name:'Tecelã',reason:'Cortesia',friendship:2,romance:0}]})
 const id=first.world[0].entityId
 assert.ok(id)
 assert.equal(first.lines[1].entityId,id)
 assert.equal(first.rapport[0].entityId,id)
 assert.equal(read().people[0].relations['npc:'+id].friendship,2)
 ui=await open()
 const next=await play(ui,{lines:[line('  TECELA ')]})
 assert.equal(next.lines[0].entityId,id)
 assert.equal(people(read()).length,1)
 assert.equal(read().people[0].scene,'Ponte Cinza')
 assert.ok(!read().board.mode)
 for(const length of [2,1]){ui.run('undo()');await until(()=>ui.db().log.length===length)}
 assert.deepEqual(read(),before)
})
test('QA.1b falante registrado sem bestiário',async t=>{
 const {submit}=await setup(t,'dnd',[fact('Viajante','Presente',{entityId:'via'})])
 const r=await submit({lines:[line('Viajante')]})
 assert.equal(r.status,200,await r.text())
})
test('QA.1b menção não implica presença',async t=>{
 const {play,open,read}=await setup(t,'limiar')
 await play(await open(),{world:[fact('Nara','Mencionada')],lines:[line('Narrador')]})
 assert.ok(!people(read())[0].place)
})
test('QA.1b homônimos não se resolvem pelo primeiro nome',async t=>{
 const {submit}=await setup(t,'limiar',['a','b'].map(entityId=>fact('Bia','Presente',{entityId})))
 assert.equal((await submit({lines:[line('Bia')]})).status,422)
})
test('QA.1b referência inexistente não cria falante',async t=>{
 const {submit}=await setup(t,'limiar')
 assert.equal((await submit({lines:[line('Inexistente')]})).status,422)
})

test('QA.1b separado do grupo no mesmo local ainda pode falar',async t=>{
 const {submit}=await setup(t,'dnd',[fact('Guia','Separado',{entityId:'guia',place:'Ponte Cinza',monster:'Guard'})])
 const res=await submit({lines:[line('Guia')]})
 assert.equal(res.status,200,await res.text())
})
test('QA.1b local remoto, ausência e identidade privada',async t=>{
 const {open,play,submit,read,fetch}=await setup(t,'dnd',[
  fact('Forasteira','Presente',{entityId:'publica',place:'Ponte Cinza',trueName:'SIGILO',privateAliases:['SIGILO']}),
  fact('SIGILO','Presente',{entityId:'secreta',hidden:true}),
  fact('Guia','Separado',{entityId:'remoto',place:'Cais'}),
  fact('Arauto','Ausente',{entityId:'fora',place:'Ponte Cinza'})])
 const before=read()
 for(const speaker of ['Guia','Arauto'])assert.equal((await submit({lines:[line(speaker)]})).status,422)
 assert.equal((await submit({lines:[line('Forasteira',{entityId:'secreta'})]})).status,422)
 assert.deepEqual(read(),before)
 const ui=await open()
 await play(ui,{lines:[line('Forasteira')],rapport:[{name:'Fantasma',reason:'erro',friendship:2,romance:0}]})
 assert.equal(read().log[0].turn.rapport.length,0)
 assert.ok(JSON.stringify(read()).includes('SIGILO'))
 assert.doesNotMatch(await (await fetch('/dados')).text(),/SIGILO|secreta/)
 const audit=fs.readFileSync('data/gameplay/locations.jsonl','utf8')
 assert.doesNotMatch(audit,/SIGILO|secreta/)
 assert.match(audit,/unknown-rapport/)
 assert.match(audit,/absent-npc/)
})
test('QA.1b homônimos, referência local, alias, histórico e vínculo',async t=>{
 const {open,play,read,post,submit}=await setup(t,'limiar',[fact('Ari','Presente',{entityId:'outro'})])
 const ui=await open()
 const first=await play(ui,{world:[fact('Ari','Presente',{entityId:'new:1'})],lines:[line('Ari',{entityId:'new:1'})],
  rapport:[{entityId:'new:1',name:'Ari',reason:'Ajuda',friendship:3,romance:0}]})
 const id=first.lines[0].entityId
 assert.equal(people(read()).length,2)
 assert.notEqual(id,'outro')
 assert.notEqual(id,'new:1')
 assert.equal(read().people[0].relations['npc:'+id].friendship,3)
 const before=read(),edited=ui.db()
 edited.log.unshift({i:0,previous:edited.people[0],notes:edited.notes,worldEdit:{kind:'Pessoa',name:'Mira',entityId:id}})
 assert.equal((await post('/dados',edited)).status,200)
 assert.equal((await submit({lines:[line('Ari')]})).status,422)
 const renamed=await open()
 const reply=await play(renamed,{lines:[line('Ari',{entityId:id})]})
 assert.equal(reply.lines[0].speaker,'Mira')
 assert.equal(people(read()).find(p=>p.entityId===id).name,'Mira')
 assert.equal(read().people[0].relations['npc:'+id].friendship,3)
 for(const length of [3,2]){renamed.run('undo()');await until(()=>renamed.db().log.length===length)}
 assert.deepEqual(read(),before)
})
test('QA.1b alias legado e referência inválida por ID',async t=>{
 const {open,play,submit}=await setup(t,'dnd',[fact('Mira','Presente',{entityId:'mira',aliases:['Mestra das Marés']})])
 const turn=await play(await open(),{lines:[line('mestra  das mares')]})
 assert.equal(turn.lines[0].entityId,'mira')
 assert.equal(turn.lines[0].speaker,'Mira')
 assert.equal((await submit({world:[fact('Mira','Presente',{entityId:'inexistente'})]})).status,422)
})
const combat=participants=>({participants,action:'',bonus:'',movement:'',cell:null,done:false,end:false})
test('QA.1b preparo, bestiário privado, iniciativa e Desfazer',async t=>{
 const {read,open,play,submit,post,fetch}=await setup(t)
 let ui=await open()
 const intro=await play(ui,{lines:[line('Luz')],world:[fact('Luz')]})
 const id=intro.world[0].entityId,unit={name:'Luz',entityId:id,enemy:true}
 const before=read()
 const fight={lines:[line('Narrador')],combat:combat([unit])}
 assert.equal((await submit(fight)).status,422)
 assert.deepEqual(read(),before)
 const prep=await play(ui,{lines:[line('Narrador')],world:[fact('Luz','Presente',{entityId:id,monster:'Guard'})]})
 assert.equal(prep.world[0].monster,'Guard')
 assert.ok(!read().board.mode)
 assert.doesNotMatch(await (await fetch('/dados')).text(),/Guard|monster/)
 ui.run('undo()');await until(()=>ui.db().log.length===before.log.length)
 assert.deepEqual(read(),before)
 ui=await open()
 await play(ui,{lines:[line('Narrador')],world:[fact('Luz','Presente',{entityId:id,monster:'Guard'})]})
 const turn=await play(ui,fight)
 assert.equal(turn.combat.participants[0].entityId,id)
 assert.equal(people(read()).length,1)
 ui.run("document.getElementById=()=>({value:'story'});chooseCombat(latest().combat.participants);submit()")
 await until(()=>ui.db().board.setup)
 const rolled=await post('/rolar',{id:randomUUID(),initiative:true,actor:0})
 assert.equal(rolled.status,200)
 assert.equal(read().board.tokens.find(p=>!p.hero).entityId,id)
})
test('QA.1b falha de gravação, reenvio e confirmação de persistência',async t=>{
 const {read,submit,post,fetch,calls}=await setup(t)
 const before=read(),payload={intentId:randomUUID()}
 const intro={lines:[line('Luz')],world:[fact('Luz')]}
 const turn=await (await submit(intro,payload)).json()
 assert.deepEqual(await (await submit(intro,payload)).json(),turn)
 assert.equal(calls(),1)
 const db=await (await fetch('/dados')).json()
 Object.assign(turn,{id:randomUUID(),actor:0,name:'Lia',outside:false,action:'Pergunto o caminho.'})
 db.log.unshift({turn,i:0,previous:db.people[0],notes:db.notes})
 const forged=structuredClone(db)
 forged.log[0].turn.world[0].entityId='forjado'
 assert.equal((await post('/dados',forged)).status,422)
 fs.mkdirSync('campanha.json.tmp')
 try{assert.equal((await post('/dados',db)).status,500)}finally{fs.rmdirSync('campanha.json.tmp')}
 assert.deepEqual(read(),before)
 assert.equal((await post('/dados',db)).status,200)
 assert.equal(people(read()).length,1)
 assert.equal((await submit(intro,payload)).status,409)
 assert.equal(calls(),1)
 const events=fs.readFileSync('data/gameplay/locations.jsonl','utf8').trim().split('\n').map(JSON.parse)
 assert.deepEqual(events.map(e=>e.outcome),['proposed','applied'])
 assert.ok(events.every(e=>e.requestId&&e.intentId===payload.intentId&&e.npcs[0].id===turn.world[0].entityId))
})

test('QA.1b ficha acessória inválida não vira preparação e não libera iniciativa',async t=>{
 const {open,play,read,post}=await setup(t)
 const ui=await open()
 const turn=await play(ui,{lines:[line('Rui')],world:[fact('Rui','Presente',{monster:'Ficha inválida'})]})
 assert.ok(!turn.world[0].monster)
 const id=turn.world[0].entityId
 const base=read()
 const next=ui.db()
 next.log.unshift({i:0,notes:next.notes,previous:next.people[0],previousBoard:next.board})
 next.board={mode:'grid',player:0,round:1,active:0,setup:true,used:{},tokens:[
  {name:'Lia',hero:true,enemy:false,init:0,cell:0},{name:'Rui',entityId:id,enemy:true,init:0,cell:1}]}
 const res=await post('/dados',next)
 assert.equal(res.status,422)
 assert.match(await res.text(),/bestiário/)
 assert.deepEqual(read(),base)
 // A legacy setup can already be on disk. Revalidate before rolling.
 fs.writeFileSync('campanha.json',JSON.stringify(next))
 assert.equal((await post('/rolar',{id:randomUUID(),actor:0,initiative:true})).status,422)
 assert.deepEqual(read(),next)
})
test('QA.1b Acompanha mantém ID durante viagem, acompanhante homônimo fica no local',async t=>{
 const {open,play,read,submit}=await setup(t,'limiar',[
  fact('Rosa','Acompanha',{entityId:'viaja',place:'Ponte Cinza'}),
  fact('Rosa','Separado',{entityId:'fica',place:'Ponte Cinza'}),
  {kind:'Lugar',entityId:'cais',name:'Cais',status:'Conhecido'}])
 const ui=await open()
 const move={type:'arrive',destinationId:'cais',name:'Cais',discover:false,blocked:false,reason:'Percurso completo.',arrivalLine:0}
 const result={movement:move,lines:[{speaker:'Narrador',text:'Você chega ao Cais.'}]}
 await play(ui,result,'Vou ao Cais.')
 assert.equal(world(read()).hereId,'cais')
 assert.equal(people(read()).find(p=>p.entityId==='viaja').placeId,'cais')
 assert.equal(people(read()).find(p=>p.entityId==='fica').place,'Ponte Cinza')
 await play(ui,{lines:[line('Rosa',{entityId:'viaja'})]})
 assert.equal((await submit({lines:[line('Rosa',{entityId:'fica'})]})).status,422)
})
test('QA.1b rejeição material preserva rascunho e estado',async t=>{
 const {open,send,read,calls}=await setup(t,'dnd')
 const ui=await open(),before=read()
 assert.equal(await send(ui,{lines:[line('Sem introdução')]}),false)
 assert.match(ui.alerts[0],/Personagem não identificado/)
 assert.equal(ui.run('sessionStorage.getItem(draftKey())'),'Pergunto o caminho.')
 assert.deepEqual(read(),before)
 assert.equal(calls(),1)
})
