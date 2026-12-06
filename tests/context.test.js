const test=require('node:test')
const assert=require('node:assert/strict')
const {indexAdventure,retrieve}=require('../src/borderlands')
const chunks=indexAdventure([{}, {name:'Caves / B: Mephit'}, {name:'Keep Gatehouse'}],JSON.stringify)
test('Portuguese location and budget',()=>{
 assert.match(retrieve(chunks,'portão','',15),/^Keep Gatehouse/)
 assert.equal(retrieve(chunks,'portão','',15).length,15)
})
test('explicit cave overrides previous location',()=>{
 assert.match(retrieve(chunks,'caverna B','Keep',20),/^Caves/)
})
test('empty campaign atlas',()=>{
 assert.deepEqual(require('../mundo')({people:[],log:[]}).records,[])
})
