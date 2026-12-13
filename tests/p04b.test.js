const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {randomUUID}=require('node:crypto')
const {startMesa,client,until}=require('./support/mesa')
const {campaign}=require('./fixtures/p01')
const {attack}=require('../ataque')
const sword={name:'Blade',source:'XPHB',type:'M|XPHB',weaponCategory:'martial',dmg1:'1d8',dmgType:'S'}
const guard={name:'Guard',type:'humanoid',source:'XMM',ac:[14],hp:{average:16},action:[{name:'Cut',entries:['{@atkr m} {@hit 3}, reach 5 ft. {@h}4 ({@damage 1d6 + 1}) Slashing damage.']}]}
const fighter={name:'Fighter',source:'XPHB',startingProficiencies:{weapons:['martial']}}
const books={classes:[fighter],weapons:[sword],monsters:new Map([['guard',guard]])}
function setup(){
 const db=campaign('dnd'),hero=db.people[0]
 Object.assign(hero,{role:'Fighter',stats:[['Força',16]],items:'Blade',equipment:{'Mão principal':'Blade'}})
 hero.dnd.ac=14
 db.board={player:0,active:0,round:1,mode:'grid',used:{},tokens:[{name:'Lia',hero:true,cell:0},{name:'Guard',cell:1}]}
 return db
}
const intent=()=>({id:randomUUID(),actor:0,active:0,round:1,type:'attack',target:1,weapon:'Blade',distance:null})
test('ataque básico · faces naturais, crítico, absorção e defesas',()=>{
 for(const [d20,flags,outcome,amount] of [[1,{},'erro',null],[8,{},'erro',null],[9,{},'acerto',7],[20,{},'crítico',11],[20,{resist:['slashing']},'crítico',5],[9,{immune:['slashing']},'acerto',0],[9,{vulnerable:['slashing']},'acerto',14]]){
  const db=setup(),b=db.board,faces=[d20,4,4]
  const catalog={...books,monsters:new Map([['guard',{...guard,...flags}]])}
  const {receipt}=attack(db,b,intent(),catalog,()=>faces.shift())
  assert.equal(receipt.outcome,outcome)
  assert.equal(receipt.roll.bonus,5)
  assert.equal(b.used.action,'Ataque · Blade')
  if(amount===null)assert.equal(receipt.damage,undefined)
  else{
   assert.equal(receipt.damage.amount,amount)
   assert.equal(b.tokens[1].hp,16-amount)
   assert.equal(receipt.damage.roll.dice.length,d20===20?2:1)
  }
 }
 const db=setup(),b=db.board,faces=[20,4,4]
 b.active=1
 const hit=attack(db,b,{...intent(),target:0,weapon:'Cut'},books,()=>faces.shift())
 assert.equal(hit.receipt.damage.absorbed,4)
 assert.equal(db.people[0].hp,4)
 assert.equal(db.people[0].dnd.temp,0)
 assert.equal(hit.previous.hp,9)
 assert.equal(b.round,2)
})
test('HTTP · ataque atômico, recuperação, reenvio e Desfazer',async t=>{
 let narration=false,calls=0
 const {fetch}=await startMesa(t,req=>{
  assert.ok(narration)
  calls++
  const turn=structuredClone(req.fixture)
  turn.lines=[{speaker:'Narrador',text:'Resultado inventado pelo modelo.'}]
  turn.combat={weapon:'Bow',target:'Aliada',distance:null}
  return {output:turn}
 })
 function book(name,content){fs.writeFileSync('biblioteca/data/'+name+'.json',JSON.stringify(content))}
 const bow={...sword,name:'Bow',type:'R|XPHB',ammoType:'arrow|xphb',range:'80/320',dmgType:'P'}
 book('items-base',{baseitem:[sword,bow]})
 book('bestiary/bestiary-xmm',{monster:[guard]})
 book('class/class-fighter',{class:[fighter],classFeature:[],subclassFeature:[],subclass:[]})
 const start=setup(),file='campanha.json'
 fs.writeFileSync(file,JSON.stringify(start))
 const version=async()=>(await fetch('/dados')).headers.get('X-Version')
 const base=await version(),cmd=intent()
 const post=(body,v)=>fetch('/encontro',{method:'POST',headers:{'X-Version':v},body:JSON.stringify(body)})
 for(const [over,status] of [[{active:1},409],[{target:0},422],[{target:9},422],[{weapon:'Nada'},422],[{distance:5},422],[{total:20},422]]){
  assert.equal((await post({...cmd,...over},base)).status,status)
  assert.deepEqual(JSON.parse(fs.readFileSync(file)),start)
 }
 fs.mkdirSync(file+'.tmp')
 try{assert.equal((await post(cmd,base)).status,500);assert.equal(await version(),base)}
 finally{fs.rmdirSync(file+'.tmp')}
 const [a,b]=await Promise.all([post(cmd,base),post(cmd,base)])
 assert.equal(a.status,200);assert.equal(b.status,200)
 const saved=await a.json()
 assert.deepEqual(await b.json(),saved)
 assert.equal(saved.log.length,1)
 assert.equal(saved.log[0].attack.target,'Guard')
 assert.deepEqual((await client(fetch)).db(),saved)
 assert.equal((await post({...cmd,id:randomUUID()},await version())).status,422)
 assert.equal((await post({...cmd,target:0},await version())).status,409)
 const ui=await client(fetch)
 ui.run('undo()')
 await until(()=>ui.db().log.length===0)
 assert.deepEqual((await client(fetch)).db(),start)
 assert.equal((await post(cmd,await version())).status,409)
 // Chat dispatches the same command. Ammo and target sheet are one reversible operation.
 const ranged=setup(),attacker=ranged.people[0]
 attacker.stats.push(['Destreza',16])
 attacker.items='Bow, Arrow'
 attacker.equipment={'À distância':'Bow','Munição':'Arrow'}
 ranged.people.push({...structuredClone(attacker),name:'Aliada'})
 Object.assign(ranged.board.tokens[1],{name:'Aliada',cell:7})
 fs.writeFileSync(file,JSON.stringify(ranged))
 narration=true
 const chat=await client(fetch)
 await chat.run('sendTurn()')
 assert.deepEqual(chat.alerts,[])
 assert.equal(calls,1)
 const done=chat.db(),row=done.log[0]
 assert.equal(done.log.length,1)
 assert.equal(done.people[0].items,'Bow')
 assert.deepEqual(row.attack.ammunition,{item:'Arrow',remaining:0})
 assert.equal(row.attack.target,'Aliada')
 assert.equal(row.attackSecond.i,0)
 assert.ok(!JSON.stringify(done).includes('Resultado inventado'))
 assert.deepEqual((await client(fetch)).db(),done)
 chat.run('undo()')
 await until(()=>chat.db().log.length===0)
 assert.deepEqual((await client(fetch)).db(),ranged)
})
test('alcance e casos indeterminados não consomem ação',()=>{
 for(const change of [db=>db.system='limiar',db=>db.board.tokens[1].cell=95,db=>db.people[0].items='',db=>db.board.mode='story']){
  const db=setup()
  change(db)
  const before=structuredClone(db)
  assert.throws(()=>attack(db,db.board,intent(),books,()=>assert.fail()))
  assert.deepEqual(db,before)
 }
 const db=setup();db.board.mode='story'
 assert.equal(attack(db,db.board,{...intent(),distance:5},books,()=>1).receipt.outcome,'erro')
})
