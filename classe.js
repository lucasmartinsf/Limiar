const masteryText={Cleave:'Ataque um segundo alvo próximo.',Graze:'Cause dano reduzido ao errar.',Nick:'Inclua o ataque extra da propriedade Leve na ação Atacar.',Push:'Empurre o alvo.',Sap:'Imponha desvantagem ao próximo ataque do alvo.',Slow:'Reduza o deslocamento do alvo.',Topple:'Force uma salvaguarda para derrubar.',Vex:'Ganhe vantagem no próximo ataque contra o alvo.'}
function classGroups(){
 const job=jobNow(),name=job.name,bg=bgNow()
 const cache=forge.picks??={}
 const state=cache[name]??={}
 const groups=[]
 function group(key,title,count,items){
  if(!count)return []
  const options=items.map(item=>typeof item==='string'?{name:item}:item)
  const picked=(state[key]||[]).filter(n=>options.some(x=>x.name===n)).slice(0,count)
  state[key]=picked
  groups.push({key,title,count,options,picked})
  return picked
 }
 const spells=(cl,level)=>catalog.spells.filter(s=>s.level===level&&s.classes.includes(cl))
 const jobSkills=[...trainedBy(bg),...Array.from(choices.querySelectorAll('[id^=training]'),x=>x.value)]
 if(name==='Fighter')group('style','Estilo de luta',1,catalog.styles)
 if(['Fighter','Barbarian','Rogue','Ranger','Paladin'].includes(name)){
  group('mastery','Maestrias de arma',name==='Fighter'?3:2,catalog.weapons.filter(w=>name==='Barbarian'?w.melee:name==='Rogue'?w.rogue:true).map(w=>({...w,description:masteryText[w.mastery]})))
 }
 if(name==='Rogue'){
  group('expert','Especialização em perícias',2,[...new Set(jobSkills)])
  group('language','Idioma adicional · além da Gíria de Ladrão',1,['Dracônico','Anão','Élfico','Gigante','Gnômico','Goblin','Pequenino','Orc','Língua de Sinais Comum','Abissal','Celestial','Subcomum','Fala Profunda','Druídico','Infernal','Primordial','Silvestre'])
 }
 if(name==='Bard')group('tools','Instrumentos musicais',3,catalog.tools.filter(t=>t.instrument))
 if(name==='Monk')group('tools','Ferramenta de artesão ou instrumento',1,catalog.tools)
 let extra=0
 if(name==='Cleric'||name==='Druid'){
  const divine=name==='Cleric'
  const order=group('order',divine?'Ordem divina':'Ordem primal',1,[
   {name:divine?'Protector':'Warden',description:'Armas marciais e armaduras '+(divine?'pesadas.':'médias.')},
   {name:divine?'Thaumaturge':'Magician',description:'Um truque adicional. Bônus de Sabedoria (mínimo +1) em Arcanismo e '+(divine?'Religião.':'Natureza.')}
  ])
  if(['Thaumaturge','Magician'].includes(order[0]))extra=1
 }
 const invocation=name==='Warlock'?group('invocation','Invocação mística',1,catalog.invocations)[0]:null
 const fixed=name==='Ranger'?["Hunter's Mark"]:name==='Druid'?['Speak with Animals']:invocation==='Pact of the Chain'?['Find Familiar']:[]
 const known=group('cantrip','Truques da classe',(job.cantripProgression?.[0]||0)+extra,spells(name,0))
 let available=spells(name,1).filter(s=>!fixed.includes(s.name))
 if(name==='Wizard'){
  const book=group('book','Grimório · 1º círculo',6,available)
  available=available.filter(s=>book.includes(s.name))
 }
 const prepared=group('prepared','Magias preparadas · 1º círculo',job.preparedSpellsProgression?.[0],available)
 const origin=feat(bg).split('; ')[1]
 let originSpells=[]
 if(origin){
  const cl=origin[0].toUpperCase()+origin.slice(1)
  group('originAbility','Iniciado em magia · atributo',1,['Inteligência','Sabedoria','Carisma'])
  originSpells=[...group('originZero','Truques do antecedente · '+pt(cl),2,spells(cl,0).filter(s=>!known.includes(s.name))),
   ...group('originOne','Magia do antecedente · '+pt(cl),1,spells(cl,1))]
 }
 if(invocation==='Pact of the Tome'){
  const pool=catalog.spells.filter(s=>![...known,...prepared,...originSpells].includes(s.name))
  group('tomeZero','Pacto do Tomo · truques',3,pool.filter(s=>!s.level))
  group('tomeOne','Pacto do Tomo · rituais',2,pool.filter(s=>s.level&&s.ritual))
 }
 forge.fixed=fixed
 forge.groups=groups
 return groups
}
function drawClass(key){
 const groups=forge.level?levelGroups():classGroups()
 const active=groups.find(g=>g.key===key)||groups.find(g=>g.count!==g.picked.length)||groups[0]
 classOptions.innerHTML='<h3>'+pt(jobNow().name)+' · nível '+(forge.level||1)+'</h3>'+chips(forge.level?forge.newFeatures:featureList(jobNow(),1))+(forge.fixed.length?'<p>Concedida automaticamente · '+esc(forge.fixed.join(', '))+'</p>':'')+
 list(groups,g=>'<details class="pickGroup" '+(g===active?'open':'')+'><summary>'+esc(g.title)+' <b>'+g.picked.length+' / '+g.count+'</b></summary>'+
 (g.options.length>9?'<input type="search" placeholder="Filtrar por nome" oninput="filterPicks(this)">':'')+
 (g.options.length?'':'<p>Escolha primeiro as magias do grimório.</p>')+
 '<div class="pickList">'+list(g.options,(o,i)=>{
 const on=g.picked.includes(o.name)
 return '<div class="pickRow">'+btn((on?'✓ ':'')+esc(pt(o.name))+(o.classes&&o.level?' · '+o.level+'º':'')+(o.mastery?' · '+o.mastery:''),"pickFeature('"+g.key+"',"+i+",this)",'aria-pressed="'+on+'" '+(on?'class="selected"':g.count>1&&g.count===g.picked.length?'disabled':''))+
 (o.description?'<details><summary aria-label="Detalhes">ⓘ</summary><p>'+esc(o.description)+'</p></details>':'')+'</div>'
 })+'</div></details>')
}
function filterPicks(input){
 for(const row of input.parentNode.querySelectorAll('.pickRow'))row.hidden=!row.firstChild.textContent.toLowerCase().includes(input.value.toLowerCase())
}
function pickFeature(key,i,button){
 const g=forge.groups.find(g=>g.key===key),value=g.options[i].name
 const scroll=button.closest('.pickList').scrollTop
 const search=button.closest('.pickGroup').querySelector('input')?.value
 const idx=g.picked.indexOf(value)
 if(idx!==-1)g.picked.splice(idx,1)
 else if(g.count===1)g.picked.splice(0,1,value)
 else if(g.picked.length<g.count)g.picked.push(value)
 drawClass(key)
 const active=classOptions.querySelector('.pickGroup[open]')
 if(search){const input=active.querySelector('input');input.value=search;filterPicks(input)}
 active.querySelector('.pickList').scrollTop=scroll
 updatePreview()
}
function missingGroup(){
 return forge.groups.find(g=>g.count!==g.picked.length)
}
function applyFeatures(p){
 const groups=forge.groups
 const picks=Object.fromEntries(groups.map(g=>[g.key,[...g.picked]]))
 p.creation.features=picks
 for(const f of featureList(jobNow(),1)){const entry=p.skills.find(s=>s[0]===f.name);if(entry)entry[1]=f.description}
 const a=p.dnd
 if(picks.expert)a.expert=picks.expert.join(', ')
 if(picks.style?.includes('Defense')&&/chain mail|scale mail|chain shirt|leather armor|studded leather/i.test(p.items))a.ac++
 if(picks.mastery)a.attacks=picks.mastery.map(n=>n+' · '+catalog.weapons.find(w=>w.name===n).mastery).join('\n')
 for(const g of groups){
  if(!g.picked.length)continue
  const line=g.title+' · '+g.picked.join(', ')
  if(['tools','language','originAbility'].includes(g.key))a.details+='\n'+line
  if(['style','order','invocation'].includes(g.key)){
   a.feat+='\n'+line
   for(const n of g.picked)p.skills.push([n,g.options.find(o=>o.name===n).description,'',0,'','Classe'])
  }
  if(['book','prepared','cantrip','originZero','originOne','tomeZero','tomeOne'].includes(g.key))a.spells+=line+'\n'
 }
 if(p.role==='Druid')a.details+='\nDruídico · Kit de herbalismo'
 if(p.role==='Rogue')a.details+='\nGíria de Ladrão · Ferramentas de ladrão'
 if(forge.fixed.length)a.spells+='Sempre disponíveis · '+forge.fixed.join(', ')
 const ready=new Set([...forge.fixed,...['prepared','cantrip','originZero','originOne','tomeZero','tomeOne'].flatMap(k=>picks[k]||[])])
 for(const n of ready){
  const spell=catalog.spells.find(s=>s.name===n)
  if(spell)p.skills.push([n,spell.description,'',0,'',spell.level?'Magias':'Truques'])
 }
}
function orderBonus(p,k,wis){
 const order=p.creation?.features?.order?.[0]
 const extra=order==='Magician'?['arcana','nature']:order==='Thaumaturge'?['arcana','religion']:[]
 return extra.includes(k)?Math.max(1,wis):0
}
