const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),{randomUUID}=require('node:crypto')
const {startMesa}=require('./support/mesa')
const {campaign}=require('./fixtures/p01')
const {checkBonus}=require('../modificadores')
const {resolveDice}=require('../rolagens')

test('vantagem e desvantagem selecionam extremos antes de somar o modificador',()=>{
 for(const [mode,raw] of [['Vantagem',17],['Desvantagem',3]]){
  const faces=[3,17],roll=resolveDice(1,20,mode,-2,'ficha',()=>faces.shift())
  assert.deepEqual(roll.dice,[3,17])
  assert.equal(roll.raw,raw)
  assert.equal(roll.total,raw-2)
 }
})
test('ficha D&D combina atributo, proficiência, especialização, ordem e Alert',()=>{
 const p=campaign('dnd').people[0]
 Object.assign(p,{level:'5',role:'Bard',creation:{features:{order:['Magician']}}})
 Object.assign(p.dnd,{trained:'stealth',expert:'acrobatics',saves:'dex',feat:'Alert'})
 for(const [kind,key,expected] of [['ability','dex',2],['skill','stealth',5],['skill','acrobatics',8],['save','dex',5],['initiative','',5],['skill','arcana',2]])
  assert.equal(checkBonus(p,kind,key),expected)
 assert.equal(checkBonus(p,'attack','custom',7),7)
})
test('HTTP · teste salvo, replay, versão, iniciativa e origem do modificador',async t=>{
 const {fetch}=await startMesa(t,()=>assert.fail('Rolagem não usa IA'))
 const post=(path,body,v)=>fetch(path,{method:'POST',headers:{'X-Version':v},body:JSON.stringify(body)})
 for(const system of ['dnd','limiar']){
  const state=campaign(system),id=randomUUID()
  state.log=[{turn:{actor:0,id,check:{kind:'ability',key:'dex',mode:'Desvantagem',bonus:17,dc:12}}}]
  fs.writeFileSync('campanha.json',JSON.stringify(state))
  const v=(await fetch('/dados')).headers.get('X-Version'),intent={id,actor:0,checkId:id}
  assert.equal((await post('/rolar',{...intent,total:20},v)).status,422)
  assert.equal((await post('/rolar',intent,'antiga')).status,409)
  const responses=await Promise.all([post('/rolar',intent,v),post('/rolar',intent,v)])
  const saved=await responses[0].json()
  assert.deepEqual(await responses[1].json(),saved)
  const roll=saved.log[0].roll
  assert.equal(saved.log.length,2)
  assert.equal(roll.raw,Math.min(...roll.dice))
  assert.equal(roll.bonus,system==='dnd'?2:17)
  assert.equal(roll.source,system==='dnd'?'ficha':'proposta-ia')
  assert.deepEqual(await (await fetch('/dados')).json(),saved)
  saved.log[0].roll.total++
  assert.equal((await post('/dados',saved,responses[0].headers.get('X-Version'))).status,422)
 }
 const state=campaign('dnd')
 state.board.tokens=[{name:'Lia'},{name:'Guarda'}]
 state.people[0].dnd.feat='Alert'
 fs.writeFileSync('campanha.json',JSON.stringify(state))
 const v=(await fetch('/dados')).headers.get('X-Version')
 const r=await post('/rolar',{id:randomUUID(),actor:0,initiative:true},v)
 const saved=await r.json()
 assert.deepEqual(saved.log[0].initiative.map(x=>x.roll.bonus),[4,0])
 for(const {name,roll} of saved.log[0].initiative)assert.equal(saved.board.tokens.find(t=>t.name===name).init,roll.total)
})
