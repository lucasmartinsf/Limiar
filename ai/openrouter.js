function base(endpoint=process.env.LIMIAR_OPENROUTER_URL||'https://openrouter.ai/api/v1'){
 const u=new URL(endpoint)
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('CONFIG')
 return u.href.replace(/\/$/,'')
}
const {price}=require('./router-budget')
async function endpoints(model,signal){
 const path=model.split('/').map(encodeURIComponent).join('/')
 const res=await fetch(base()+'/models/'+path+'/endpoints',{redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])})
 if(res.status===404)return []
 if(!res.ok)throw Error('CATALOG')
 const data=(await res.json()).data
 if(data?.id!==model||!Array.isArray(data.endpoints))throw Error('CATALOG')
 return data.endpoints
}
async function models(signal){
 const res=await fetch(base()+'/models',{redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])})
 if(!res.ok)throw Error('CATALOG')
 return (await res.json()).data.map(({id,context_length,pricing:p={},supported_parameters=[]})=>({
  id,reasoning:supported_parameters.includes("reasoning"),context:context_length,structured:supported_parameters.includes('structured_outputs'),
  input:price(p.prompt),output:price(p.completion)
 }))
}
const adapter={
 capabilities:{structured:true,text:true,endpoint:true},
 model:()=>process.env.LIMIAR_OPENROUTER_MODEL||'',
 async generate({prompt,system,schema,model,endpoint,signal,limit,pricing,inspect,effort}){
  const key=process.env.LIMIAR_OPENROUTER_KEY
  if(!key)throw Error('AUTH')
  const body={model,messages:[...(system?[{role:'system',content:system}]:[]),{role:'user',content:prompt}],
   provider:{require_parameters:true,allow_fallbacks:false}}
  if(effort&&effort!=="default")body.reasoning={effort}
  if(schema)body.response_format={type:'json_schema',json_schema:{name:'turn',strict:true,schema}}
  if(limit)body.max_tokens=limit
  if(pricing){body.provider.only=[pricing.tag];body.plugins=['web','file-parser','response-healing','fusion'].map(id=>({id,enabled:false}))}
  if(pricing)body.provider.max_price={prompt:pricing.input*1e6,completion:pricing.output*1e6,request:pricing.fee}
  const res=await fetch(base(endpoint)+'/chat/completions',{method:'POST',redirect:'error',signal,
   headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body)})
  const payload=await res.text()
  let r
  try{r=JSON.parse(payload)}catch{}
  if(!res.ok||r?.error){
   const error=require('./router-error')(res.status,r?.error??{message:payload.trim().startsWith('<')?null:payload},[key,prompt,system])
   inspect?.({error})
   throw Error(error.code>=500||error.code===429?'PROVIDER':error.code===401?'AUTH':'REJECTED')
  }
  if(!r)throw Error('INVALID')
  const choice=r.choices?.[0],u=r.usage
  const usage={input_tokens:u?.prompt_tokens,output_tokens:u?.completion_tokens,total_tokens:u?.total_tokens,
   cache_write_tokens:u?.prompt_tokens_details?.cache_write_tokens,cached_input_tokens:u?.prompt_tokens_details?.cached_tokens,reasoning_output_tokens:u?.completion_tokens_details?.reasoning_tokens}
  const raw=choice?.message?.content
  inspect?.({raw:typeof raw==='string'?raw:'',usage,cost:price(u?.cost),actualModel:r.model,finish:choice?.finish_reason})
  if(r.error||choice?.finish_reason!=='stop'||typeof raw!=='string'||!raw.trim())throw Error('INVALID')
  return {output:schema?JSON.parse(raw):raw,usage,cost:price(u?.cost)}
 }
}
module.exports={adapter,models,endpoints}
