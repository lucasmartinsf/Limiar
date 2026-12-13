const {randomUUID}=require('node:crypto')

// JSON Schema subset used by turno.json and the compact profile.
function valid(v,s){
 if(s.anyOf&&!s.anyOf.some(branch=>valid(v,branch)))return false
 if(s.enum&&!s.enum.includes(v))return false
 if(!s.type)return !!(s.anyOf||s.enum)
 if(Array.isArray(s.type))return s.type.some(type=>valid(v,{...s,type}))
 switch(s.type){
  case 'null':return v===null
  case 'integer':return Number.isSafeInteger(v)
  case 'number':return Number.isFinite(v)
  case 'boolean':return typeof v==='boolean'
  case 'string':return typeof v==='string'&&[...v].length<=(s.maxLength??Infinity)
  case 'array':return Array.isArray(v)&&v.length>=(s.minItems??0)&&v.length<=(s.maxItems??Infinity)&&Array.from(v).every(x=>valid(x,s.items))
  case 'object':return v!==null&&typeof v==='object'&&!Array.isArray(v)&&
   (s.required||[]).every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>
    Object.hasOwn(s.properties||{},k)?valid(v[k],s.properties[k]):s.additionalProperties!==false)
  default:return false
 }
}

class Registry extends Map{
 register(id,adapter){
  if(!/^[a-z][a-z0-9-]*$/.test(id)||this.has(id)||!adapter.capabilities||typeof adapter.generate!=='function')throw Error('CONFIG')
  this.set(id,adapter)
  return this
 }
}

function route(config,task,preset){
 const key=preset==='local'?task+'.local':task
 const primary=config[key]??(task==='npc'?config[preset==='local'?'narrator.local':'narrator']:undefined)??{provider:preset}
 const routes=[primary,...(primary.fallback??[])]
 if(routes.length>4)throw Error('CONFIG')
 return routes
}

function check(result,request){
 const calls=result.toolCalls??[]
 const ids=new Set()
 if(!Array.isArray(calls))throw Error('INVALID')
 for(const call of calls){
  const tool=request.tools?.find(t=>t.name===call.name)
  if(!tool||typeof call.id!=='string'||!call.id||ids.has(call.id)||!valid(call.arguments,tool.parameters))throw Error('INVALID')
  ids.add(call.id)
 }
 const v=result.output
 if(!(calls.length&&v==null)){
  if(request.audio?!Buffer.isBuffer(v)||!v.length:request.schema?!valid(v,request.validationSchema??request.schema):typeof v!=='string')throw Error('INVALID')
  if(request.validate&&!request.validate(v))throw Error('INVALID')
 }
 return calls
}

function usageOf(raw){
 const usage={}
 for(const k of ['input_tokens','output_tokens','cached_input_tokens','cache_write_tokens','reasoning_output_tokens','total_tokens']){
  if(Number.isSafeInteger(raw?.[k])&&raw[k]>=0)usage[k]=raw[k]
 }
 return Object.keys(usage).length?usage:null
}

function totalCost(attempts,last){
 if(last.cost===null||attempts.some(a=>a.cost===null))return null
 return attempts.reduce((total,a)=>total+a.cost,last.cost)
}

function gateway(registry,config={},observe=()=>{}){
 return async ({task,preset,mode,prepare,promptVersion,signal,onDelta,charge,singleRoute=false})=>{
  const requestId=randomUUID(),start=Date.now(),attempts=[],profiles=new Map()
  let failure='CONFIG'
  const routes=route(config,task,preset)
  for(const routeConfig of singleRoute?routes.slice(0,1):routes){
   const {provider,endpoint,retries=0}=routeConfig
   const adapter=registry.get(provider)
   if(!adapter||!Number.isInteger(retries)||retries<0||retries>2)throw Error('CONFIG')
   const model=routeConfig.model??adapter.model(mode)
   const timeout=routeConfig.timeoutMs??adapter.timeoutMs??90000
   if(typeof model!=='string'||!/^[-\w.:/ ]+$/.test(model)||!Number.isInteger(timeout)||timeout<1||timeout>600000)throw Error('CONFIG')
   const profile=adapter.profile??'standard'
   if(!profiles.has(profile))profiles.set(profile,prepare(profile))
   const request=profiles.get(profile)
   const caps=typeof adapter.capabilities==='function'?adapter.capabilities(model):adapter.capabilities
   if(!caps[request.audio?'audio':request.schema?'structured':'text']||onDelta&&!caps.streaming||request.tools?.length&&!caps.tools||endpoint&&!caps.endpoint){
    failure='UNSUPPORTED'
    continue
   }
   for(let i=0;i<=(singleRoute?0:retries);i++){
    if(signal?.aborted)throw Error('CANCELLED')
    charge?.()
    const controller=new AbortController(),active=controller.signal
    const abort=()=>controller.abort()
    signal?.addEventListener('abort',abort)
    const timer=setTimeout(abort,timeout)
    const began=Date.now(),record={provider,model,usage:null,cost:null,status:'OK'}
    let emitted=false
    const delta=onDelta&&((chunk)=>{
     if(active.aborted)return
     if(typeof chunk!=='string')throw Error('INVALID')
     emitted=true
     onDelta(chunk)
    })
    try{
     const stopped=new Promise((_,reject)=>active.addEventListener('abort',()=>reject(Error('TIMEOUT')),{once:true}))
     const result=await Promise.race([adapter.generate({...request,effort:routeConfig.effort??request.effort,task,model,mode,endpoint,requestId,signal:active,onDelta:delta}),stopped])
     record.cost=typeof result.cost==='number'&&Number.isFinite(result.cost)&&result.cost>=0?result.cost:provider==='mock'?0:null
     active.throwIfAborted()
     record.usage=usageOf(result.usage)
     const toolCalls=check(result,request)
     return {output:result.output,toolCalls,profile,metrics:{provider,model,cost:totalCost(attempts,record),usage:record.usage,requestId,task,promptVersion,promptChars:request.prompt.length,ms:Date.now()-start,attempts}}
    }catch(e){
     failure=signal?.aborted?'CANCELLED':active.aborted?'TIMEOUT':e instanceof SyntaxError?'INVALID':
      ['INVALID','CONFIG','AUTH','REJECTED'].includes(e?.message)?e.message:'PROVIDER'
     record.status=failure
     if(provider==='mock')record.cost=0
     if(emitted||signal?.aborted)throw Error(failure)
     if(!['TIMEOUT','PROVIDER'].includes(failure))break
    }finally{
     clearTimeout(timer)
     signal?.removeEventListener('abort',abort)
     abort()
     record.ms=Date.now()-began
     attempts.push(record)
     try{Promise.resolve(observe({task,requestId,promptVersion,...record})).catch(()=>{})}catch{}
    }
   }
  }
  throw Error(failure)
 }
}
module.exports={Registry,route,gateway,valid,usageOf}
