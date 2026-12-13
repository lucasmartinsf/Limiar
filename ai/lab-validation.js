const {valid}=require('./gateway')
const {resolve}=require('../autoridade')
const full=require('../turno.json')

module.exports=function assess(row,scenario){
 const snap=row.snapshot
 row.schemaVersion=snap.schemaVersion??'turno-original'
 row.normalized=null
 row.decisions={proposed:[],accepted:[],rejected:[],pending:[]}
 const checks=row.checks={before:null,after:null,state:null,narrative:null,review:snap.human}
 let original=row.output
 if(!original&&typeof row.trace.raw==='string'){
  try{original=JSON.parse(row.trace.raw)}catch{checks.before=false;return}
 }
 if(!original)return
 checks.before=valid(original,snap.schema)
 if(!checks.before||!row.output)return
 const candidate=structuredClone(original)
 const continuity=snap.scenario==='Continuidade'
 const origin=continuity?'Ponte Cinza':''
 const visits=candidate.world.filter(f=>f.kind==='Lugar'&&f.status==='Visitado')
 if(row.schemaVersion==='engine-1')candidate.scene=visits[0]?.name??origin
 const decisions=row.decisions
 for(const field of ['scene','world','changes','explored','check','used','milestone','xpAward','dndUpdates','combat','rapport']){
  if(!Object.hasOwn(original,field))continue
  const values=Array.isArray(original[field])?original[field]:[original[field]]
  for(const value of values.filter(Boolean))decisions.proposed.push({field,value})
 }
 const location=p=>p.field==='scene'||p.field==='world'&&p.value.kind==='Lugar'&&p.value.status==='Visitado'||p.field==='changes'&&p.value.field==='scene'
 decisions.pending=decisions.proposed.filter(p=>!location(p))
 // No scenario defines an initial location except Continuidade.
 const established=continuity||visits.length>0
 try{
  resolve(candidate,{origin:established?origin:candidate.scene,atlas:{records:[]},outside:false,index:0,version:'lab'})
  if(candidate.authority.discarded.length)throw Error('Proposta espacial descartada pela mesa: '+candidate.authority.discarded.join(', '))
  if(candidate.authority.reviewNarrative)throw Error('A narrativa sugere deslocamento não confirmado.')
  if(candidate.authority.requiresApproval)throw Error('O cenário não autoriza a chegada proposta.')
  if(established)decisions.accepted=decisions.proposed.filter(location)
  else decisions.pending.push(...decisions.proposed.filter(location))
  delete candidate.authority
  for(const fact of candidate.world)delete fact.entityId
  checks.after=valid(candidate,full)
  checks.state=established?checks.after:null
  if(checks.after)row.normalized=candidate
 }catch(e){
  decisions.rejected=decisions.proposed.filter(location).map(p=>({...p,reason:e.message}))
  checks.state=false
  checks.reason=e.message
 }
 const rawPass=!!scenario[3]({...original,scene:original.scene??visits[0]?.name??origin})
 checks.scenarioCriterion=rawPass
 const prose=original.lines.filter(l=>l.speaker.toLowerCase()==='narrador').map(l=>l.text).join(' ')
 const contradiction=continuity&&/\b(?:você (?:atravessa|atravessou) a ponte|(?:a ponte|a passagem) (?:está|foi) (?:aberta|liberada))\b/iu.test(prose)
 checks.narrative=contradiction||(!rawPass&&['Autonomia','Conhecimento','Diálogo'].includes(snap.scenario))?false:null
 row.passed=rawPass&&!!row.normalized&&!contradiction
}
