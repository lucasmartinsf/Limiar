const test=require('node:test'),assert=require('node:assert/strict')
const {run}=require('../ai/lab')
const {registry}=require('../ai/providers')
const {fixture}=require('../ai/scenarios')
const signal=new AbortController().signal
test('cada execução usa o esforço de sua linha, inclusive para o mesmo modelo',async t=>{
 const calls=[]
 t.mock.method(registry.get('codex'),'generate',async req=>{
  calls.push(req.effort)
  return {output:structuredClone(fixture)}
 })
 const target={provider:'codex',model:'synthetic'}
 const batch={...input,effort:'low',targets:[{...target,effort:'none'},target,{...target,effort:'high'}]}
 const {records}=await run(batch,signal)
 assert.deepEqual(calls,['none','low','high'])
 assert.deepEqual(records.map(r=>r.effort),calls)
 await assert.rejects(run({...batch,targets:[target,target]},signal),/repetidos/)
})
const input={scenario:'Continuidade',variant:'short',limit:512,context:4096,budget:0,confirm:true,targets:[{provider:'mock',model:'a'}]}
function env(t,key,value){
 const old=process.env[key]
 process.env[key]=value
 t.after(()=>{if(old===undefined)delete process.env[key];else process.env[key]=old})
}

test('snapshots isolados por variante e compartilhados por hash',async()=>{
 const {records:r}=await run({...input,variant:'both',targets:[...input.targets,{provider:'mock',model:'b'}]},signal)
 assert.equal(r.length,4)
 assert.equal(r[0].snapshotId,r[2].snapshotId)
 assert.notEqual(r[0].snapshotId,r[1].snapshotId)
 assert.notEqual(r[0].snapshot.schema,r[2].snapshot.schema)
 assert.ok(r.every(x=>x.passed&&x.estimatedUSD===0))
 await assert.rejects(run({...input,confirm:false},signal))
})

test('repetições inteiras de 1 a 10 por modelo e variante',async t=>{
 const calls=t.mock.method(registry.get('mock'),'generate')
 for(const repetitions of [0,-1,11,1.5,null,'5',true])
  await assert.rejects(run({...input,repetitions},signal),/inteiro/)
 assert.equal(calls.mock.callCount(),0)
 const {records,estimatedUSD}=await run({...input,repetitions:10,variant:'both',targets:[...input.targets,{provider:'mock',model:'b'}]},signal)
 assert.equal(calls.mock.callCount(),40)
 assert.equal(records.length,40)
 assert.equal(new Set(records.map(r=>r.metrics.requestId)).size,40)
 assert.equal(estimatedUSD,0)
 assert.deepEqual(records.slice(0,10).map(r=>r.repetition),[1,2,3,4,5,6,7,8,9,10])
})

test('OpenRouter bloqueia o lote antes de gerar, limita preço e omite chave',async t=>{
 env(t,'LIMIAR_OPENROUTER_KEY','secret-test')
 env(t,'LIMIAR_OPENROUTER_URL','https://example.org/v1')
 env(t,'LIMIAR_LAB_MAX_USD','1')
 let calls=0
 t.mock.method(global,'fetch',async(url,opts)=>{
  if(url.endsWith('/endpoints'))return Response.json({data:{id:'sample/test',endpoints:[{tag:'test/east',context_length:10000,supported_parameters:['structured_outputs'],pricing:{prompt:'0.000001',completion:'0.000002'}}]}})
  calls++
  const body=JSON.parse(opts.body)
  assert.equal(body.provider.max_price.prompt,1)
  assert.equal(body.max_tokens,512)
  assert.equal(body.response_format.json_schema.strict,true)
  assert.equal(opts.headers.Authorization,'Bearer secret-test')
  return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(fixture)}}],usage:{prompt_tokens:100,completion_tokens:50}})
 })
 const config={...input,targets:[{provider:'openrouter',model:'sample/test'}]}
 await assert.rejects(run({...config,variant:'both',budget:0.02},signal),/bloqueado/)
 await assert.rejects(run({...config,repetitions:2,budget:0.02},signal),/bloqueado/)
 assert.equal(calls,0)
 const {records:[r]}=await run({...config,budget:0.02},signal)
 assert.ok(r.passed)
 assert.ok(Math.abs(r.estimatedUSD-0.0002)<1e-10)
 assert.ok(!JSON.stringify(r).includes('secret-test'))
 const twice=await run({...config,repetitions:2,budget:0.03},signal)
 assert.equal(twice.total,2*r.reserve)
 assert.equal(twice.estimatedUSD,2*r.estimatedUSD)
})

