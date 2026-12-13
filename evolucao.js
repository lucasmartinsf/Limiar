const xpLevels=[0,300,900,2700,6500,14000,23000,34000,48000,64000,85000,100000,120000,140000,165000,195000,225000,265000,305000,355000]
const xpMode=p=>p.progressMode==='xp'
function progress(p){
 const done=new Set(),awards=new Set()
 let target=1
 for(const log of [...db.log].reverse()){
  for(const code of log.explored||(log.turn?.authority?.rewardPlan?[]:log.turn?.explored)||[]){
   done.add(code)
   const caves=[...done].filter(x=>x.startsWith('cave')).length
   const regions=[...done].filter(x=>x.startsWith('region')).length
   if(caves>=2)target=Math.max(target,2)
   if(caves>=5)target=3
   if(regions===4&&!awards.has('wild')){target=Math.min(3,target+1);awards.add('wild')}
  }
 }
 return {done,target:xpMode(p)?xpLevels.filter(x=>x<=Number(p.dnd.xp)).length:target}
}
function progressBar(){
 const {done,target}=progress(c),level=Number(c.level)
 const next=xpLevels[level]
 return '<div class="box"><small>'+(xpMode(c)?'Experiência':'Marcos · Borderlands')+'</small><p>'+(xpMode(c)?esc(c.dnd.xp)+(next?' / '+next:'')+' XP':([...done].filter(x=>x.startsWith('cave')).length+' cavernas · '+[...done].filter(x=>x.startsWith('region')).length+'/4 regiões'))+'</p>'+
 (level===1&&!c.creation?.features?btn('Completar classe','completeOrigin()','class="gold"'):target>level?btn('✦ Subir ao nível '+(level+1),'levelUp()','class="gold"'):'')+' '+btn('Progressão','progressDialog()')+'</div>'
}
const places=[...'ABCDEFGHIJK'].map(x=>'cave'+x).concat([1,2,3,4].map(x=>'region'+x))
function progressDialog(){
 const {done}=progress(c)
 show('<h2>Progressão de '+esc(c.name)+'</h2>'+choose('advanceMode',['Marcos · Borderlands','XP'],xpMode(c)?'XP':'Marcos · Borderlands')+
 '<div id="byXP">'+field('XP a acrescentar · saldo '+c.dnd.xp,0,'id="awardXP" type="number" min="0" max="999999"')+'</div><div id="byPlace"><p>Cavernas totalmente exploradas · 2 levam ao nível 2 e 5 ao nível 3. Um encontro concluído em cada uma das quatro regiões concede um nível, até o 3. Marcos compartilhados pelo grupo.</p><div class="row">'+list(places,x=>'<label><input type="checkbox" value="'+x+'" '+(done.has(x)?'checked disabled':'')+'>'+x.replace('cave','Caverna ').replace('region','Região ')+'</label>')+'</div></div>'+field('Motivo ou encontro','','id="awardReason"'),()=>{
 const p=structuredClone(c),xp=advanceMode.selectedIndex===1
 p.progressMode=xp?'xp':'milestones'
 const explored=xp?[]:[...byPlace.querySelectorAll(':checked:not(:disabled)')].map(x=>x.value)
 if(xp)p.dnd.xp=Number(p.dnd.xp)+Number(awardXP.value)
 change(p.name+' · '+(xp?'XP '+c.dnd.xp+' → '+p.dnd.xp:'Marcos '+explored.join(', '))+' · '+awardReason.value,p,index,db.notes,{explored})
 })
 advanceMode.onchange=()=>{byXP.hidden=!advanceMode.selectedIndex;awardXP.disabled=byXP.hidden;byPlace.hidden=!byXP.hidden}
 advanceMode.onchange()
}
function featureList(job,level,sub){
 const names=job.classFeatures.map(x=>(x.classFeature||x).split('|')).filter(x=>+x[3]===level).map(x=>x[0])
 return catalog.features[job.name].filter(x=>x.level===level&&(x.sub?x.sub===sub:names.includes(x.name)))
}
function chips(items){
 return '<div class="chips">'+list(items,x=>'<button type="button" data-info="'+esc(x.description)+'" onmouseenter="tip(this)" onfocus="tip(this)" onclick="tip(this)" onblur="hideTip()" onmouseleave="hideTip()">✦ '+esc(x.name)+'</button>')+'</div>'
}
let tipTimer
function hideTip(){clearTimeout(tipTimer);tipTimer=setTimeout(()=>document.getElementById('featureTip')?.remove(),220)}
function tip(el){
 clearTimeout(tipTimer)
 document.getElementById('featureTip')?.remove()
 const box=document.createElement('div')
 box.id='featureTip';box.setAttribute('popover','manual')
 box.innerHTML='<h3>'+esc(el.textContent)+'</h3><p>'+esc(el.dataset.info)+'</p>'
 box.onmouseenter=()=>clearTimeout(tipTimer);box.onmouseleave=hideTip;box.onclick=hideTip
 editor.append(box);box.showPopover()
 const r=el.getBoundingClientRect()
 box.style.left=Math.max(8,Math.min(r.left,innerWidth-box.offsetWidth-8))+'px'
 box.style.top=Math.max(8,r.bottom+box.offsetHeight+8<innerHeight?r.bottom+5:r.top-box.offsetHeight-5)+'px'
}
function levelDialog(title,submit){
 show('<h2>'+title+'</h2><div id="levelSummary"></div><div hidden>'+choose('profession',[c.role])+choose('originChoice',[c.dnd.background])+'<div id="choices">'+list(c.dnd.trained.split(',').map(x=>x.trim()),(s,i)=>choose('training'+i,[s]))+'</div></div><div id="classOptions"></div><label>Escolhas adicionais e observações<textarea id="extraChoices"></textarea></label>',submit,'Confirmar')
 editor.querySelector('footer').insertAdjacentHTML('afterbegin','<p id="creationHint"></p>')
 drawClass();updatePreview()
}
function levelPreview(){
 const todo=missingGroup()
 creationHint.textContent=todo?todo.title+' · '+todo.picked.length+'/'+todo.count:'Pronto para confirmar'
 editor.querySelector('footer .gold').disabled=!!todo
 if(forge.level){
  const {hp,slots}=levelGains()
  levelSummary.innerHTML='<div class="box"><small>'+pt(c.role)+' · nível '+c.level+' → '+forge.level+'</small><p>+'+hp+' PV · +1d'+jobNow().hd.faces+' de vida · proficiência +'+(2+Math.floor((forge.level-1)/4))+'</p><p>'+esc(slots)+'</p>'+tableChanges()+'</div>'
 }
}
async function completeOrigin(){
 catalog??=await get('/opcoes')
 forge={repair:true}
 levelDialog('Completar escolhas do nível 1',()=>{
  if(missingGroup())return
  const p=structuredClone(c)
  p.creation??={}
  applyFeatures(p)
  p.dnd.details+='\n'+extraChoices.value
  p.skills=[...new Map(p.skills.map(s=>[s[0],s])).values()]
  change(p.name+' · escolhas do nível 1',p)
 })
}
const levelPick=k=>forge.selected[k]||[]
function scoreOf(k){return Number(c.stats.find(x=>x[0]===abilityNames[k])[1])}
function levelGroups(){
 const n=forge.level,job=jobNow(),name=job.name,groups=[],prior=c.creation?.features||{}
 function group(key,title,count,items){
  if(!(count>0))return []
  const options=items.map(x=>typeof x==='string'?{name:x}:x)
  const selected=levelPick(key).filter(v=>options.some(o=>o.name===v)).slice(0,count)
  forge.selected[key]=selected
  groups.push({key,title,count,options,picked:selected})
  return selected
 }
 const subs=catalog.subclasses[name]
 const sub=n===3?group('sub','Subclasse',1,subs.map(x=>({name:x.shortName,description:featureList(job,3,x.shortName).filter(f=>f.sub).map(f=>f.name).join(' · ')})))[0]:c.dnd.subclass
 forge.sub=sub
 const sc=subs.find(x=>x.shortName===sub)
 const features=featureList(job,n,sub)
 forge.newFeatures=features
 const has=pattern=>features.some(x=>pattern.test(x.name))
 const delta=arr=>{
  if(!arr||Array.isArray(arr))return (arr?.[n-1]||0)-(arr?.[n-2]||0)
  return arr[n]?arr[n]-(Object.entries(arr).filter(([k])=>+k<n).at(-1)?.[1]||0):0
 }
 const knows=x=>c.skills.some(s=>s[0]===x.name)
 const armor=[...job.startingProficiencies.armor||[]]
 if(prior.order?.includes('Protector')||c.dnd.feat.includes('Heavily Armored'))armor.push('heavy')
 if(prior.order?.includes('Warden')||c.dnd.feat.includes('Moderately Armored')||sub==='Valor')armor.push('medium')
 const availableFeat=f=>!f.prerequisite||f.prerequisite.some(r=>(r.level?.level||r.level||0)<=n&&(!r.ability||r.ability.some(a=>Object.entries(a).every(([k,v])=>scoreOf(k)>=v)))&&(!r.spellcasting2020||c.dnd.magic)&&(!r.proficiency||r.proficiency.some(v=>!v.armor||armor.includes(v.armor))))
 forge.increases={}
 if(has(/Ability Score Improvement|Epic Boon/)){
  const feats=catalog.feats.filter(f=>['G','O',...(n>=19?['EB']:[])].includes(f.category)&&availableFeat(f)&&(!knows(f)||f.repeatable))
  const chosen=group('feat','Aumento de atributo ou talento',1,feats)[0]
  const f=feats.find(x=>x.name===chosen)
  if(f?.ability){
   const asi=chosen==='Ability Score Improvement',cap=f.category==='EB'?30:20
   const allowed=asi?keys:[...new Set(f.ability.flatMap(a=>a.choose?.from||Object.keys(a).filter(k=>keys.includes(k))))]
   for(let i=0;i<(asi?2:1);i++){
    const pool=allowed.filter(k=>scoreOf(k)+(forge.increases[k]||0)<cap)
    if(!pool.length)break
    const attr=group('increase'+i,'+1 atributo · '+(i+1),1,pool.map(k=>abilityNames[k]))[0]
    const key=keys.find(k=>abilityNames[k]===attr)
    if(key)forge.increases[key]=(forge.increases[key]||0)+1
   }
  }
 }
 const trained=c.dnd.trained.split(',').map(s=>s.trim())
 if(has(/^Expertise$|^Deft Explorer$|^Scholar$/)){
  const pool=trained.filter(k=>!c.dnd.expert.includes(k)&&(!has(/^Scholar$/)||['arcana','history','investigation','medicine','nature','religion'].includes(k)))
  group('expert','Especialização',Math.min(pool.length,has(/^Expertise$/)?2:1),pool)
 }
 if(has(/^Deft Explorer$/))group('language','Idiomas adicionais',2,['Anão','Élfico','Gigante','Goblin','Orc','Dracônico','Gnômico','Pequenino','Língua de Sinais Comum'])
 if(has(/^Primal Knowledge$/))group('training','Perícia adicional',1,job.startingProficiencies.skills[0].choose.from.filter(s=>!trained.includes(s)))
 const style=has(/^Fighting Style$/)?group('style','Estilo de luta',1,catalog.feats.filter(x=>x.category==='FS'||x.category===(name==='Paladin'?'FS:P':'FS:R')))[0]:null
 const weapons=job.classTableGroups[0],col=weapons.colLabels.indexOf('Weapon Mastery')
 if(col>=0)group('mastery','Novas maestrias',delta(weapons.rows.map(row=>Number(row[col]))),catalog.weapons.filter(w=>!(prior.mastery||[]).includes(w.name)&&(name!=='Barbarian'||w.melee)))
 if(sub==='Battle Master'&&n===3){group('tools','Ferramenta de artesão',1,catalog.tools.filter(t=>!t.instrument));group('training','Perícia adicional',1,job.startingProficiencies.skills[0].choose.from.filter(s=>!trained.includes(s)))}
 if(n===3&&['Lore','Fey Wanderer'].includes(sub)){
  const pool=(sub==='Lore'?Object.keys(proficiency):['deception','performance','persuasion']).filter(k=>!trained.includes(k))
  group('training','Perícias da subclasse',Math.min(pool.length,sub==='Lore'?3:1),pool)
 }
 if(n===3&&sub==='Hunter')group('prey','Presa do caçador',1,['Colossus Slayer','Horde Breaker'])
 if(n===3&&sub==='Beast Master')group('beast','Companheiro primal',1,['Beast of the Land','Beast of the Sea','Beast of the Sky'])
 const inv=[]
 for(const prog of [...job.optionalfeatureProgression||[],...sc?.optionalfeatureProgression||[]]){
  const type=prog.featureType[0]
  const pool=catalog.optional.filter(x=>x.kind===type&&!knows(x)&&(!x.prerequisite?.[0]?.spell||catalog.spells.some(s=>s.damage&&!s.level&&s.classes.includes('Warlock')&&knows(s)))&&(!x.prerequisite||x.prerequisite.some(r=>(r.level?.level||0)<=n&&(!r.optionalfeature||r.optionalfeature.every(v=>c.skills.some(s=>s[0].toLowerCase()===v.split('|')[0]))))))
  const selections=group(type,prog.name,delta(prog.progression),pool)
  if(type==='EI')inv.push(...selections)
 }
 const caster=job.preparedSpellsProgression?job:sc
 const table=(caster?.classTableGroups||caster?.subclassTableGroups||[]).find(g=>g.rowsSpellProgression)?.rowsSpellProgression
 const slotRow=i=>name==='Warlock'?Array.from({length:5},(_,j)=>j+1===job.classTableGroups[0].rows[i][4]?job.classTableGroups[0].rows[i][3]:0):table?.[i]||[]
 forge.slots=slotRow(n-1);forge.oldSlots=slotRow(n-2)
 const max=forge.slots.findLastIndex(x=>x>0)+1
 const spellClass=caster===sc?'Wizard':name
 if(name==='Druid'&&[2,4,8].includes(n)){
  const allowed=n===2?['0','1/8','1/4']:n===4?['0','1/8','1/4','1/2']:['0','1/8','1/4','1/2','1']
  group('wild','Formas selvagens',n===2?4:2,catalog.beasts.filter(b=>allowed.includes(String(b.cr))&&(n>=8||!b.fly)&&!prior.wild?.includes(b.name)))
 }
 const lands=sub==='Land'?sc.additionalSpells:[]
 const terrain=lands.length?(n===3?group('terrain','Terreno preparado',1,lands.map(x=>x.name))[0]:prior.terrain?.[0]):null
 const granted=[job,lands.length?{additionalSpells:lands.filter(x=>x.name===terrain)}:sc].flatMap(x=>(x?.additionalSpells||[]).flatMap(g=>[...g.prepared?.[n]||[],...g.known?.[n]||[]])).filter(x=>typeof x==='string').map(x=>x.split('|')[0].split('#')[0].toLowerCase())
 if(inv.includes('Pact of the Chain'))granted.push('find familiar')
 forge.fixed=catalog.spells.filter(s=>granted.includes(s.name.toLowerCase())).map(s=>s.name)
 const pool=catalog.spells.filter(s=>!knows(s)&&!forge.fixed.includes(s.name))
 const spells=pool.filter(s=>s.classes.includes(spellClass))
 const zero=group('cantrip','Novos truques',delta(caster?.cantripProgression),spells.filter(s=>!s.level))
 if(['Blessed Warrior','Druidic Warrior'].includes(style))group('styleMagic','Truques do estilo',2,pool.filter(s=>!s.level&&s.classes.includes(name==='Paladin'?'Cleric':'Druid')))
 let ready=spells.filter(s=>s.level&&s.level<=max)
 if(name==='Wizard'){
  const book=[...prior.book||[],...prior.savant||[]]
  const added=group('book','Adicionar ao grimório',2,ready.filter(s=>!book.includes(s.name)))
  const school={Abjurer:'A',Diviner:'D',Evoker:'V',Illusionist:'I'}[sub]
  const bonus=ready.filter(s=>s.school===school&&!book.includes(s.name)&&!added.includes(s.name))
  const free=group('savant','Grimório · escola de magia',Math.min(bonus.length,n===3?2:n%2&&n<=17?1:0),bonus)
  ready=ready.filter(s=>[...book,...added,...free].includes(s.name))
 }
 const prepared=group('prepared','Novas magias preparadas',delta(caster?.preparedSpellsProgression),ready)
 if(inv.includes('Lessons of the First Ones'))group('lesson','Talento de origem',1,catalog.feats.filter(f=>f.category==='O'&&!knows(f)))
 if(inv.includes('Pact of the Tome')){
  group('tomeZero','Pacto do Tomo · truques',3,pool.filter(s=>!s.level&&!zero.includes(s.name)))
  group('tomeOne','Pacto do Tomo · rituais',2,pool.filter(s=>s.level===1&&s.ritual&&!prepared.includes(s.name)))
 }
 for(const v of inv.filter(x=>['Agonizing Blast','Repelling Blast','Eldritch Spear'].includes(x))){
  const targets=catalog.spells.filter(s=>!s.level&&s.classes.includes('Warlock')&&(knows(s)||zero.includes(s.name))&&s.damage)
  group(v,'Truque · '+v,1,targets)
 }
 if(name==='Warlock'&&[11,13,15,17].includes(n))group('arcanum','Arcano Místico',1,spells.filter(s=>s.level===(n+1)/2))
 forge.groups=groups
 return groups
}

