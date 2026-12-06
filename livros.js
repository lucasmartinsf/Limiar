const fs=require('fs')
const root='biblioteca/data/'
const read=file=>JSON.parse(fs.readFileSync(root+file))
const records=[],options={class:[],race:[],background:[]}
function clean(v){
 if(typeof v==='string')return v.replace(/\{@\w+ ([^{}]+)\}/g,(_,s)=>s.split('|')[2]||s.split('|')[0])
 if(Array.isArray(v))return v.map(clean).join('\n')
 if(v&&typeof v==='object')return Object.entries(v).filter(([k])=>!['type','id','page','source','image','images','hasFluffImages'].includes(k)).map(([k,x])=>(['entries','name','items','entry'].includes(k)?'':k+' · ')+clean(x)).join('\n')
 return String(v)
}
const sources=['XPHB','XDMG','XMM','HotB']
for(const file of [...fs.readdirSync(root).filter(n=>n.endsWith('.json')),...fs.readdirSync(root+'class').filter(n=>n.startsWith('class-')).map(n=>'class/'+n),'spells/spells-xphb.json','bestiary/bestiary-xmm.json','bestiary/bestiary-hotb.json']){
 if(!fs.existsSync(root+file))continue
 for(const [kind,entries] of Object.entries(read(file))){
  if(!Array.isArray(entries))continue
  for(const x of entries){
   if(!x?.name||!sources.includes(x.source))continue
   if(Object.hasOwn(options,kind)&&x.source==='XPHB')options[kind].push(x)
   records.push({kind,name:x.name,source:x.source,page:x.page,text:clean(x)})
  }
 }
}
const adventure=read('adventure/adventure-hotb.json').adventureData[0].data
for(const source of sources){
 const chapters=source==='HotB'?adventure:read('book/book-'+source.toLowerCase()+'.json').bookData[0].data
 function index(x){
  if(x.name&&x.entries)records.push({kind:'Livro',name:x.name,source,page:x.page,text:clean(x)})
  for(const child of x.entries||[])index(child)
 }
 chapters.forEach(index)
}
options.maps=fs.readdirSync('mapas').filter(n=>n.includes('map'))
options.count=records.length
const chapters=adventure.map(clean)
const names=new Set(Array.from(JSON.stringify(adventure).matchAll(/\{@creature ([^|}]+)/gi),m=>m[1].toLowerCase()))
const monsters=records.filter(r=>r.kind==='monster'&&names.has(r.name.toLowerCase())).map(r=>r.text)
function context(db,index,action,turn){
 const p=db.people[index]
 const q=[action,turn?.scene,p.scene,p.role,p.dnd?.species,p.dnd?.background,p.items,p.skills.map(s=>s[0])].join(' ').toLowerCase()
 const refs=records.filter(r=>r.kind!=='Livro'&&q.includes(r.name.toLowerCase())).map(r=>r.text.slice(0,3500))
 return [...chapters.slice(0,8),...monsters,refs.join('\n').slice(0,26000)].join('\n')
}
module.exports={options,records,context}
