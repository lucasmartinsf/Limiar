const fs=require('fs')
const root='biblioteca/data/'
const read=file=>JSON.parse(fs.readFileSync(root+file))
const monsterSheets=new Map()
const records=[],options={class:[],race:[],background:[]}
function clean(v){
 if(typeof v==='string')return v.replace(/\{@filter ([^|}]+)[^}]*\}/g,'$1').replace(/\{@\w+ ([^{}]+)\}/g,(_,s)=>s.split('|')[2]||s.split('|')[0])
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
   if(kind==='monster')monsterSheets.set(x.name.toLowerCase(),x)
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
const {indexAdventure,retrieve}=require('./src/borderlands')
const chunks=indexAdventure(adventure,clean)
function context(db,index,action,turn,full=false,fast=false){
 const p=db.people[index]
 const q=[action,turn?.scene,p.scene,p.role,p.dnd?.species,p.dnd?.background,p.items,p.skills.map(s=>s[0])].join(' ').toLowerCase()
 if(!full){
  const scene=[turn?.scene,p.scene,turn?.action].filter(Boolean).join(' ')
  const excerpt=retrieve(chunks,action,scene,fast?14000:25000)
  const direct=(action+' '+scene).toLowerCase()
  const nearby=excerpt.toLowerCase()
  const refs=records.filter(r=>r.kind!=='Livro').map(r=>{
   const name=r.name.toLowerCase()
   return {r,score:direct.includes(name)?3:r.kind==='monster'&&nearby.includes(name)?2:q.includes(name)?1:0}
  }).filter(x=>x.score).sort((a,b)=>b.score-a.score).map(x=>x.r.text.slice(0,3000))
  return [chapters[0],excerpt,refs.join('\n').slice(0,fast?8000:14000)].join('\n')
 }
 const refs=records.filter(r=>r.kind!=='Livro'&&q.includes(r.name.toLowerCase())).map(r=>r.text.slice(0,3500))
 return [...chapters.slice(0,8),...monsters,refs.join('\n').slice(0,26000)].join('\n')
}
module.exports={options,records,context}

const spellSources=read('generated/gendata-spell-source-lookup.json').xphb
const baseItems=read('items-base.json').baseitem.filter(x=>x.source==='XPHB')
module.exports.combatBooks={weapons:baseItems,monsters:monsterSheets,classes:options.class}
const describe=x=>({name:x.name,description:clean(x.entries)})
options.spells=read('spells/spells-xphb.json').spell.map(x=>({
 ...describe(x),school:x.school,damage:!!x.damageInflict,level:x.level,ritual:!!x.meta?.ritual,
 classes:Object.keys(spellSources[x.name.toLowerCase()]?.class?.XPHB||{}),
 description:clean({time:x.time,range:x.range,components:x.components,duration:x.duration,entries:x.entries})
}))
options.weapons=baseItems.filter(x=>x.mastery&&!['Staff','Wooden Staff'].includes(x.name)).map(x=>({
 name:x.name,mastery:x.mastery[0].split('|')[0],melee:x.type.startsWith('M|'),
 rogue:x.weaponCategory==='simple'||x.property?.some(p=>['F','L'].includes(String(p.property||p).split('|')[0]))
}))
options.styles=read('feats.json').feat.filter(x=>x.source==='XPHB'&&x.category==='FS').map(describe)
options.invocations=read('optionalfeatures.json').optionalfeature.filter(x=>x.source==='XPHB'&&x.featureType.includes('EI')&&!x.prerequisite).map(describe)
options.tools=baseItems.filter(x=>['INS','AT'].includes(x.type?.split('|')[0])).map(x=>({name:x.name,instrument:x.type.startsWith('INS')}))

options.features={}
options.subclasses={}
for(const c of options.class){
 const data=read('class/class-'+c.name.toLowerCase()+'.json')
 const features=[...data.classFeature,...data.subclassFeature].filter(x=>x.source==='XPHB'&&x.classSource==='XPHB')
 options.features[c.name]=features.map(x=>({...describe(x),level:x.level,sub:x.subclassShortName}))
 options.subclasses[c.name]=data.subclass.filter(x=>x.source==='XPHB'&&x.classSource==='XPHB')
}
options.feats=read('feats.json').feat.filter(x=>x.source==='XPHB').map(x=>({...describe(x),ability:x.ability,category:x.category,prerequisite:x.prerequisite,repeatable:x.repeatable}))
options.optional=read('optionalfeatures.json').optionalfeature.filter(x=>x.source==='XPHB').map(x=>({...describe(x),kind:x.featureType[0],prerequisite:x.prerequisite}))

options.beasts=read('bestiary/bestiary-xmm.json').monster.filter(x=>(x.type.type||x.type)==='beast'&&!x.type.swarmSize).map(x=>({name:x.name,cr:x.cr?.cr||x.cr,fly:!!x.speed?.fly,description:clean(x)}))
