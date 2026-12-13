const {createHash,randomUUID}=require('node:crypto')
const {gateway,usageOf}=require('./gateway')
const {registry}=require('./providers')
const {quote,estimate}=require('./router-budget')
const {models,endpoints}=require('./openrouter')
const {scenarios,snapshot,fixture}=require('./scenarios')
const diagnose=require('./ollama-diagnostics')
const history=require('./history')
const providers=['mock','local','codex','openrouter']
class LabError extends Error{}
function ensure(ok,message='Pedido inválido.'){
 if(!ok)throw new LabError(message)
}

async function plan(input,signal,preview=false){
 const {scenario,targets,variant,limit,context,budget,confirm,repetitions=1}=input
 ensure(Number.isInteger(repetitions)&&repetitions>=1&&repetitions<=10,'Repetições deve ser um inteiro de 1 a 10.')
 const s=scenarios.find(x=>x[0]===scenario)
 ensure(confirm===true&&s&&['full','short','both'].includes(variant))
 ensure(Number.isInteger(limit)&&limit>=64&&limit<=4096&&Number.isInteger(context)&&context>=512&&context<=32768)
 ensure(Number.isFinite(budget)&&budget>=0&&Array.isArray(targets)&&targets.length>0&&targets.length<=6)
 const contract=input.contract??'legacy'
 ensure(['legacy','engine','both'].includes(contract),'Contrato inválido.')
 const contracts=contract==='both'?['legacy','engine']:[contract]
 const snapshots=(variant==='both'?['short','full']:[variant]).flatMap(v=>contracts.map(c=>snapshot(s,v,c)))
 const seen=new Set(),jobs=[]
 const catalogs=new Map(),incompatible=[]
 let total=0
 for(const target of targets){
  const {provider,model}=target
  const effort=target.effort??input.effort??'default'
  ensure(['default','none','low','medium','high'].includes(effort),'Esforço inválido.')
  ensure(providers.includes(provider)&&typeof model==='string'&&/^[a-z0-9][\w.:/-]{0,149}$/i.test(model))
  ensure(!seen.has([provider,model,target.endpointTag??'',provider==='mock'?'default':effort].join('|')),'Modelo e esforço repetidos.')
  seen.add([provider,model,target.endpointTag??'',provider==='mock'?'default':effort].join('|'))
  ensure(provider!=='local'||!/cloud|https?:/i.test(model),'Use um modelo local.')
  let pricing,reserve=0
  if(provider==='openrouter'){
   ensure(process.env.LIMIAR_OPENROUTER_KEY,'Configure LIMIAR_OPENROUTER_KEY no servidor.')
   if(!/^[a-z0-9_.-]+\/[a-z0-9_.:-]+$/i.test(model)||model.startsWith('openrouter/')||model.includes(':online')){
    incompatible.push({target,reason:'Roteamento dinâmico ou busca online'})
    continue
   }
   if(!catalogs.has(model))catalogs.set(model,await endpoints(model,signal))
   pricing=quote(catalogs.get(model),limit,effort,target.endpointTag)
   if(!pricing){
    incompatible.push({target,reason:(target.endpointTag?target.endpointTag+' · ':'')+'Sem endpoint isolável com tarifas conhecidas, contexto e parâmetros compatíveis'})
    continue
   }
   reserve=pricing.reserve
  }
  for(const source of snapshots){
   total+=reserve*repetitions
   for(let repetition=1;repetition<=repetitions;repetition++)
    jobs.push({provider,model,effort,pricing,reserve,source,repetition,repetitions})
  }
 }
 const maximum=Number(process.env.LIMIAR_LAB_MAX_USD??1)
 if(preview)return {total,incompatible,maximum,requests:jobs.length,quotes:jobs.filter(j=>j.pricing).map(j=>({model:j.model,tag:j.pricing.tag,breakdown:j.pricing.breakdown}))}
 ensure(!incompatible.length,'Modelo incompatível: '+incompatible.map(x=>x.target.model).join(', '))
 ensure(Number.isFinite(maximum)&&total<=Math.min(budget,maximum),
  'Lote bloqueado. Reserva conservadora de US$ '+total.toFixed(6)+' excede o orçamento ou teto do servidor.')
 return {jobs,s,total}
}

function validation(trace,status){
 if(status==='OK')return 'Válido'
 if(trace.raw===undefined)return status
 if(trace.finish==='length')return 'Resposta truncada'
 if(!trace.raw.trim())return 'Resposta vazia'
 try{JSON.parse(trace.raw)}catch{return 'JSON inválido'}
 return trace.finish==='length'?'Resposta truncada':'Schema ou conteúdo incompatível'
}

