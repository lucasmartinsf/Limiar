const fs=require('node:fs'),test=require('node:test'),assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {startMesa,client,until}=require('./support/mesa')
const {campaign}=require('./fixtures/p01')
function plan(action,done=true,more={}){
 return {participants:[],action,bonus:'',movement:'',cell:null,done,end:false,...more}
}
test('P0.4c · encontro com vários NPCs, interrupção e recuperação por HTTP',async t=>{
 let phase,calls,mode
 const api=await startMesa(t,req=>{
  calls++
  const turn=structuredClone(req.fixture)
  switch(phase){
   case 'partial':
    turn.combat=plan('',false,{movement:'5 pés',cell:mode==='grid'?1:null})
    phase='failed';break
   case 'failed':throw Error('Falha sintética')
   case 'illegal':turn.combat=plan('Defesa',true,{bonus:'Magia inexistente'});break
   case 'attack':
    turn.combat={weapon:'Blade',target:'Lia',distance:mode==='story'?5:null,bonus:'Desengajar',movement:'5 pés',cell:mode==='grid'?2:null}
    phase='last';break
   case 'last':turn.combat=plan('Observar');break
   case 'end':turn.combat=plan('Aguardar',true,{end:true});break
  }
  return {output:turn}
 })
 const book=(f,v)=>fs.writeFileSync('biblioteca/data/'+f+'.json',JSON.stringify(v))
 book('items-base',{baseitem:[{name:'Blade',source:'XPHB',type:'M|XPHB',weaponCategory:'simple',dmg1:'1d4',dmgType:'S'}]})
 book('class/class-rogue',{class:[{name:'Rogue',source:'XPHB',startingProficiencies:{weapons:['simple']}}],classFeature:[],subclassFeature:[],subclass:[]})
 for(mode of ['grid','story'])await t.test(mode,async()=>{
  phase='partial';calls=0
  const start=campaign('dnd')
  start.people[0].dnd.speed=30;start.people[0].dnd.ac=15;start.people[0].hp=50
  for(const name of ['Nina','Ivo','Sol'])start.people.push({...structuredClone(start.people[0]),name,role:'Rogue',level:'2',items:'Blade',stats:[['Força',14]],equipment:{'Mão principal':'Blade'}})
  start.board={mode,player:0,round:1,active:0,setup:false,used:{},tokens:start.people.map((p,i)=>({name:p.name,hero:i===0,cell:[3,0,10,11][i],init:20-i}))}
  fs.writeFileSync('campanha.json',JSON.stringify(start))
  let repeated=0
  const fetch=async(path,opts)=>{
   if(path==='/encontro'&&JSON.parse(opts.body).beforeAttack){
    const [r,duplicate]=await Promise.all([api.fetch(path,opts),api.fetch(path,opts)])
    assert.equal(duplicate.status,200)
    assert.deepEqual(await duplicate.json(),await r.clone().json())
    repeated++;return r
   }
   return api.fetch(path,opts)
  }
  const saved=await fetch('/dados')
  const damage=await fetch('/dano',{method:'POST',headers:{'X-Version':saved.headers.get('X-Version')},body:JSON.stringify({command:{id:randomUUID(),target:'actor:2',amount:100,source:'manual'}})})
  assert.equal(damage.status,200)
  let ui=await client(fetch)
  await ui.run('advance()')
  assert.equal(calls,2)
  assert.equal(ui.alerts.length,1)
  const paused=ui.db()
  assert.equal(paused.board.active,1)
  assert.equal(paused.board.used.feet,5)
  assert.equal(paused.board.used.parts,1)
  assert.ok(!paused.board.used.action)
  phase='illegal'
  ui=await client(fetch)
  await ui.run('runNPC()')
  assert.match(ui.alerts[0],/bônus/)
  assert.deepEqual(ui.db(),paused)
  const v=ui.run('version')
  const invalid={id:randomUUID(),actor:0,active:1,round:1,type:'attack',target:0,weapon:'Ausente',distance:mode==='grid'?null:5,
   beforeAttack:{bonus:'Desengajar',movement:'5 pés',cell:mode==='grid'?2:null}}
  const rejected=await api.fetch('/encontro',{method:'POST',headers:{'X-Version':v},body:JSON.stringify(invalid)})
  assert.equal(rejected.status,422)
  assert.deepEqual((await client(fetch)).db(),paused)
  phase='attack'
  ui=await client(fetch)
  await Promise.all([ui.run('runNPC()'),ui.run('runNPC()')])
  assert.deepEqual(ui.alerts,[])
  assert.equal(calls,5)
  assert.equal(repeated,1)
  const done=ui.db()
  assert.equal(done.board.round,2)
  assert.equal(done.board.active,0)
  assert.equal(done.log[1].encounter.type,'skip')
  const hit=done.log[2].attack
  assert.equal(hit.economy.feet,10)
  assert.equal(hit.economy.bonus,'Desengajar')
  assert.equal(hit.attacker,'Nina')
  assert.equal(done.people[2].hp,0)
  assert.deepEqual((await client(fetch)).db(),done)
  phase='end'
  await ui.run('advance()')
  assert.equal(calls,6)
  assert.equal(ui.db().board.mode,undefined)
  // Undo end proposal and player advance, then the last NPC, skip and attack.
  for(let i=0;i<5;i++){
   const length=ui.db().log.length
   ui.run('undo()')
   await until(()=>ui.db().log.length===length-1)
  }
  assert.deepEqual((await client(fetch)).db(),paused)
 })
})
test('sequência longa pausa e retoma no próximo NPC sem chamadas repetidas',async t=>{
 let calls=0
 const {fetch}=await startMesa(t,req=>{
  calls++
  const turn=structuredClone(req.fixture);turn.combat=plan('Vigia a porta')
  return {output:turn}
 })
 const db=campaign('limiar')
 db.board={mode:'story',player:0,active:1,round:1,used:{},tokens:Array.from({length:15},(_,i)=>({name:i?'NPC '+i:'Lia',hero:!i,cell:i,hp:0}))}
 fs.writeFileSync('campanha.json',JSON.stringify(db))
 let ui=await client(fetch)
 await ui.run('runNPC()')
 assert.equal(calls,12)
 assert.match(ui.alerts[0],/pausada/)
 assert.equal(ui.db().board.active,13)
 ui=await client(fetch)
 await ui.run('runNPC()')
 assert.equal(calls,14)
 assert.equal(ui.db().board.active,0)
 assert.equal(ui.db().board.round,2)
})

test('incapacitação explícita e limite de passos parciais',()=>{
 const {cannotAct,resolveCombat}=require('../combate')
 const db=campaign('dnd')
 const b={mode:'story',active:0,round:1,used:{},tokens:[{name:'Lia',hero:false}]}
 db.people[0].conditions='Atordoada'
 assert.ok(cannotAct(db,b.tokens[0]))
 assert.throws(()=>resolveCombat(b,{combat:plan('Defesa')},db),/condições/)
 db.people[0].conditions='Não está atordoada'
 assert.ok(!cannotAct(db,b.tokens[0]))
 resolveCombat(b,{combat:plan('Defesa',false)},db)
 resolveCombat(b,{combat:plan('',false,{movement:'5 pés'})},db)
 const before=structuredClone(b)
 assert.throws(()=>resolveCombat(b,{combat:plan('',false,{movement:'5 pés'})},db),/Conclua/)
 assert.deepEqual(b,before)
 resolveCombat(b,{combat:plan('')},db)
 assert.equal(b.round,2)
})
