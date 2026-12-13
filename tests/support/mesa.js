const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),vm=require('node:vm')
const {randomUUID,webcrypto}=require('node:crypto')
const root=path.resolve(__dirname,'../..')
const source=f=>fs.readFileSync(path.join(root,f),'utf8')
const server=require('../../mesa')
const {registry}=require('../../ai/providers')

function library(dir){
 const base=path.join(dir,'biblioteca','data')
 for(const name of ['class','book','adventure','generated','spells','bestiary'])fs.mkdirSync(path.join(base,name),{recursive:true})
 fs.mkdirSync(path.join(dir,'mapas'))
 const files={'adventure/adventure-hotb':{adventureData:[{data:[]}]},'generated/gendata-spell-source-lookup':{xphb:{}},'items-base':{baseitem:[]},'spells/spells-xphb':{spell:[]},feats:{feat:[]},optionalfeatures:{optionalfeature:[]},'bestiary/bestiary-xmm':{monster:[]}}
 for(const book of ['xphb','xdmg','xmm'])files['book/book-'+book]={bookData:[{data:[]}]}
 for(const [name,value] of Object.entries(files))fs.writeFileSync(path.join(base,name+'.json'),JSON.stringify(value))
}

function transport(socketPath){
 const host='127.0.0.1:47831'
 return (url,opts={})=>new Promise((resolve,reject)=>{
  const req=http.request({socketPath,path:url,method:opts.method||'GET',agent:false,headers:{host,origin:'http://'+host,...opts.headers}},async res=>{
   const chunks=[]
   for await(const chunk of res)chunks.push(chunk)
   resolve(new Response(Buffer.concat(chunks),{status:res.statusCode,headers:res.headers}))
  })
  req.on('error',reject).end(opts.body)
 })
}

async function client(fetch,confirm=()=>true,search=''){
 const alerts=[],noop=()=>{},storage=new Map()
 const ctx=vm.createContext({fetch,confirm,location:{search},window:{},crypto:webcrypto,structuredClone,AbortController,
  document:{body:{append:noop},getElementById:()=>null,createElement:()=>({firstChild:{},querySelector:()=>({}),remove:noop})},
  localStorage:{getItem:()=>null},sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  alert:m=>alerts.push(m),app:{},editor:{},modal:{close(){this.open=false}},actionText:{value:'Examino o piso.'},
  damageValue:{value:'7'},diceTray:{children:[]},verdict:{},performance,matchMedia:()=>({matches:true}),
  setInterval,clearInterval,setTimeout:f=>setImmediate(f),requestAnimationFrame:f=>f(0)})
 const run=code=>vm.runInContext(code,ctx)
 for(const m of source('index.html').matchAll(/<script(?: src="\/([^"]+)")?>([\s\S]*?)<\/script>/g)){
  run(m[1]?source(m[1]):m[2].split('boot().catch')[0])
 }
 // Only presentation is replaced. Rules, submit handlers, HTTP calls and saves run unchanged.
 run("render=()=>{c=db.people[index]};cue=()=>{};show=(_,fn)=>{modal.open=true;globalThis.submit=fn};page=6")
 if(search!==null)await run('init()')
 return {run,alerts,db:()=>JSON.parse(run('JSON.stringify(db)'))}
}
async function until(check){
 for(let i=0;i<300;i++){if(await check())return;await new Promise(r=>setTimeout(r,5))}
 assert.fail('Tempo esgotado esperando a operação assíncrona')
}

async function startMesa(t,respond){
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'limiar-p01-'))
 const socketPath=process.platform==='win32'?'\\\\.\\pipe\\limiar-'+randomUUID():path.join(dir,'mesa.sock')
 const cwd=process.cwd(),old=process.env.LIMIAR_AI_ROUTES
 const mock=registry.get('mock'),previous=mock.reply
 t.after(async()=>{
  mock.reply=previous
  if(old===undefined)delete process.env.LIMIAR_AI_ROUTES;else process.env.LIMIAR_AI_ROUTES=old
  await new Promise(r=>server.close(r))
  process.chdir(cwd)
  fs.rmSync(dir,{recursive:true,force:true})
 })
 library(dir)
 for(const name of ['turno.json','direcao.json'])fs.copyFileSync(path.join(root,name),path.join(dir,name))
 process.chdir(dir)
 process.env.LIMIAR_AI_ROUTES='{"narrator":{"provider":"mock"}}'
 mock.reply=respond
 await new Promise(r=>server.listen(socketPath,r))
 const fetch=transport(socketPath)
 return {fetch,dir}
}
module.exports={client,until,startMesa}
