const inactive=new Set(['web_search','image','audio','video','input_audio_cache','audio_output','image_output','discount'])
const active=new Set(['prompt','completion','internal_reasoning','request','input_cache_read','input_cache_write'])
function price(value){
 if(typeof value!=='number'&&(typeof value!=='string'||!value.trim()))return null
 const n=Number(value)
 return Number.isFinite(n)&&n>=0?n:null
}
function quote(endpoints,limit,effort,selected){
 const options=[]
 for(const e of endpoints){
  const p=e.pricing,tag=e.tag,params=e.supported_parameters||[]
  if(selected&&tag!==selected)continue
  if(e.status!=null&&e.status!==0)continue
  const levels=e.supported_reasoning_efforts
  if(effort!=='default'&&Array.isArray(levels)&&!levels.includes(effort))continue
  if(!p||!tag||endpoints.some(other=>other!==e&&(other.tag===tag||other.tag?.startsWith(tag+'/'))))continue
  if(!params.includes('structured_outputs')||effort!=='default'&&!params.includes('reasoning'))continue
  if(e.max_completion_tokens!=null&&e.max_completion_tokens<limit)continue
  const context=e.context_length
  if(!Number.isSafeInteger(context)||context<=limit)continue
  if(Object.keys(p).some(k=>!inactive.has(k)&&(!active.has(k)||price(p[k])===null)))continue
  const input=price(p.prompt),output=price(p.completion)
  if(input===null||output===null)continue
  // Optional categories absent from the endpoint tariff have no separately listed charge.
  const read=Object.hasOwn(p,'input_cache_read')?price(p.input_cache_read):input
  const write=Object.hasOwn(p,'input_cache_write')?price(p.input_cache_write):input
  const reasoning=Object.hasOwn(p,'internal_reasoning')?price(p.internal_reasoning):output
  const fee=Object.hasOwn(p,'request')?price(p.request):0
  const capacity=e.max_prompt_tokens==null?context:Math.min(context,e.max_prompt_tokens)
  if(!Number.isSafeInteger(capacity)||capacity<=0)continue
  const breakdown={entrada:capacity*input,leituraCache:capacity*Math.max(0,read-input),gravacaoCache:capacity*Math.max(0,write-Math.max(input,read)),
   saida:limit*output,raciocinio:limit*Math.max(0,reasoning-output),requisicao:fee}
  const reserve=Object.values(breakdown).reduce((a,b)=>a+b,0)
  if(Number.isFinite(reserve))options.push({tag,context,input,output,read,write,reasoning,fee,breakdown,reserve,reasoningLevels:Array.isArray(levels)?levels:null})
 }
 return options.sort((a,b)=>a.reserve-b.reserve)[0]
}
function estimate(p,u){
 if(!Number.isSafeInteger(u?.input_tokens)||!Number.isSafeInteger(u.output_tokens))return null
 const cached=u.cached_input_tokens??(p.read===p.input?0:null)
 const written=u.cache_write_tokens??(p.write===p.input?0:null)
 const thought=u.reasoning_output_tokens??(p.reasoning===p.output?0:null)
 if([cached,written,thought].some(x=>!Number.isSafeInteger(x)||x<0)||cached+written>u.input_tokens||thought>u.output_tokens)return null
 return (u.input_tokens-cached-written)*p.input+cached*p.read+written*p.write+
  (u.output_tokens-thought)*p.output+thought*p.reasoning+p.fee
}
module.exports={price,quote,estimate}
