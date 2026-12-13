function clean(value,secrets){
 if(typeof value!=='string')return null
 let text=value
 for(const secret of secrets.filter(Boolean))text=text.replaceAll(secret,'[omitido]')
 return text.replace(/(?:authorization|api[-_ ]?key|password|secret|token)\s*["']?\s*[:=]\s*["']?(?:Bearer\s+)?[^\s"',;}]+/gi,'[credencial omitida]')
  .replace(/\bBearer\s+[^\s",;]+|\bsk-[\w-]+|https?:\/\/[^\s]+|[\w.+-]+@[\w.-]+\.\w+/gi,'[omitido]')
  .replace(/(?:prompt|messages|input|request body|content)\s*["']?\s*[:=][\s\S]*/i,'[conteúdo omitido]')
  .replace(/[\u0000-\u001f]/g,' ').slice(0,600)
}
function diagnostic(httpStatus,error,secrets){
 const code=Number.isInteger(error?.code)?error.code:httpStatus
 let upstream
 try{const raw=JSON.parse(error?.metadata?.raw);upstream=raw?.error?.message??raw?.message}catch{}
 const message=clean(error?.message,secrets)
 const detail=clean(upstream,secrets)
 const words=[message,detail].filter(Boolean).join(' ')
 let category='rejeição do provedor'
 if(code===402||/max_price|insufficient credits|budget exceeded/i.test(words))category='orçamento'
 else if(code===401||code===403)category='autenticação ou permissão'
 else if(code===429||code===413||/context length exceeded/i.test(words))category='limite'
 else if(code===400||code===422||/unsupported|support.*param|parameter|reasoning.effort/i.test(words))category='parâmetros incompatíveis'
 else if(code===404||code===408||code>=500)category='indisponibilidade'
 return {httpStatus,code,category,message,detail}
}
module.exports=diagnostic
