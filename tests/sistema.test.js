const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs')
test('chat legado preserva dados e identifica a fala do protagonista',()=>{
 const t={name:'Ana',action:'Espero',changes:[],lines:['Ana','Sistema','Guarda'].map(speaker=>({speaker,text:speaker}))}
 const noop=()=>'',ctx={voicePicker:noop,replyOptions:noop,directionBar:noop,draftKey:noop,sessionStorage:{getItem:noop},c:{name:"Ana",skills:[]},pending:false,db:{title:'Teste',log:[{turn:t},{dice:true,message:'d20'}]},latest:()=>t,list:(a,f)=>a.map(f).join(''),esc:String,speakerLink:String,btn:noop,turnCards:noop,questCards:noop,milestoneCard:noop,requestAnimationFrame:noop,mood:noop,moods:{},engine:'local',fast:false,full:false,music:false,fx:false,volume:1}
 const src=fs.readFileSync('jogo.js','utf8')
 const html=require('vm').runInNewContext(src.slice(src.indexOf('function bubble('),src.indexOf('function insertSkill('))+'chat()',ctx)
 assert.equal(html.match(/line mine/g).length,2)
 assert.match(html,/line speech/);assert.match(html,/d20/);assert.doesNotMatch(html,/Sistema/)
})
test('NPC mantém ficha até Desfazer e rejeita ficha inexistente',()=>{
 const db={system:'dnd',people:[],log:[]}, records=[{kind:'monster',name:'Guard',text:'AC 16'}]
 const build=()=>require('../npc')(db,records,'Lia',[])
 const turn={lines:[{speaker:'Sistema'},{speaker:'Lia'}],world:[{kind:'Pessoa',name:'Lia',monster:'Guard'}]}
 let code
 const res={end(){},writeHead(c){code=c;return this}}
 build().respond(res,turn)
 assert.equal(turn.lines.length,1)
 db.log.push({turn})
 assert.match(build().prompt,/AC 16/)
 const next=structuredClone(turn)
 next.world[0].monster='Inventado'
 build().respond(res,next)
 assert.equal(next.world[0].monster,'Guard')
 db.log.pop()
 next.world[0].monster='Inventado'
 build().respond(res,next)
 assert.equal(code,502)
})
