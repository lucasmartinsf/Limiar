const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {randomUUID}=require('node:crypto')
const {startMesa}=require('./support/mesa')
const {campaign,reply}=require('./fixtures/p01')
const {registry}=require('../ai/providers')

test('A campanha persiste a seleção e /jogar usa o modelo e esforço autorizados',async t=>{
 const calls=[]
 const {fetch}=await startMesa(t,req=>{
  calls.push([req.model,req.effort])
  if(req.model==='mock/offline')throw Error('PROVIDER')
  if(req.model==='gamma')return {output:{scene:'Ponte Cinza',mood:'Mistério',lines:[{speaker:'Narrador',text:'A ponte range.'}],memory:'',changes:[],used:[],check:null,world:[],rapport:[],suggestions:[],dndUpdates:[],xpAward:null,combat:null}}
  return reply(req,'damage','dnd')
 })
 const mock=registry.get('mock')
 for(const provider of ['openrouter','local'])t.mock.method(registry.get(provider),'generate',req=>mock.generate(req))
 const db=campaign('dnd')
 db._private='memória sintética'
 db.log.push({message:'Primeiro dia'})
 fs.writeFileSync('campanha.json',JSON.stringify(db))
 async function post(url,body,version){
  return fetch(url,{method:'POST',headers:{'X-Version':version},body:JSON.stringify(body)})
 }
 const opts=await (await fetch('/narrador/opcoes')).json()
 assert.deepEqual(opts.map(o=>o.provider).sort(),['codex','local','mock','openrouter'])
 for(const [provider,model,effort] of [['mock','alpha','default'],['openrouter','mock/beta','low'],['local','gamma','none'],['openrouter','mock/offline','default']]){
  const read=await fetch('/dados'),visible=await read.json(),pref={provider,model,effort}
  const save=await post('/dados',{...visible,narratorPreference:pref},read.headers.get('X-Version'))
  assert.equal(save.status,200)
  const reopened=await fetch('/dados'),stored=await reopened.json()
  assert.deepEqual(stored.narratorPreference,pref)
  assert.deepEqual(stored.log,db.log)
  assert.equal(JSON.parse(fs.readFileSync('campanha.json'))._private,db._private)
  const count=calls.length
  const turn=await post('/jogar',{index:0,action:'Examino a ponte',provider:'codex',intentId:randomUUID()},reopened.headers.get('X-Version'))
  assert.equal(calls.length,count+1)
  assert.deepEqual(calls.at(-1),[model,effort])
  if(model==='mock/offline'){assert.equal(turn.status,502);assert.match(await turn.text(),/indisponível/)}
  else{assert.equal(turn.status,200);const {metrics}=await turn.json();assert.equal(metrics.model,model);assert.equal(metrics.provider,provider)}
 }
 const read=await fetch('/dados'),visible=await read.json(),version=read.headers.get('X-Version')
 for(const pref of [{provider:'openrouter',model:'openrouter/auto',effort:'default'},{provider:'mock',model:'alpha',effort:'high'},{...visible.narratorPreference,key:'segredo'}]){
  assert.equal((await post('/dados',{...visible,narratorPreference:pref},version)).status,422)
 }
 assert.equal((await fetch('/dados')).headers.get('X-Version'),version)
 delete visible.narratorPreference
 assert.equal((await post('/dados',visible,version)).status,200)
 assert.equal((await (await fetch('/dados')).json()).narratorPreference,undefined)
})
