const keys=Object.keys(abilityNames)
const standard=[15,14,13,12,10,8]
const prices=[0,1,2,3,4,5,7,9]
const dictionary={
 'Ability Score Improvement':'Aumento de atributo (+2 ou +1/+1)',Barbarian:'Bárbaro',Bard:'Bardo',Cleric:'Clérigo',Druid:'Druida',Fighter:'Guerreiro',Monk:'Monge',Paladin:'Paladino',Ranger:'Guardião',Rogue:'Ladino',Sorcerer:'Feiticeiro',Warlock:'Bruxo',Wizard:'Mago',
 Acolyte:'Acólito',Artisan:'Artesão',Charlatan:'Charlatão',Criminal:'Criminoso',Entertainer:'Artista',Farmer:'Fazendeiro',Guard:'Guarda',Guide:'Guia',Hermit:'Eremita',Merchant:'Mercador',Noble:'Nobre',Sage:'Sábio',Sailor:'Marinheiro',Scribe:'Escriba',Soldier:'Soldado',Wayfarer:'Viajante',
 Human:'Humano',Dwarf:'Anão',Elf:'Elfo',Gnome:'Gnomo',Goliath:'Golias',Dragonborn:'Draconato',
 athletics:'Atletismo',acrobatics:'Acrobacia','sleight of hand':'Prestidigitação',stealth:'Furtividade',arcana:'Arcanismo',history:'História',investigation:'Investigação',nature:'Natureza',religion:'Religião','animal handling':'Lidar com animais',insight:'Intuição',medicine:'Medicina',perception:'Percepção',survival:'Sobrevivência',deception:'Enganação',intimidation:'Intimidação',performance:'Atuação',persuasion:'Persuasão',
 "calligrapher's supplies":'Material de calígrafo',anyArtisansTool:'Uma ferramenta de artesão à escolha','forgery kit':'Kit de falsificação',"thieves' tools":'Ferramentas de ladrão',anyMusicalInstrument:'Um instrumento à escolha',"carpenter's tools":'Ferramentas de carpinteiro',anyGamingSet:'Um jogo à escolha',"cartographer's tools":'Ferramentas de cartógrafo','herbalism kit':'Kit de herbalismo',"navigator's tools":'Ferramentas de navegador'
}
const featInfo={
 alert:'Alerta · Soma proficiência à iniciativa e permite trocar a ordem com um aliado disposto.',
 tough:'Vigoroso · +2 PV máximos por nível.',
 skilled:'Habilidoso · Escolha três perícias ou ferramentas adicionais.',
 lucky:'Sortudo · Pontos de sorte iguais à proficiência por descanso longo.',
 'savage attacker':'Atacante selvagem · Uma vez por turno, role duas vezes o dano da arma e escolha um resultado.',
 healer:'Curandeiro · Use o kit de curandeiro para tratar aliados e repita resultados 1 em dados de cura.',
 musician:'Músico · Três instrumentos e inspiração heroica para aliados ao descansar.',
 crafter:'Artífice · Três ferramentas de artesão, desconto em compras e fabricação rápida.',
 'tavern brawler':'Brigão de taverna · Melhora golpes desarmados, empurrões e uso de armas improvisadas.'
}
const pt=n=>dictionary[n]||n
const bgNow=()=>findOption('background','originChoice')
const jobNow=()=>findOption('class','profession')
const eligible=b=>b.ability[0].choose.weighted.from
const feat=b=>Object.keys(b.feats[0])[0].split('|')[0].toLowerCase()
const tool=b=>pt(Object.keys(b.toolProficiencies[0])[0])
const trainedBy=b=>Object.keys(b.skillProficiencies[0])
const prime=()=>jobNow().primaryAbility.flatMap(x=>Object.keys(x))
const priority=()=>[...new Set([...prime(),'con','dex','wis',...keys])]
const btn=(label,handler,attrs='')=>'<button type="button" onclick="'+handler+'" '+attrs+'>'+label+'</button>'
let forge
function translateSelect(el){
 for(const option of el.options){
  const raw=option.value
  option.value=raw
  option.textContent=pt(raw)
 }
}
function startForge(){
 forge={mode:'buy',rolls:null,bases:{},bonus:{},even:false}
 const fields=Array.from(editor.querySelectorAll('label'))
 const bio=fields.pop()
 const shell=document.createElement('div')
 shell.className='forge'
 shell.innerHTML='<div class="identity"><small>Origem</small><div id="identityFields"></div><div id="recommendations"></div><div id="benefits"></div><small>Habilidades iniciais</small><div id="initialFeatures"></div></div><div class="heroArt"><div id="preview"></div></div><div class="builder"><div class="buildTabs">'+btn('Atributos','buildTab(0)')+btn('Perícias e itens','buildTab(1)')+btn('Classe','buildTab(2)')+btn('História','buildTab(3)')+'</div><div id="scores"></div><div id="loadout"></div><div id="classOptions"></div><div id="biography"></div></div>'
 editor.querySelector('h2').after(shell)
 identityFields.append(...fields)
 biography.append(bio)
 loadout.append(choices)
 for(const el of [profession,ancestry,originChoice])translateSelect(el)
 profession.onchange=()=>heroChoices(true)
 originChoice.onchange=()=>heroChoices(false)
 ancestry.onchange=heroName.oninput=updatePreview
 editor.querySelector('footer').insertAdjacentHTML('afterbegin','<span id="creationHint" aria-live="polite"></span>')
 if(document.getElementById('campaignTitle'))campaignTitle.oninput=updatePreview
 buildTab(0)
 heroChoices(true)
}
function buildTab(i){
 ;[scores,loadout,classOptions,biography].forEach((el,j)=>el.hidden=i!==j)
 document.querySelectorAll('.buildTabs button').forEach((el,j)=>el.classList.toggle('selected',i===j))
}
function heroChoices(newClass=false){
 const job=jobNow(),bg=bgNow(),skills=job.startingProficiencies.skills[0]
 initialFeatures.innerHTML=chips(featureList(job,1))
 const rank=b=>eligible(b).reduce((sum,k)=>sum+(prime().includes(k)?5:k==='con'?2:k==='dex'?1:0),0)
 const picks=[...catalog.background].sort((a,b)=>rank(b)-rank(a)).slice(0,3)
 recommendations.innerHTML='<small>Sugestões · '+prime().map(k=>abilityNames[k]).join(' / ')+'</small><div>'+list(picks,b=>btn(pt(b.name),"originChoice.value='"+b.name+"';heroChoices()",b===bg?'class="selected"':''))+'</div>'
 const talent=featInfo[feat(bg)]||'Iniciado em magia ('+({cleric:'clérigo',wizard:'mago',druid:'druida'}[feat(bg).split('; ')[1]])+') · Dois truques e uma magia de 1º círculo.'
 benefits.innerHTML='<details open><summary>Benefícios · '+pt(bg.name)+'</summary><p>'+eligible(bg).map(k=>abilityNames[k]).join(' · ')+'</p><small>Talento de origem</small><p>'+talent+'</p><small>Proficiências</small><p>'+trainedBy(bg).map(pt).join(' · ')+'<br>'+tool(bg)+'</p><details><summary>Pacotes de equipamento</summary>'+list(Object.entries(bg.startingEquipment[0]),([k,v])=>'<p>'+k+' · '+esc(equipmentText(v))+'</p>')+'</details></details>'
 const pool=(skills.choose?.from||Object.keys(proficiency)).filter(k=>!trainedBy(bg).includes(k))
 const count=skills.any||skills.choose.count
 const old=Array.from(choices.querySelectorAll('[id^=training]'),x=>x.value)
 const selected=[...new Set([...old.filter(x=>pool.includes(x)),...pool])]
 const pack=document.getElementById('classPack')?.value
 choices.innerHTML='<h3>Perícias da classe</h3><p>Do antecedente · '+trainedBy(bg).map(pt).join(', ')+'</p><div class="grid">'+list(selected.slice(0,count),(v,i)=>choose('training'+i,pool,v))+'</div><h3>Equipamento</h3>'+equipmentOptions('Classe','classPack',job.startingEquipment.defaultData[0])+equipmentOptions('Antecedente','originPack',bg.startingEquipment[0])+'<p>Escolha as características e magias na aba Classe.</p>'
 if(!newClass&&pack)classPack.value=pack
 const training=[...choices.querySelectorAll('[id^=training]')]
 function lockTraining(){
  for(const el of training)for(const o of el.options)o.disabled=training.some(other=>other!==el&&other.value===o.value)
 }
 training.forEach(translateSelect)
 choices.onchange=()=>{lockTraining();drawClass();updatePreview()}
 lockTraining()
 drawClass()
 defaultBonus()
 if(!forge.bases.buy||newClass&&!forge.custom)recommendBase()
 else drawScores()
}
function defaultBonus(){
 const allowed=priority().filter(k=>eligible(bgNow()).includes(k))
 forge.bonus=Object.fromEntries(allowed.map((k,i)=>[k,forge.even?1:2-i]))
}
function assignBonus(k,n){
 const other=keys.find(x=>forge.bonus[x]===n)
 forge.bonus[other]=forge.bonus[k]
 forge.bonus[k]=n
 drawScores()
}
const baseScores=()=>forge.bases[forge.mode]
const remainingPoints=()=>27-baseScores().reduce((sum,v)=>sum+prices[v-8],0)
function recommendBase(){
 const values=forge.mode==='roll'?forge.rolls.map(d=>d.total).sort((a,b)=>b-a):standard
 forge.bases[forge.mode]=keys.map(k=>values[priority().indexOf(k)])
 forge.custom=false
 drawScores()
}
function rollScores(){
 forge.rolls=keys.map(()=>{
  const dice=keys.slice(0,4).map(()=>1+Math.floor(Math.random()*6)).sort((a,b)=>b-a)
  return {dice,total:dice[0]+dice[1]+dice[2]}
 })
 recommendBase()
}
function setMethod(mode){
 forge.mode=mode
 if(mode==='roll'&&!forge.rolls)rollScores()
 else if(!baseScores())recommendBase()
 else drawScores()
}
function adjustBase(i,d){
 const a=baseScores(),v=a[i]+d
 if(v<8||v>15||prices[v-8]-prices[a[i]-8]>remainingPoints())return
 forge.custom=true;a[i]=v;drawScores()
}
function swapScore(i,j){
 const a=baseScores()
 ;[a[i],a[j]]=[a[j],a[i]]
 forge.custom=true;drawScores()
}
function drawScores(){
 const buy=forge.mode==='buy',rolled=forge.mode==='roll',a=baseScores()
 scores.innerHTML='<div class="methods">'+list([['buy','27 pontos'],['array','Matriz'],['roll','⚄ Rolagem']],([k,n])=>btn(n,"setMethod('"+k+"')",forge.mode===k?'class="selected"':''))+'</div>'+
 '<p>'+(buy?'<b>'+remainingPoints()+' pontos livres</b> · 14 e 15 custam 2 por passo.':(rolled?'4d6, descarte o menor. ':'')+'Selecione um valor para trocar de lugar.')+'</p>'+
 '<div class="methods">Bônus '+list([false,true],even=>btn(even?'+1 / +1 / +1':'+2 / +1','forge.even='+even+';defaultBonus();drawScores()',forge.even===even?'class="selected"':''))+'</div>'+
 '<div class="scoreRow legend"><span>Atributo</span><span>Base</span><span>Bônus</span><span>Total</span></div>'+
 list(keys,(k,i)=>{
 const v=a[i],b=forge.bonus[k],total=v+(b||0),name=abilityNames[k]
 const step=(d,disabled)=>btn(d===1?'+':'−','adjustBase('+i+','+d+')','aria-label="'+(d===1?'Aumentar ':'Reduzir ')+name+'" '+(disabled?'disabled':''))
 const base=buy?step(-1,v===8)+'<b>'+v+'</b>'+step(1,v===15||remainingPoints()<prices[v-7]-prices[v-8]):'<select aria-label="Base '+name+'" onchange="swapScore('+i+',+this.value)">'+list(a,(value,j)=>'<option value="'+j+'" '+(i===j?'selected':'')+'>'+value+(i===j?'':' · '+abilityNames[keys[j]])+'</option>')+'</select>'
 const bonus=b==null?'—':forge.even?'+1':list([2,1],n=>btn('+'+n,"assignBonus('"+k+"',"+n+")",'aria-label="'+name+' +'+n+'" aria-pressed="'+(n===b)+'" '+(n===b?'class="selected"':'')))
 return '<div class="scoreRow"><span>'+(prime().includes(k)?'✦ ':'')+name+'</span><div>'+base+'</div><div>'+bonus+'</div><strong>'+total+' <em>'+sign(mod(total))+'</em></strong></div>'
 })+'<p>✦ Principal da classe · o bônus selecionado troca de lugar.</p>'+
 btn('Recomendar','defaultBonus();recommendBase()')+' '+(buy?btn('Zerar compra','forge.custom=true;forge.bases.buy=keys.map(()=>8);drawScores()'):rolled?btn('Rolar novamente','rollScores()'):'')+
 (rolled?'<div class="rolls">'+list(forge.rolls,({dice,total})=>'<span>'+dice.slice(0,3).join(' + ')+' <s>'+dice[3]+'</s> = '+total+'</span>')+'</div>':'')
 updatePreview()
}
function updatePreview(){
 if(forge.level||forge.repair)return levelPreview()
 const p={...blank(),role:profession.value}
 buildDnd(p)
 preview.innerHTML='<small>'+pt(ancestry.value)+' · Nível 1</small><h2>'+esc(heroName.value.trim()||pt(profession.value))+'</h2><p>'+pt(profession.value)+' · '+pt(originChoice.value)+'</p><div>♥ '+p.hp+' PV　◇ CA '+p.dnd.ac+'　✦ +2</div>'
 const missing=forge.mode==='buy'?remainingPoints():0
 const todo=missingGroup()
 const total=forge.groups.reduce((a,g)=>a+g.count-g.picked.length,0)
 document.querySelectorAll('.buildTabs button')[2].textContent='Classe '+(total?'· '+total:'✓')
 creationHint.onclick=()=>{if(missing)buildTab(0);else if(todo){drawClass(todo.key);buildTab(2);classOptions.querySelector('[open]').scrollIntoView({block:'nearest'})}}
 creationHint.textContent=missing?'Atributos · distribua mais '+missing+' ponto(s).':todo?'Classe → '+todo.title+' · '+todo.picked.length+'/'+todo.count:!heroName.value.trim()?'Dê um nome ao personagem.':document.getElementById('campaignTitle')&&!campaignTitle.value.trim()?'Dê um nome à campanha.':'Personagem pronto'
 editor.querySelector('footer .gold').disabled=creationHint.textContent!=='Personagem pronto'
}


function alertBonus(p){return /\balert\b/i.test(p.dnd.feat)?2+Math.floor((p.level-1)/4):0}