async function run(input,signal,persist=false){
 const {jobs,s,total}=await plan(input,signal)
 const experimentId=randomUUID(),records=[],started=new Date().toISOString()
 for(const {provider,model,effort,pricing,reserve,source,repetition,repetitions} of jobs){
  signal.throwIfAborted()
  const snap=JSON.parse(source),trace={}
  const row={version:2,runId:randomUUID(),started,effort:provider==='mock'?'default':effort,experimentId,date:new Date().toISOString(),snapshotId:createHash('sha256').update(source).digest('hex'),
   snapshot:snap,provider,model,repetition,repetitions,reserve,pricing,limit:input.limit,budget:input.budget,trace,evaluation:null,output:null,passed:null}
  const execute=gateway(registry,{lab:{provider,model}},event=>{row.metrics=event})
  try{
   const result=await execute({task:'lab',signal,promptVersion:snap.promptVersion,prepare:()=>({
    ...JSON.parse(source),fixture:Object.fromEntries(Object.entries(fixture).filter(([k])=>Object.hasOwn(snap.schema.properties,k))),system:'',context:input.context,limit:input.limit,pricing,
    validate:t=>t.lines.length>0&&t.lines.every(l=>l.text.trim()&&l.speaker.trim()),
    effort:row.effort,inspect:data=>Object.assign(trace,data)
   })})
   row.output=result.output

  }catch{
   signal.throwIfAborted()
   row.metrics??={status:'CONFIG'}
  }
  require('./lab-validation')(row,s)
  trace.usage=usageOf(trace.usage)
  const usage=row.metrics.usage??=trace.usage
  row.validation=validation(trace,row.metrics.status)
  row.reportedUSD=trace.cost??null
  row.estimatedUSD=pricing?estimate(pricing,usage):provider==='codex'?null:0
  if(trace.payload)row.ollama=await diagnose(model,trace,signal)
  row.outcome=row.checks.state===false?'state_conflict':trace.finish==='length'?'truncated':row.metrics.status==='OK'?(row.passed?'passed':'narrative_failure'):trace.raw===''?'empty':row.metrics.status==='INVALID'?'invalid_response':'provider_failure'
  if(pricing&&Math.max(trace.cost??0,row.estimatedUSD??0)>reserve)row.warning='Custo acima da reserva. Lote interrompido.'
  row.reservedUSDWithoutReport=pricing&&row.reportedUSD===null?reserve:0
  if(persist)history.save(row)
  records.push(row)
  if(row.warning)break
 }
 const estimatedUSD=records.some(r=>r.estimatedUSD==null)?null:records.reduce((sum,r)=>sum+r.estimatedUSD,0)
 return {total,estimatedUSD,records}
}

let busy=false
async function handle(req,res){
 const stop=new AbortController()
 res.on('close',()=>stop.abort())
 const json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))}
 try{
  if(req.method==='GET'&&req.url==='/ai-lab'){
   res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src http://"+req.headers.host+"/ai-lab/; base-uri 'none'; form-action 'none'")
   res.setHeader('Content-Type','text/html; charset=utf-8')
   return res.end(require('node:fs').readFileSync(__dirname+'/lab.html'))
  }
  if(req.method==='GET'&&req.url==='/ai-lab/config')return json({
   scenarios:scenarios.map(([name,prompt])=>({name,prompt})),
   defaults:Object.fromEntries(providers.map(p=>[p,registry.get(p).model()])),maximum:Number(process.env.LIMIAR_LAB_MAX_USD??1)})
  if(req.method==='GET'&&req.url==='/ai-lab/history')return json(history.keys())
  if(req.method==='POST'&&['/ai-lab/read','/ai-lab/rate'].includes(req.url)){
   let body=''
   req.setEncoding('utf8')
   for await(const chunk of req){body+=chunk;if(body.length>50000)return res.writeHead(413).end()}
   const data=JSON.parse(body)
   if(req.url.endsWith('/read'))return json(history.read(data.key))
   history.rate(data)
   return json(true)
  }
  if(req.method==='POST'&&req.url==='/ai-lab/models')return json(await models(stop.signal))
  if(req.method!=='POST'||!['/ai-lab/run','/ai-lab/quote','/ai-lab/endpoints'].includes(req.url))return res.writeHead(404).end()
  let body=''
  req.setEncoding('utf8')
  for await(const chunk of req){body+=chunk;if(body.length>5000)return res.writeHead(413).end()}
  if(req.url==='/ai-lab/endpoints'){
   const {model,limit,effort}=JSON.parse(body)
   ensure(typeof model==='string'&&/^[a-z0-9_-]+\/[a-z0-9_.:-]+$/i.test(model)&&!model.startsWith('openrouter/')&&!model.includes(':online'))
   ensure(Number.isInteger(limit)&&limit>=64&&limit<=4096&&['default','none','low','medium','high'].includes(effort))
   const list=await endpoints(model,stop.signal)
   return json(list.map(e=>quote(list,limit,effort,e.tag)).filter(Boolean).map(p=>({tag:p.tag,reserve:p.reserve,levels:p.reasoningLevels})))
  }
  if(req.url==='/ai-lab/quote')return json(await plan(JSON.parse(body),stop.signal,true))
  if(busy)return res.writeHead(429).end('Outro experimento em andamento.')
  busy=true
  try{json(await run(JSON.parse(body),stop.signal,true))}finally{busy=false}
 }catch(e){
  if(!res.destroyed)res.writeHead(400,{'Content-Type':'text/plain; charset=utf-8'}).end(e instanceof LabError?e.message:'Verifique o pedido, o catálogo e a conexão.')
 }
}
module.exports={handle,run,plan}
