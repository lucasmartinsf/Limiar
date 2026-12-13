const test=require('node:test')
const assert=require('node:assert/strict')
const {gateway,Registry,route,valid}=require('../ai/gateway')
const {registry,MockProvider}=require('../ai/providers')
const request={task:'npc',preset:'mock',promptVersion:'1',prepare:()=>({prompt:'teste'})}

test('rotas NPC herdam narrador, local fica isolado',()=>{
 const config={narrator:{provider:'mock'}}
 assert.equal(route(config,'npc','codex')[0].provider,'mock')
 assert.equal(route(config,'npc','local')[0].provider,'local')
 assert.throws(()=>registry.register('mock',new MockProvider()))
 assert.equal(registry.get('codex').model('fast'),'gpt-6-luna')
})

test('retry e fallback entregam uma resposta e omitem detalhes privados',async()=>{
 const events=[],r=new Registry().register('bad',new MockProvider(()=>{throw Error('segredo')})).register('mock',new MockProvider())
 const run=gateway(r,{npc:{provider:'bad',retries:1,fallback:[{provider:'mock'}]}},e=>events.push(e))
 const {output,metrics}=await run(request)
 assert.equal(output,'Mock')
 assert.equal(metrics.attempts.length,3)
 assert.ok(events.every(e=>e.requestId===metrics.requestId))
 assert.ok(!JSON.stringify(events).includes('segredo'))
})

test('timeout e cancelamento interrompem mesmo adapter que ignora signal',async()=>{
 const r=new Registry().register('mock',new MockProvider(()=>new Promise(()=>{})))
 const run=gateway(r,{npc:{provider:'mock',timeoutMs:5}})
 await assert.rejects(run(request),/TIMEOUT/)
 const controller=new AbortController()
 const pending=run({...request,signal:controller.signal})
 controller.abort()
 await assert.rejects(pending,/CANCELLED/)
})

test('stream parcial impede replay; ferramentas passam por validação',async()=>{
 const chunks=[],mock=new MockProvider(req=>{req.onDelta('a');throw Error()})
 const run=gateway(new Registry().register('mock',mock),{npc:{provider:'mock',retries:2}})
 await assert.rejects(run({...request,onDelta:c=>chunks.push(c)}),/PROVIDER/)
 assert.deepEqual(chunks,['a'])
 const call={id:'1',name:'test',arguments:{n:1}}
 mock.reply=()=>({toolCalls:[call]})
 const tools=[{name:'test',parameters:{type:'object',required:['n'],properties:{n:{type:'integer'}},additionalProperties:false}}]
 const input={...request,prepare:()=>({prompt:'teste',tools})}
 assert.deepEqual((await run(input)).toolCalls,[call])
 call.arguments.extra=true
 await assert.rejects(run(input),/INVALID/)
})

test('adapter local traduz modelo, schema e tokens; rejeita JSON fora do contrato',async t=>{
 let content='3'
 t.mock.method(global,'fetch',async(url,opts)=>{
  assert.equal(url.pathname,'/chat')
  assert.equal(JSON.parse(opts.body).model,'modelo')
  return Response.json({message:{content},eval_count:2})
 })
 const run=gateway(registry,{npc:{provider:'local',model:'modelo',endpoint:'http://localhost/chat'}})
 const input={...request,prepare:()=>({prompt:'teste',schema:{type:'integer'}})}
 assert.deepEqual((await run(input)).metrics.usage,{output_tokens:2})
 content='null'
 await assert.rejects(run(input),/INVALID/)
})

