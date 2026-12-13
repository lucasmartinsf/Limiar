async function diagnose(model,trace,signal){
 const get=async(path,body)=>{
  try{
   const r=await fetch('http://127.0.0.1:11434/api/'+path,{redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(4000)]),
    ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
   if(r.ok)return await r.json()
  }catch{}
  return {}
 }
 const [show,ps]=await Promise.all([get('show',{model}),get('ps')])
 const running=ps.models?.find(m=>[model,model+':latest',trace.actualModel].filter(Boolean).includes(m.name||m.model))
 const loaded=running?.context_length??null
 const trained=Object.entries(show.model_info||{}).find(([key])=>key.endsWith('.context_length'))?.[1]??null
 const {num_ctx,num_predict}=trace.payload.options
 const estimated=Math.ceil(trace.payload.messages.reduce((n,m)=>n+m.content.length,0)/3)
 const window=loaded??num_ctx
 const warnings=[]
 if(!loaded)warnings.push('Janela carregada desconhecida.')
 if(loaded&&loaded!==num_ctx)warnings.push('Janela carregada difere da solicitada.')
 if(trained&&window>trained)warnings.push('Janela excede o contexto declarado pelo modelo.')
 if(Math.max(estimated,trace.usage?.input_tokens||0)+num_predict>=window)warnings.push('Risco de truncamento do contexto.')
 if(trace.finish==='length')warnings.push('Geração interrompida pelo limite.')
 const template=show.template||''
 if(!template)warnings.push('Template indisponível.')
 else if(!template.includes('.Messages')&&!(template.includes('.Prompt')&&template.includes('.System')))warnings.push('Template pode ignorar mensagens ou instruções.')
 return {loaded,trained,estimated,quantization:running?.details?.quantization_level??show.details?.quantization_level??null,
  digest:running?.digest,template,defaults:show.parameters,warnings}
}
module.exports=diagnose