test('tarifas simuladas Qwen e Gemini, cache, raciocínio e escolha de endpoint',()=>{
 const {quote,estimate}=require('../ai/router-budget')
 const endpoint=(tag,pricing)=>({tag,pricing,context_length:1000,supported_parameters:['structured_outputs','reasoning']})
 const qwen=endpoint('qwen/east',{prompt:'0.001',completion:'0.002',input_cache_write:'0.004',input_cache_read:'0.0005'})
 const pricey=endpoint('qwen/west',{prompt:0.01,completion:0.02})
 const a=quote([pricey,qwen],100,'none')
 assert.equal(a.tag,qwen.tag)
 assert.equal(a.reserve,4.2)
 const gemini=endpoint('google/test',{prompt:0.001,completion:0.002,internal_reasoning:0.003,web_search:1,request:0.01})
 const b=quote([gemini],100,'high')
 assert.equal(b.reserve,1.31)
 assert.equal(estimate(b,{input_tokens:100,output_tokens:50,reasoning_output_tokens:20}),0.23)
 assert.equal(estimate(b,{input_tokens:100,output_tokens:50,reasoning_output_tokens:0}),0.21000000000000002)
 for(const extra of [{prompt:null},{completion:''},{input_cache_write:-1},{new_fee:'0.4'}])
  assert.equal(quote([endpoint('bad',{...qwen.pricing,...extra})],100,'default'),undefined)
})

test('timeout preserva reserva sem inventar cobrança e prévia identifica incompatíveis',async t=>{
 const {plan}=require('../ai/lab')
 env(t,'LIMIAR_OPENROUTER_KEY','simulada')
 t.mock.method(global,'fetch',async url=>{
  const id=url.includes('/missing/')?'test/missing':'test/ok'
  return Response.json({data:{id,endpoints:id==='test/missing'?[]:[{tag:'fake',context_length:4096,pricing:{prompt:0.000001,completion:0.000002},supported_parameters:['structured_outputs']}]}})
 })
 const a=registry.get('openrouter')
 const old=a.timeoutMs
 a.timeoutMs=1
 t.after(()=>{if(old===undefined)delete a.timeoutMs;else a.timeoutMs=old})
 t.mock.method(a,'generate',()=>new Promise(()=>{}))
 const config={...input,budget:0.1,repetitions:2,targets:[{provider:'openrouter',model:'test/ok'}]}
 const mixed={...config,targets:[...config.targets,{provider:'openrouter',model:'test/missing'}]}
 const preview=await plan(mixed,signal,true)
 assert.equal(preview.requests,2)
 assert.equal(preview.incompatible.length,1)
 await assert.rejects(run(mixed,signal),/incompatível/)
 const {records,total}=await run(config,signal)
 assert.equal(records.length,2)
 assert.equal(total,2*records[0].reserve)
 for(const r of records){
  assert.equal(r.metrics.status,'TIMEOUT')
  assert.equal(r.reportedUSD,null)
  assert.equal(r.estimatedUSD,null)
  assert.equal(r.reservedUSDWithoutReport,r.reserve)
 }
})

