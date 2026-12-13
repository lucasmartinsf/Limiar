const fs=require('node:fs')
const path=require('node:path')
const processes=require('node:child_process')
const {Registry,gateway}=require('./gateway')

const codex={
 capabilities:{structured:true},timeoutMs:240000,
 model:mode=>mode==='full'?'default':mode==='fast'?'gpt-6-luna':'gpt-6.2-sol',
 async generate({model,mode,prompt,schema,signal,inspect,effort}){
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'limiar-'))
  const output=path.join(dir,'reply.json'),format=path.join(dir,'schema.json')
  try{
   fs.writeFileSync(format,JSON.stringify(schema))
   const args=['exec','--json',...(model==='default'?[]:['-m',model]),...(mode==='full'?[]:['-c','model_verbosity="low"']),'--ephemeral','--ignore-user-config','--ignore-rules','--skip-git-repo-check','-s','read-only','--disable','shell_tool','--disable','apps','-c','web_search="disabled"','-c','model_reasoning_effort='+JSON.stringify(effort&&effort!=='default'?effort:'low'),'--output-schema',format,'-o',output,'-']
   const {LIMIAR_TTS_KEY,LIMIAR_OPENROUTER_KEY,LIMIAR_AI_ROUTES,...env}=process.env
   const child=processes.spawn(process.env.LIMIAR_CODEX||'codex.exe',args,{signal,env,cwd:dir,windowsHide:true,stdio:['pipe','pipe','ignore']})
   let usage
   require('node:readline').createInterface({input:child.stdout}).on('line',line=>{
    try{const event=JSON.parse(line);if(event.type==='turn.completed')usage=event.usage}catch{}
   })
   child.stdin.on('error',()=>{})
   child.stdin.end(prompt)
   const code=await new Promise(resolve=>{child.on('error',()=>{});child.on('close',resolve)})
   if(code!==0)throw Error('PROVIDER')
   const raw=fs.readFileSync(output,'utf8')
   inspect?.({raw,usage})
   return {output:JSON.parse(raw),usage}
  }finally{
   for(const file of [format,output])fs.rmSync(file,{force:true})
   try{fs.rmdirSync(dir)}catch{}
  }
 }
}

async function post(endpoint,signal,body,key){
 const url=new URL(endpoint)
 if(url.username||url.password||url.search||url.hash||!(url.protocol==='https:'||url.protocol==='http:'&&!key&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))throw Error('CONFIG')
 const headers={'Content-Type':'application/json'}
 if(key)headers.Authorization='Bearer '+key
 const response=await fetch(url,{method:'POST',redirect:'error',headers,signal,body:JSON.stringify(body)})
 if(!response.ok)throw Error(response.status===429||response.status>=500?'PROVIDER':'REJECTED')
 return response
}

const local={
 profile:'compact',capabilities:{structured:true,endpoint:true},model:()=> 'qwen2.5-coder:0.5b',
 async generate({model,endpoint='http://127.0.0.1:11434/api/chat',signal,prompt,system,schema,inspect,limit,context,effort}){
  const payload={model,stream:false,format:schema,keep_alive:'10m',options:{temperature:0.2,num_ctx:context??4096,num_predict:limit??1250,num_batch:128,num_gpu:20},messages:[{role:'system',content:system},{role:'user',content:prompt}]}
  if(effort&&effort!=='default'){
   const info=await post(new URL('/api/show',endpoint),signal,{model})
   if(!(await info.json()).capabilities?.includes('thinking'))throw Error('REJECTED')
   payload.think=effort==='none'?false:effort
  }
  inspect?.({payload})
  const response=await post(endpoint,signal,payload)
  const r=await response.json()
  const usage={input_tokens:r.prompt_eval_count,output_tokens:r.eval_count}
  const raw=r.message?.content
  inspect?.({usage,raw:typeof raw==='string'?raw:'',finish:r.done_reason,actualModel:r.model})
  if(typeof raw!=='string'||!raw.trim()||r.done_reason==='length')throw Error('INVALID')
  return {output:JSON.parse(raw),usage}
 }
}

const speech={
 capabilities:{audio:true,endpoint:true},model:()=> 'gpt-4o-mini-tts',
 async generate({model,endpoint='https://api.openai.com/v1/audio/speech',signal,prompt,voice,system}){
  if(!process.env.LIMIAR_TTS_KEY)throw Error('AUTH')
  const response=await post(endpoint,signal,{model,input:prompt,voice,instructions:system},process.env.LIMIAR_TTS_KEY)
  if(!response.headers.get('content-type')?.match(/^(audio\/|application\/octet-stream)/))throw Error('INVALID')
  return {output:Buffer.from(await response.arrayBuffer())}
 }
}

class MockProvider{
 capabilities={text:true,structured:true,streaming:true,tools:true,audio:true}
 model(){return 'mock'}
 constructor(reply){this.reply=reply}
 async generate(req){
  if(this.reply)return this.reply(req)
  const output=req.audio?Buffer.from('mock'):req.schema?req.fixture:'Mock'
  if(req.onDelta)req.onDelta(typeof output==='string'?output:JSON.stringify(output))
  return {output:structuredCopy(output),usage:{input_tokens:0,output_tokens:0}}
 }
}
function structuredCopy(value){return Buffer.isBuffer(value)?value:structuredClone(value)}

const registry=new Registry().register('openrouter',require('./openrouter').adapter).register('codex',codex).register('local',local).register('speech',speech).register('mock',new MockProvider())
function generate(request){
 let config
 try{config=JSON.parse(process.env.LIMIAR_AI_ROUTES||'{}')}catch{throw Error('CONFIG')}
 if(request.preference){
  const p=require('./preferencia').validate(request.preference)
  const routes=require('./gateway').route(config,request.task,p.provider)
  const match=routes.find(r=>r.provider===p.provider)||{}
  const key=p.provider==='local'?request.task+'.local':request.task
  config={[key]:{...match,provider:p.provider,model:p.model,effort:p.effort,fallback:[]}}
  request={...request,preset:p.provider}
 }
 return gateway(registry,config,event=>{
  if(request.charge){
   const fs=require('node:fs'),path=require('node:path')
   try{
    const dir=path.join('data','gameplay')
    fs.mkdirSync(dir,{recursive:true})
    fs.appendFileSync(path.join(dir,'attempts.jsonl'),JSON.stringify({at:new Date().toISOString(),intentId:request.intentId,...event})+'\n',{mode:0o600})
   }catch{console.warn('Registro local de consumo indisponível.')}
  }
  if(process.env.LIMIAR_AI_LOG==='1')console.info(JSON.stringify(event))
 })(request)
}
module.exports={generate,registry,MockProvider}
