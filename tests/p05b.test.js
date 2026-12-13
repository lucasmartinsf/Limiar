const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {randomUUID}=require('node:crypto')
const {startMesa,client}=require('./support/mesa')
const {campaign,reply}=require('./fixtures/p01')
function configure(t,limits,routes){
 for(const [key,value] of Object.entries({LIMIAR_GAMEPLAY_LIMITS:limits,LIMIAR_AI_ROUTES:routes})){
  const old=process.env[key]
  if(value===undefined)delete process.env[key];else process.env[key]=JSON.stringify(value)
  t.after(()=>{if(old===undefined)delete process.env[key];else process.env[key]=old})
 }
}
const usage=()=>fs.readFileSync('data/gameplay/attempts.jsonl','utf8').trim().split('\n').map(JSON.parse)
test('P0.5b · duas abas e reenvio usam uma geração e um dano',async t=>{
 let calls=0,release,started
 const waiting=new Promise(r=>release=r),ready=new Promise(r=>started=r)
 const {fetch}=await startMesa(t,async req=>{calls++;started();await waiting;return reply(req,'damage','dnd')})
 fs.writeFileSync('campanha.json',JSON.stringify(campaign('dnd')))
 const version=(await fetch('/dados')).headers.get('X-Version'),id=randomUUID(),payload={action:'Examino a ponte',intentId:id,index:0}
 const post=(path,data)=>fetch(path,{method:'POST',headers:{'X-Version':version},body:JSON.stringify(data)})
 const a=post('/jogar',payload);await ready
 const b=post('/jogar',payload);release()
 const first=await (await a).json()
 assert.deepEqual(await (await b).json(),first)
 assert.deepEqual(await (await post('/jogar',payload)).json(),first)
 assert.equal(first.metrics.cost,0);assert.equal(calls,1)
 assert.equal((await post('/jogar',{...payload,action:'Outra intenção'})).status,409)
 const row={...first,id:first.authority.damage.id,actor:0,outside:false}
 row.authority.approved=true
 const db=await (await fetch('/dados')).json()
 const command={command:row.authority.damage,turn:row,person:db.people[0],board:db.board}
 assert.equal((await post('/dano',command)).status,200)
 assert.equal((await post('/dano',command)).status,200)
 const stored=await (await fetch('/dados')).json()
 assert.equal(stored.people[0].hp,6);assert.equal(stored.log.length,1)
 assert.equal(usage().length,1)
})
test('P0.5b · falha reutilizada e retries/fallback debitados antes de cada envio',async t=>{
 let calls=0
 const {fetch}=await startMesa(t,()=>{calls++;throw Error('offline')})
 const routes={narrator:{provider:'mock',model:'a',retries:1,fallback:[{provider:'mock',model:'b',retries:1}]}}
 configure(t,undefined,routes)
 fs.writeFileSync('campanha.json',JSON.stringify(campaign('dnd')))
 const version=(await fetch('/dados')).headers.get('X-Version')
 const post=id=>fetch('/jogar',{method:'POST',headers:{'X-Version':version},body:JSON.stringify({action:'Espero',index:0,intentId:id})})
 const id=randomUUID()
 assert.equal((await post(id)).status,502);assert.equal((await post(id)).status,502);assert.equal(calls,1)
 process.env.LIMIAR_GAMEPLAY_LIMITS='{"action":3}'
 assert.equal((await post(randomUUID())).status,429)
 assert.equal(calls,4);assert.deepEqual(usage().map(a=>a.model),['a','a','a','b'])
 assert.ok(usage().every(a=>a.status==='PROVIDER'&&a.cost===0&&a.usage===null&&Number.isFinite(a.ms)))
})
test('P0.5b · sequência pausa no orçamento do servidor e retoma por decisão do jogador',async t=>{
 let calls=0
 const {fetch}=await startMesa(t,req=>{calls++;return {output:{...req.fixture,combat:{participants:[],action:'Observa',bonus:'',movement:'',cell:null,done:true,end:false}}}})
 configure(t,{sequence:1},{narrator:{provider:'mock'}})
 const db=campaign('limiar')
 db.board={mode:'story',player:0,active:1,round:1,used:{},tokens:['Lia','Nina','Ivo'].map((name,i)=>({name,hero:!i,cell:i}))}
 fs.writeFileSync('campanha.json',JSON.stringify(db))
 const ui=await client(fetch);await ui.run('runNPC(false)')
 assert.equal(calls,1);assert.equal(ui.db().board.active,2);assert.match(ui.alerts[0],/limite/i)
 await ui.run('runNPC(false)');assert.equal(calls,1)
 await ui.run('runNPC()');assert.equal(calls,2);assert.equal(ui.db().board.active,0)
})

test('P0.5b · turno parcial mantém o limite até a retomada explícita',async t=>{
 let calls=0
 const {fetch}=await startMesa(t,req=>{
  calls++
  return {output:{...req.fixture,combat:{participants:[],action:calls===1?'Vigia':'',bonus:'',movement:'',cell:null,done:calls!==1,end:false}}}
 })
 configure(t,{npcTurn:1,sequence:8},{narrator:{provider:'mock'}})
 const db=campaign('limiar')
 db.board={mode:'story',player:0,active:1,round:1,used:{},tokens:['Lia','Nina'].map((name,i)=>({name,hero:!i,cell:i}))}
 fs.writeFileSync('campanha.json',JSON.stringify(db))
 const ui=await client(fetch);await ui.run('runNPC(false)')
 assert.equal(calls,1);assert.equal(ui.db().board.used.action,'Vigia')
 assert.match(ui.alerts[0],/limite/i)
 await ui.run('runNPC()');assert.equal(calls,2);assert.equal(ui.db().board.active,0)
})

test('P0.5b · custo conhecido na resposta final não apaga custo desconhecido da tentativa anterior',async()=>{
 const {Registry,gateway}=require('../ai/gateway')
 const registry=new Registry()
 const caps={text:true}
 registry.register('first',{capabilities:caps,model:()=>'modelo',generate:async()=>{throw Error('offline')}})
 registry.register('second',{capabilities:caps,model:()=>'modelo',generate:async()=>({output:'ok',cost:0.007,usage:{output_tokens:1}})})
 const generate=gateway(registry,{narrator:{provider:'first',fallback:[{provider:'second'}]}})
 const {metrics}=await generate({task:'narrator',prepare:()=>({prompt:'teste'})})
 assert.deepEqual(metrics.attempts.map(a=>a.cost),[null,0.007])
 assert.equal(metrics.cost,null)
})
