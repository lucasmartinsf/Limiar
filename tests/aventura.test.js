const test=require('node:test'),assert=require('node:assert/strict')
const ui={db:{people:[{name:'Ana'}]},recordIndex:()=>-1}
require('vm').runInNewContext(require('fs').readFileSync('aventura.js','utf8'),ui)
test('marcos independentes, limites, duplicatas e romance opcional',()=>{
 const v={friendship:24,romance:98},p={relations:{'npc:lia':v}}
 const r={name:'Lia',reason:'Confiança',friendship:20,romance:5}
 const t={lines:[{speaker:'Lia'}],world:[],rapport:[r,r]}
 assert.equal(ui.updateRelations(p,t).length,1)
 assert.equal(v.friendship,29);assert.equal(v.romance,98)
 v.enabled=true;r.friendship=-5
 assert.equal(ui.updateRelations(p,t).length,2);assert.equal(v.romance,100)
})
test('mochila não duplica itens e preserva ficha anterior',()=>{
 const p={items:'2 × Anel',equipment:{'Anel esquerdo':'Anel','Anel direito':'Anel'}}
 assert.equal(Object.keys(ui.cleanEquipment(p).equipment).length,2)
 assert.equal(Object.keys(ui.cleanEquipment({...p,items:'Anel'}).equipment).length,1)
 assert.equal(Object.keys(p.equipment).length,2)
})
test('escolha explícita prevalece, mantém recompensa e desfaz junto do turno',()=>{
 const f={kind:'Missão',name:'Entrega',giver:'Bartho',reward:'5 GP',status:'Oferecida'}
 const turn={world:[{...f,status:'Aceita'}],lines:[]}
 ui.confirmQuest(turn,{name:f.name,status:'Adiada'})
 const db={people:[],log:[{turn},{turn:{lines:[],world:[f]}}]}
 const quest=()=>require('../mundo')(db).records.find(r=>r.kind==='Missão')
 assert.equal(quest().status,'Adiada');assert.equal(quest().reward,'5 GP')
 db.log.unshift({turn:{lines:[],world:[{...f,status:'Recusada'}]}})
 assert.equal(quest().status,'Recusada')
 db.log.splice(0,2);assert.equal(quest().status,'Oferecida')
})

test('P1.1a · texto legado e lista estruturada produzem a mesma mochila e contexto compacto',()=>{
 const {gearCounts,compactItems}=require('../aventura')
 const equipment={'Mão principal':'Anel'}
 const text={dnd:{},equipment,items:'2 × Anel, Corda\nAnel\nMapa\nChave'}
 const structured={dnd:{},equipment,items:[{name:'Anel',quantity:2},'Corda',['Anel',1],'Mapa',{name:'Chave',count:1},{name:'Oculto',hidden:true}]}
 const original=structuredClone(structured)
 for(const p of [text,structured]){
  assert.deepEqual([...gearCounts(p)],[['Anel',3],['Corda',1],['Mapa',1],['Chave',1]])
  assert.deepEqual(compactItems(p,'Uso a chave e o anel','dnd'),['3 × Anel','Chave','Corda','Mapa'])
 }
 assert.deepEqual(structured,original)
 assert.deepEqual([...gearCounts({items:'Pena, azul\n- Giz'})],[['Pena, azul',1],['Giz',1]])
})

test('atlas reaberto distingue homônimos e recupera o nome anterior ao desfazer',()=>{
 const world=require('../mundo')
 const row=(id,name)=>({worldEdit:{kind:'Pessoa',entityId:id,name}})
 const db={people:[],log:[row('b','Lia'),row('a','Lia'),row('a','Guia')]}
 const records=world(JSON.parse(JSON.stringify(db))).records
 assert.equal(world.namedEntities(records,'Pessoa','Lia').length,2)
 assert.deepEqual(world.namedEntities(records,'Pessoa','Guia').map(r=>r.entityId),['a'])
 db.log.splice(0,2)
 assert.equal(world(db).records[0].name,'Guia')
})