test('diagnóstico OpenRouter preserva rota, mensagem e HTTP sem repetir a geração',async t=>{
 env(t,'LIMIAR_OPENROUTER_KEY','secret-test')
 const endpoint={tag:'baidu/fp8',context_length:4096,supported_parameters:['reasoning','structured_outputs'],pricing:{prompt:0,completion:0}}
 const config={...input,targets:[{provider:'openrouter',model:'deepseek/test',effort:'none',endpointTag:endpoint.tag}]}
 let calls=0
 t.mock.method(global,'fetch',async(url,options)=>{
  if(url.endsWith('/endpoints'))return Response.json({data:{id:'deepseek/test',endpoints:[{...endpoint,tag:'alternative'},endpoint]}})
  calls++
  const body=JSON.parse(options.body)
  assert.deepEqual(body.provider.only,['baidu/fp8'])
  assert.equal(body.provider.allow_fallbacks,false)
  assert.equal(body.tools,undefined)
  return Response.json({error:{code:400,message:'Unsupported reasoning effort none. Authorization: Bearer secret-test'}},{status:400})
 })
 const {records:[r]}=await run(config,signal)
 assert.equal(calls,1)
 assert.equal(r.trace.error.httpStatus,400)
 assert.match(r.trace.error.message,/Unsupported reasoning effort none/)
 assert.equal(r.trace.error.category,'parâmetros incompatíveis')
 assert.ok(!JSON.stringify(r).includes('secret-test'))
 endpoint.supported_reasoning_efforts=['high']
 await assert.rejects(run(config,signal),/incompatível/)
 endpoint.supported_parameters=['reasoning']
 await assert.rejects(run(config,signal),/incompatível/)
 assert.equal(calls,1)
 const diagnostic=require('../ai/router-error')
 for(const [code,label] of [[401,'autenticação ou permissão'],[402,'orçamento'],[429,'limite'],[503,'indisponibilidade']]){
  assert.equal(diagnostic(code,{message:'Error'},[]).category,label)
 }
})

test('Ollama separa falhas e registra payload, janela e template',async t=>{
 let raw
 t.mock.method(global,'fetch',async url=>Response.json(String(url).endsWith('chat')?{message:{content:raw},prompt_eval_count:900}:
 String(url).endsWith('ps')?{models:[{name:'test',context_length:1024}]}:{template:'{{ .Prompt }}',details:{quantization_level:'Q4'}}))
 for(const [value,label] of [['','vazia'],['{','inválido'],['{}','incompatível']]){
  raw=value
  const {records:[r]}=await run({...input,targets:[{provider:'local',model:'test'}]},signal)
  assert.ok(r.validation.includes(label))
  assert.equal(r.trace.payload.options.num_ctx,4096)
  assert.equal(r.ollama.loaded,1024)
  assert.equal(r.ollama.quantization,'Q4')
  assert.equal(r.ollama.warnings.length,3)
 }
})

