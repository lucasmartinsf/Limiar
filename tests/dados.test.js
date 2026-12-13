const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const read=file=>require('node:fs').readFileSync(__dirname+'/../'+file,'utf8')

test('Rolagem livre desenha o modelo e confirma o conjunto uma vez',async()=>{
 const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})}, {get:(o,k)=>o[k]??(()=>{})})
 const diceTray={set innerHTML(html){
  this.children=Array.from(html.matchAll(/<canvas/g),()=>({tagName:'CANVAS',width:400,getContext:()=>ctx}))
 }}
 const saved=[]
 const env=vm.createContext({version:"1",modal:{close(){}},render(){},alert:assert.fail,diceTray,formula:{},reason:{},field:String,esc:String,sign:String,
  show:(_,fn)=>{env.submit=fn;env.editor={}},c:{name:'Teste'},index:0,db:{},verdict:{},
  crypto:require('node:crypto').webcrypto,performance,matchMedia:()=>({matches:true}),
  requestAnimationFrame:f=>f(0),setTimeout:f=>f(),change:(...args)=>saved.push(args.at(-1).roll)})
 const dialog=read('jogo.js').match(/function diceDialog\(\)\{[\s\S]*?\n\}/)[0]
 const models=vm.runInContext(read('dados.js')+'\n'+dialog+'\ndieModels',env)
 env.requestRoll=async intent=>{
  const roll=require("../rolagens").resolveDice(intent.count,intent.sides,intent.mode,intent.bonus,"manual")
  saved.push(roll);return {roll}
 }
 for(const sides of [4,6,8,10,20,12]){
  if(sides!==12)assert.equal(models[sides].length,sides)
  env.diceDialog()
  env.formula.value='2d'+sides+'+3'
  env.submit()
  const event={target:diceTray.children[1]}
  const rolling=diceTray.onclick(event)
  diceTray.onclick(event)
  await rolling
  assert.equal(saved.length,1)
  const roll=saved.pop()
  assert.equal(roll.sides,sides)
  assert.equal(roll.total,roll.dice[0]+roll.dice[1]+3)
 }
})
