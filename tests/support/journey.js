const assert=require('node:assert/strict')
const fs=require('node:fs')
const {randomUUID}=require('node:crypto')
const {startMesa,client}=require('./mesa')

async function journey(t){
 let result
 const prompts=[],dialogs=[],requests=[]
 const {fetch}=await startMesa(t,req=>{
  prompts.push(req.prompt)
  return {output:{...req.fixture,movement:null,...structuredClone(result)}}
 })
 fs.mkdirSync('campanhas',{recursive:true})
 // Catálogo de teste para /opcoes. Não há campanha pré-montada.
 const source='XPHB'
 fs.writeFileSync('biblioteca/data/class/class-fighter.json',JSON.stringify({
  class:[{source,name:'Fighter',hd:{faces:10},proficiency:['str','con'],classFeatures:[],startingEquipment:{defaultData:[{a:[]}]}}],
  classFeature:[],subclassFeature:[],subclass:[],
  race:[{source,name:'Human'}],background:[{source,name:'Soldier',skillProficiencies:[{athletics:true}],feats:[{alert:true}],toolProficiencies:[{dice:true}],startingEquipment:[{a:[]}]}]
 }))
 const portal=await client(fetch,undefined,null)
 // Simula apenas o formulário preenchido. createHero, buildDnd e POST rodam na interface.
 portal.run(`
  for(const [id,value] of Object.entries({heroName:'Lia',profession:'Fighter',ancestry:'Human',originChoice:'Soldier',
    campaignTitle:'Fronteira',classPack:'a',originPack:'a',backstory:'',heroSize:'M',heroHeight:'',heroWeight:'',appearancePC:''}))globalThis[id]={value}
  document.getElementById=id=>globalThis[id]
  choices={querySelectorAll:()=>[]}
  startForge=()=>{forge={mode:'array',bases:{array:[15,14,13,12,10,8]},bonus:{},groups:[],fixed:[]}}
 `)
 await portal.run('createHero(true)')
 await portal.run('submit()')
 assert.deepEqual(portal.alerts,[])
 const query=portal.run('location.href.slice(1)')
 const read=()=>JSON.parse(fs.readFileSync('campanhas/'+query.slice(3)+'.json'))
 const open=()=>client((url,opts)=>{
  if(url==='/jogar'+query)requests.push(JSON.parse(opts.body))
  return fetch(url,opts)
 },msg=>{dialogs.push(msg);return msg.startsWith('Confirmar entrega')},query)
 const play=async(ui,answer,text)=>{
  result=answer
  await ui.run(text?'actionText.value='+JSON.stringify(text)+';sendTurn()':'chooseReply(latest().suggestions[0])')
  assert.deepEqual(ui.alerts,[])
  return read().log[0].turn
 }
 const audit=()=>fs.readFileSync('data/gameplay/locations.jsonl','utf8').trim().split('\n').map(JSON.parse)
 const post=async(answer,body)=>{
  result=answer
  return fetch('/jogar'+query,{method:'POST',headers:{'X-Version':(await fetch('/dados'+query)).headers.get('X-Version')},
   body:JSON.stringify({index:0,...body,intentId:randomUUID()})})
 }
 return {read,open,play,audit,post,requests,dialogs,prompts,fetch,query}
}

module.exports=journey
