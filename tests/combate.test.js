const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
for(const mode of ['grid','story'])test('Confronto com guarda · '+mode,async()=>{
 const storage={getItem(){},setItem(){},removeItem(){}}
 const c={name:'Heroína',skills:[]},db={people:[c],log:[]},queue=[]
 const ctx=vm.createContext({mode,db,c,index:0,page:6,campaignQuery:'',localStorage:storage,sessionStorage:storage,
 structuredClone,crypto,AbortController,setInterval,clearInterval,version:'1',regions:[],intent:'Jogar',
 document:{getElementById:()=>({value:mode}),body:{append(){}},createElement:()=>({firstChild:{},querySelector:()=>({}),remove(){}})},
 actionText:{value:'Aproximo-me'},app:{},modal:{},render(){},show:(html,fn)=>fn(),alert:assert.fail,
 esc:String,list:(a,f)=>a.map(f).join(''),dnd:()=>false,offerLevel(){},draftKey:()=>'', 
 saveOperation:async(_,command)=>require('../encontro').apply(db,command,'1','1'),
 requestRoll:async intent=>require('../rolagens').applyRoll(db,JSON.parse(JSON.stringify(intent)),'1','1',()=>10),
 change:async(m,p,i,n,x,b)=>{db.board=b;db.log.unshift(x)},
 fetch:async()=>({ok:true,json:async()=>({authority:{base:'1'},...queue.shift()})})})
 const run=s=>vm.runInContext(s,ctx)
 for(const f of ['combate.js','painel.js','jogo.js'])run(fs.readFileSync(f,'utf8'))
 run("cue=()=>{};chat=()=>'<textarea></textarea>';syncTurn=()=>c;Math.random=()=>0.5")
 queue.push({mood:'Combate',combat:{participants:[{name:'Guarda',enemy:true}]}})
 await run('sendTurn()')
 assert.equal(ctx.page,mode==='grid'?8:6)
 assert.equal(run('arena()').includes('moveToken('),mode==='grid')
 await run('initiative()')
 queue.push({combat:{action:'Defesa'}})
 await run('sendTurn()')
 assert.throws(()=>run("resolveCombat(board(),{combat:{action:'Outra'}})"))
 queue.push({combat:{action:'Ataca',bonus:'Marca',movement:'Avança',done:true,cell:mode==='grid'?42:null}})
 await run('advance()')
 assert.equal(db.board.round,2)
 assert.equal(db.board.active,0)
 assert.match(db.log[0].turn.combatSummary,/Guarda.*Ataca.*Marca.*Avança/)
 assert.equal(db.board.tokens[1].cell,mode==='grid'?42:31)
 db.board=db.log[0].previousBoard
 assert.equal(db.board.active,1)
 assert.equal(run('resolveCombat(board(),{check:{}}).active'),1)
 assert.throws(()=>run('resolveCombat(board(),{combat:{done:true}})'))
 assert.throws(()=>run("resolveCombat(board(),{combat:{action:'Ataca',done:true,cell:53}})"))
})