test('/jogar com campanha sintética, fallback e memória anterior',async t=>{
 const fs=require('node:fs'),path=require('node:path'),cwd=process.cwd()
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ai-test-'))
 const old=process.env.LIMIAR_AI_ROUTES
 const narrate=require('../narrador')
 const data=JSON.stringify({title:'Teste',people:[{name:'Lia',skills:[]}],log:[{turn:{memory:'Antes',scene:'Vila',lines:[]}}]})
 t.after(()=>{

  process.chdir(cwd)
  if(old===undefined)delete process.env.LIMIAR_AI_ROUTES
  else process.env.LIMIAR_AI_ROUTES=old
  for(const f of ['turno.json','direcao.json'])fs.rmSync(path.join(dir,f),{force:true})
  fs.rmSync(path.join(dir,'data'),{recursive:true,force:true})
  fs.rmdirSync(dir)
 })
 for(const f of ['turno.json','direcao.json'])fs.copyFileSync(f,path.join(dir,f))
 process.chdir(dir)
 t.mock.method(require('../ai/gameplay'),'limits',()=>({action:3,npcTurn:6,sequence:12}))
 process.env.LIMIAR_AI_ROUTES=JSON.stringify({narrator:{provider:'codex',retries:1,fallback:[{provider:'mock'}]}})
 t.mock.method(registry.get('codex'),'generate',async()=>{throw Error()})
 const req=require('node:stream').Readable.from([JSON.stringify({action:'Observo',index:0})])
 req.headers={'x-version':'v1'}
 const response=new (require('node:http').ServerResponse)(req)
 const end=t.mock.method(response,'end',()=>{})
 await narrate(req,response,data,()=> 'v1')
 assert.equal(end.mock.callCount(),1)
 const body=end.mock.calls[0].arguments[0]
 assert.equal(response.statusCode,200,body)
 const {metrics,authority,...turn}=JSON.parse(body)
 assert.equal(authority.destination,'Vila')
 assert.equal(metrics.attempts.length,3)
 assert.ok(!Object.hasOwn(turn,'memory'))
 assert.ok(valid({...turn,memory:''},require('../turno.json')))
})

test('Codex CLI recebe schema e modelo, lê uso e limpa arquivos',async t=>{
 const fs=require('node:fs'),{PassThrough}=require('node:stream')
 let dir
 t.mock.method(require('node:child_process'),'spawn',(_,args,opts)=>{
  dir=opts.cwd
  assert.equal(opts.env.LIMIAR_TTS_KEY,undefined)
  assert.equal(args[args.indexOf('-m')+1],'custom')
  assert.ok(fs.existsSync(args[args.indexOf('--output-schema')+1]))
  const child=new (require('node:events').EventEmitter)()
  child.stdin=new PassThrough()
  child.stdout=new PassThrough()
  setImmediate(()=>{
   fs.writeFileSync(args[args.indexOf('-o')+1],'true')
   child.stdout.end(JSON.stringify({type:'turn.completed',usage:{input_tokens:4,secret:'omit'}})+String.fromCharCode(10))
   child.emit('close',0)
  })
  return child
 })
 const result=await gateway(registry,{npc:{provider:'codex',model:'custom'}})({...request,prepare:()=>({prompt:'x',schema:{type:'boolean'}})})
 assert.deepEqual(result.metrics.usage,{input_tokens:4})
 assert.ok(!fs.existsSync(dir))
})

test('voz mantém autenticação no backend e bloqueia redirects',async t=>{
 const old=process.env.LIMIAR_TTS_KEY
 process.env.LIMIAR_TTS_KEY='synthetic'
 t.after(()=>{if(old===undefined)delete process.env.LIMIAR_TTS_KEY;else process.env.LIMIAR_TTS_KEY=old})
 t.mock.method(global,'fetch',async(_,opts)=>{
  assert.equal(opts.redirect,'error')
  assert.equal(opts.headers.Authorization,'Bearer synthetic')
  return new Response('audio',{headers:{'Content-Type':'audio/mpeg'}})
 })
 const result=await gateway(registry)({...request,task:'speech',preset:'speech',prepare:()=>({prompt:'x',audio:true,voice:'nova'})})
 assert.equal(result.output.toString(),'audio')
 assert.ok(!JSON.stringify(result.metrics).includes('synthetic'))
})