function tableChanges(){
 const t=jobNow().classTableGroups[0],n=forge.level
 if(!t.rows)return ''
 const fmt=v=>v?.toRoll?'d'+v.toRoll[0].faces:String(v)
 return list(t.colLabels,(label,i)=>{
  const prev=fmt(t.rows[n-2][i]),next=fmt(t.rows[n-1][i])
  return next!==prev?'<p>'+esc(label.replace(/\{@\w+ ([^|}]+).*}/,'$1'))+' · '+esc(prev)+' → '+esc(next)+'</p>':''
 })
}
function levelGains(){
 const n=forge.level,old=mod(scoreOf('con')),con=mod(scoreOf('con')+(forge.increases.con||0))
 const tough=/\btough\b/i.test(c.dnd.feat)?2:levelPick('feat').includes('Tough')?2*n:0
 const hp=Math.max(1,jobNow().hd.faces/2+1+con)+(con-old)*(n-1)+tough+(c.dnd.species==='Dwarf'?1:0)
 const spent={}
 for(const m of String(c.dnd.slots).matchAll(/(\d+)º\s*·\s*(\d+)\s*\/\s*(\d+)/g))spent[m[1]]=Math.max(0,+m[3]-Number(m[2]))
 const slots=forge.slots.map((count,i)=>{
  const used=c.role==='Warlock'?Object.values(spent).reduce((a,b)=>a+b,0):spent[i+1]||0
  return count?(i+1)+'º · '+Math.max(0,count-used)+'/'+count:''
 }).filter(Boolean).join(' | ')
 return {hp,slots}
}
function upgraded(){
 const p=structuredClone(c),a=p.dnd,n=forge.level,{hp,slots}=levelGains()
 p.level=String(n);a.max=Number(a.max)+hp;p.hp=Number(p.hp)+hp
 a.hitDice=n+'d'+jobNow().hd.faces
 if(slots){a.slots=slots;if(!a.magic)a.magic='int'}
 if(forge.sub)a.subclass=forge.sub
 p.creation??={}
 const prior=p.creation.features??={}
 const add=x=>{
  if(!x||p.skills.some(s=>s[0]===x.name))return
  p.skills.push([x.name,x.description||'','',0,'',x.level!=null&&x.classes?(x.level?'Magias':'Truques'):'Classe'])
 }
 forge.newFeatures.forEach(add)
 for(const [k,v] of Object.entries(forge.increases))p.stats.find(x=>x[0]===abilityNames[k])[1]=scoreOf(k)+v
 for(const g of forge.groups){
  const names=g.picked
  prior[g.key]=[...prior[g.key]||[],...names]
  const line=g.title+' · '+names.join(', ')
  if(['expert','training'].includes(g.key)){
   const k=g.key==='training'?'trained':'expert'
   a[k]=[a[k],...names].filter(Boolean).join(', ')
  }else if(g.key==='mastery')a.attacks+='\n'+names.map(v=>v+' · '+catalog.weapons.find(w=>w.name===v).mastery).join('\n')
  else if(['feat','lesson','wild','style','EI','MM','MV:B'].includes(g.key)){
   a.feat+='\n'+line
   names.forEach(v=>add(g.options.find(x=>x.name===v)))
  }else if(['book','savant','prepared','cantrip','tomeOne','tomeZero','styleMagic','arcanum'].includes(g.key)){
   a.spells+='\n'+line
   if(!['book','savant'].includes(g.key))names.forEach(v=>add(catalog.spells.find(s=>s.name===v)))
  }else a.details+='\n'+line
 }
 for(const v of forge.fixed){a.spells+='\nConcedida · '+v;add(catalog.spells.find(s=>s.name===v))}
 if(extraChoices.value)a.details+='\nNível '+n+' · '+extraChoices.value
 return p
}
async function levelUp(){
 if(pending||modal.open||progress(c).target<=Number(c.level))return
 if(Number(c.level)===1&&!c.creation?.features)return completeOrigin()
 catalog??=await get('/opcoes')
 if(!catalog.class.some(x=>x.name===c.role))return alert('Confira o nome da classe na ficha.')
 forge={level:Number(c.level)+1,selected:{}}
 levelDialog('✦ Avanço de nível',()=>{
  if(missingGroup())return
  const p=upgraded()
  change(p.name+' · nível '+p.level+' · '+forge.newFeatures.map(x=>x.name).join(', '),p)
 })
}
function offerLevel(){
 if(dnd()&&!pending&&!modal.open&&progress(c).target>Number(c.level))levelUp()
}
