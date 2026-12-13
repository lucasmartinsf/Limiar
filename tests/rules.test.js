const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const load=file=>fs.readFileSync(require.resolve('../'+file),'utf8')
test('temporary HP absorbs damage before regular HP',()=>{
 const db={system:'dnd',people:[{name:'Test',hp:9,dnd:{temp:4}}]}
 const result=require('../dano').calculate(db,{id:crypto.randomUUID(),target:'actor:0',source:'manual',amount:7})
 assert.equal(result.hp,6)
 assert.equal(result.temp,0)
 assert.equal(db.people[0].hp,9)
})
test('XP thresholds and repeated cave visits',()=>{
 const context={db:{log:[{explored:['caveA','caveA']}]}}
 vm.runInNewContext(load('evolucao.js'),context)
 assert.equal(context.progress({}).target,1)
 for(const [xp,level] of [[299,1],[300,2],[900,3]])assert.equal(context.progress({progressMode:'xp',dnd:{xp}}).target,level)
})
