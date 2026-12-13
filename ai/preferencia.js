const {registry}=require('./providers')
const efforts={codex:['default','low','medium','high'],local:['default','none','low','medium','high'],openrouter:['default','none','low','medium','high'],mock:['default']}
function validate(p){
 if(!p||Object.keys(p).sort().join()!=='effort,model,provider'||typeof p.provider!=='string'||!Object.hasOwn(efforts,p.provider)||!efforts[p.provider].includes(p.effort)||
    typeof p.model!=='string'||!/^[-\w.][\w./:-]{0,149}$/.test(p.model)||p.provider==='openrouter'&&(!/^[\w.-]+\/[\w.:-]+$/.test(p.model)||['openrouter/auto','openrouter/free','openrouter/bodybuilder'].includes(p.model)||p.model.endsWith(':online')))
  throw Object.assign(Error('Provedor, modelo ou esforço inválido.'),{code:'CHECK'})
 return p
}
function options(){return Object.entries(efforts).map(([provider,levels])=>({provider,efforts:levels,model:registry.get(provider).model('normal')}))}
module.exports={validate,options}