test('HTTP real: Lab isolado, /jogar legado e /dados rejeita commit duplicado',async t=>{
 const fs=require('node:fs'),path=require('node:path'),http=require('node:http')
 const {createLab,host:labHost}=require('../ai/lab-local'),labServer=createLab('synthetic-operator')
 const server=require('../mesa'),cwd=process.cwd()
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'mesa-test-'))
 const socketPath=process.platform==='win32'?'\\\\.\\pipe\\limiar-'+require('node:crypto').randomUUID():path.join(dir,'http.sock')
 const files=['direcao.json','turno.json']
 t.after(async()=>{
  await new Promise(resolve=>labServer.close(resolve))
  await new Promise(resolve=>server.close(resolve))
  process.chdir(cwd)
  for(const name of [...files,'campanha.json'])fs.rmSync(path.join(dir,name),{force:true})
  fs.rmSync(path.join(dir,'data'),{recursive:true,force:true})
  fs.rmdirSync(dir)
 })
 for(const name of files)fs.copyFileSync(name,path.join(dir,name))
 process.chdir(dir)
 const data=JSON.stringify({title:'Legado',people:[{name:'Lia',skills:[]}],log:[{turn:{lines:[],memory:'Antes',scene:'Vila'}}]})
 fs.writeFileSync('campanha.json',data)
 env(t,'LIMIAR_GAMEPLAY_LIMITS',JSON.stringify({action:3}))
 env(t,'LIMIAR_AI_ROUTES',JSON.stringify({narrator:{provider:'codex',retries:1,fallback:[{provider:'mock'}]}}))
 t.mock.method(registry.get('codex'),'generate',async()=>{throw Error()})
 await new Promise(resolve=>server.listen(socketPath,resolve))
 await new Promise(resolve=>labServer.listen(socketPath+'-lab',resolve))
 const host='127.0.0.1:47831'
 function request(path,body,version='',origin='http://'+host,access='Bearer synthetic-operator'){
  return new Promise((resolve,reject)=>{
   const lab=path.startsWith('/ai-lab')
    const req=http.request({socketPath:lab?socketPath+'-lab':socketPath,path,method:body?'POST':'GET',agent:false,headers:{host:lab?labHost:host,origin:lab&&origin==='http://'+host?'http://'+labHost:origin,...(lab&&access?{authorization:access}:{}),'x-version':version}},async res=>{
    let text='';res.setEncoding('utf8')
    for await(const chunk of res)text+=chunk
    resolve({code:res.statusCode,text,version:res.headers['x-version']})
   })
   req.on('error',reject).end(body&&JSON.stringify(body))
  })
 }
 const {version}=await request('/dados')
 assert.equal((await request('/ai-lab/history',undefined,'','http://'+host,'')).code,403)
 const page=await request('/ai-lab')
 assert.equal(page.code,200)
 new (require('node:vm').Script)(page.text.split('<script>')[1].split('</script>')[0])
 assert.equal((await request('/ai-lab/run?c=original',input)).code,403)
 assert.equal((await request('/ai-lab/run',input,'','https://example.org')).code,403)
 const batch=JSON.parse((await request('/ai-lab/run',input)).text)
 assert.equal(batch.records.length,1)
 const original=batch.records[0],key=original.historyKey
 assert.ok(JSON.parse((await request('/ai-lab/history')).text).includes(key))
 const rawFile=path.join(dir,'data','ai_lab','raw',key,original.runId+'.json')
 const rawBefore=fs.readFileSync(rawFile,'utf8')
 assert.equal((await request('/ai-lab/rate',{key,runId:original.runId,score:4,notes:'Comentário sintético'})).code,200)
 const reopened=JSON.parse((await request('/ai-lab/read',{key})).text)[0]
 assert.equal(reopened.evaluation.score,4)
 assert.equal(reopened.evaluation.notes,'Comentário sintético')
 assert.equal(reopened.outcome,'passed')
 assert.deepEqual(reopened.snapshot,original.snapshot)
 assert.equal(fs.readFileSync(rawFile,'utf8'),rawBefore)
 assert.throws(()=>require('../ai/history').save(original),/EEXIST/)
 assert.equal(JSON.parse((await request('/ai-lab/run',{...input,repetitions:3})).text).records.length,3)
 assert.equal((await request('/ai-lab/run',{...input,repetitions:11})).code,400)
 const result=await request('/jogar',{action:'Observo',index:0},version)
 assert.equal(result.code,200,result.text)
 const turn=JSON.parse(result.text)
 assert.equal(turn.metrics.attempts.length,3)
 assert.equal(turn.memory,undefined)
 assert.ok(!(await request('/dados')).text.includes('Antes'))
 const updated=JSON.parse((await request('/dados')).text)
 updated.log.unshift({turn})
 const corrupted=structuredClone(updated)
 corrupted.log[0].turn.scene='Destino não aprovado'
 assert.equal((await request('/dados',corrupted,version)).code,422)
 assert.ok(!(await request('/dados')).text.includes('Antes'))
 assert.equal((await request('/dados',updated,version)).code,200)
 assert.equal((await request('/dados',updated,version)).code,409)
 assert.equal((await request('/jogar',{action:'Observo',index:0},version)).code,409)
 assert.equal(JSON.parse((await request('/dados')).text).log.length,2)
 const books=require.resolve('../livros'),previous=require.cache[books]
 require.cache[books]={loaded:true,exports:{records:[],context:()=> 'Aventura sintética'}}
 t.after(()=>{if(previous)require.cache[books]=previous;else delete require.cache[books]})
 const legacy={...JSON.parse(data),system:'dnd'}
 legacy.people[0].dnd={level:1}
 fs.writeFileSync('campanha.json',JSON.stringify(legacy))
 const dnd=await request('/dados')
 const next=await request('/jogar',{action:'Observo',index:0},dnd.version)
 assert.equal(next.code,200,next.text)
 assert.equal(JSON.parse(next.text).memory,undefined)
 assert.equal((await request('/dados')).version,dnd.version)
})
