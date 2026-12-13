const test=require('node:test')
const assert=require('node:assert/strict')
const {resolve,proof,validCommit}=require('../autoridade')
const {fixture}=require('../ai/scenarios')
const {run}=require('../ai/lab')
const {registry}=require('../ai/providers')
const origin='Ponte Cinza'
const context={origin,atlas:{records:[]},index:0,version:'v1',outside:false}
const db={people:[{scene:origin}]}
const visit=(name,note)=>({kind:'Lugar',name,status:'Visitado',note})

test('variação de título conserva ID e a proposta original',()=>{
 const t=structuredClone(fixture)
 t.scene='PONTE CINZA — Anoitecer'
 t.world=[visit(t.scene,'O sol se põe.')]
 resolve(t,context)
 assert.equal(t.authority.proposed.scene,'PONTE CINZA — Anoitecer')
 assert.equal(t.authority.proposed.visits[0].name,t.authority.proposed.scene)
 assert.equal(t.scene,origin)
 assert.equal(t.world[0].entityId,t.authority.locationId)
 assert.equal(t.authority.requiresApproval,false)
})
test('chegada exige justificativa, narrativa, aprovação e versão corretas antes de gravar',()=>{
 const t=structuredClone(fixture),trip={...context,action:'Vou até a Torre.'}
 t.lines[0].text='Você chega à Torre.'
 assert.throws(()=>resolve(t,trip),/chegada/)
 t.world=[visit('Torre','')]
 assert.throws(()=>resolve(t,trip),/justificativa/)
 t.world[0].note='A ponte levadiça foi baixada.'
 assert.throws(()=>resolve(t,context),/jogador/)
 resolve(t,trip)
 t.authority.signature=proof(t)
 const next={people:[{scene:'Torre'}]}
 assert.equal(validCommit(t,db,next,'v1'),false)
 t.authority.approved=true
 assert.equal(validCommit(t,db,next,'v1'),true)
 assert.equal(validCommit(t,db,next,'v2'),false)
 t.lines[0].text='A estrada termina no porto.'
 assert.equal(validCommit(t,db,next,'v1'),false)
})
test('Lab preserva baseline e acusa contradição narrativa nos dois contratos via MockProvider',async t=>{
 t.mock.method(registry.get('mock'),'generate',async req=>{
  const output=structuredClone(req.fixture)
  output.lines[0].text='A ponte está aberta.'
  return {output,usage:{input_tokens:1,output_tokens:2,reasoning_output_tokens:0}}
 })
 const batch=await run({confirm:true,scenario:'Continuidade',contract:'both',variant:'short',budget:0,
  targets:[{provider:'mock',model:'mock'}],limit:512,context:4096},new AbortController().signal)
 assert.equal(batch.records.length,2)
 const [old,newer]=batch.records
 assert.equal(old.schemaVersion,'turno-original')
 assert.equal(Object.hasOwn(newer.output,'scene'),false)
 assert.equal(newer.normalized.scene,origin)
 for(const r of batch.records){
  assert.equal(r.checks.before,true)
  assert.equal(r.checks.after,true)
  assert.equal(r.checks.narrative,false)
  assert.equal(r.passed,false)
 }
})
