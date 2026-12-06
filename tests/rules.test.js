const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const load=file=>fs.readFileSync(require.resolve('../'+file),'utf8')
test('temporary HP absorbs damage before regular HP',()=>{
 const context={location:{search:''},structuredClone,c:{name:'Test',hp:9,dnd:{temp:4}},field:()=>'',show:(_,apply)=>apply(),damageValue:{value:'7'},change:(_,p)=>{assert.equal(p.hp,6);assert.equal(p.dnd.temp,0)}}
 vm.runInNewContext(load('portal.js')+'\ndamageDialog()',context)
 assert.equal(context.c.hp,9)
})
test('XP thresholds and repeated cave visits',()=>{
 const context={db:{log:[{explored:['caveA','caveA']}]}}
 vm.runInNewContext(load('evolucao.js'),context)
 assert.equal(context.progress({}).target,1)
 for(const [xp,level] of [[299,1],[300,2],[900,3]])assert.equal(context.progress({progressMode:'xp',dnd:{xp}}).target,level)
})
