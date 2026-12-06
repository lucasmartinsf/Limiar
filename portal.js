const campaignQuery=location.search
const cover='/mapas/000-01-001.adventure-cover.webp'
let catalog,meta
const get=async url=>{const r=await fetch(url);if(!r.ok)throw Error('Erro ao carregar '+url);return r.json()}
const dnd=()=>db?.system==='dnd'
const abilityNames={str:'Força',dex:'Destreza',con:'Constituição',int:'Inteligência',wis:'Sabedoria',cha:'Carisma'}
const proficiency={athletics:'str',acrobatics:'dex','sleight of hand':'dex',stealth:'dex',arcana:'int',history:'int',investigation:'int',nature:'int',religion:'int','animal handling':'wis',insight:'wis',medicine:'wis',perception:'wis',survival:'wis',deception:'cha',intimidation:'cha',performance:'cha',persuasion:'cha'}
const labels={subclass:'Subclasse',species:'Espécie',background:'Antecedente',max:'PV máximos',temp:'PV temporários',ac:'Classe de armadura',speed:'Deslocamento (pés)',hitDice:'Dados de vida',saves:'Salvaguardas proficientes (siglas)',trained:'Perícias proficientes',expert:'Especializações em perícias',feat:'Talentos e traços',attacks:'Ataques e maestrias',spells:'Magias e truques',slots:'Espaços disponíveis / máximos',magic:'Atributo de conjuração (sigla)',resources:'Recursos de classe',concentration:'Concentração',death:'Salvaguardas de morte',inspiration:'Inspiração heroica',money:'Moedas',xp:'XP',details:'Idiomas, ferramentas, vínculos e detalhes'}
const mod=n=>Math.floor((Number(n)-10)/2)
const sign=n=>n>=0?'+'+n:String(n)
const choose=(id,values,selected)=>'<select id="'+id+'">'+list(values,v=>'<option '+(v===selected?'selected':'')+'>'+esc(v)+'</option>')+'</select>'
const findOption=(kind,id)=>catalog[kind].find(x=>x.name===document.getElementById(id).value)
async function boot(){
 meta=await get('/campanhas')
 if(new URLSearchParams(campaignQuery).has('c')){await init();if(dnd())catalog??=await get('/opcoes');return}
 home()
}
function home(){
 app.innerHTML='<header><strong>◈ LIMIAR</strong><div class="row"><button onclick="library()">Biblioteca</button><button onclick="versions()">Versões e testes</button></div></header><div class="hub"><div class="row"><h1 class="grow">Suas campanhas</h1><button class="gold" onclick="systems()">＋ Nova campanha</button></div><div class="shelf">'+list(meta.campaigns,x=>'<a class="campaign '+(x.system==='dnd'?'borderlands':'')+'" href="/?c='+x.id+'"><small>'+(x.system==='dnd'?'D&D 2024':'Limiar')+'</small><h2>'+esc(x.title)+'</h2><p>'+esc(x.name+' · '+(x.scene||'').slice(0,100))+'</p><b>Continuar →</b></a>')+'</div></div>'
}
function systems(){
 app.innerHTML='<div class="hub"><button onclick="home()">← Campanhas</button><h1>Escolha o sistema</h1><div class="shelf"><button class="campaign" onclick="createHero(false)"><small>Mundo aberto</small><h2>Limiar</h2><b>Criar personagem →</b></button><button class="campaign borderlands" onclick="createHero(true)"><small>D&D 5e · 2024</small><h2>Heroes of the Borderlands</h2><b>Criar personagem →</b></button></div></div>'
}
async function createHero(isDnd,additional=false){
 if(isDnd)catalog??=await get('/opcoes')
 const pick=(title,key,id,defaultName)=>'<label>'+title+' '+choose(id,catalog[key].map(x=>x.name),defaultName)+'</label>'
 show('<h2>Criar personagem</h2>'+(additional?'':field('Campanha',isDnd?'Heroes of the Borderlands':'Limiar','id="campaignTitle" required'))+field('Personagem','','id="heroName" required maxlength="60"')+
 (isDnd?pick('Classe','class','profession','Fighter')+pick('Espécie','race','ancestry','Human')+pick('Antecedente','background','originChoice','Soldier')+'<div id="choices"></div>':field('Classe ou papel','','id="profession"')+'<h3>Atributos iniciais</h3><div class="grid">'+list(Object.keys(attributes),(n,i)=>field(n,'','id="stat'+i+'" type="number"'))+'</div>')+
 '<label>História e escolhas iniciais<textarea id="backstory"></textarea></label>',async()=>{
 const p={...blank(),name:heroName.value.trim(),role:profession.value,level:'1',scene:isDnd?'Keep on the Borderlands':'Início da jornada',bonds:backstory.value}
 if(!p.name)return
 if(isDnd){if(missingGroup())return;if(forge.mode==="buy"&&remainingPoints()!==0)return;buildDnd(p)}
 else p.stats=Object.keys(attributes).map((n,i)=>[n,document.getElementById('stat'+i).value||'A definir'])
 if(additional)return change(p.name+' · ficha criada',p,db.people.length)
 const id=crypto.randomUUID(),url='/dados?c='+id
 const data={title:campaignTitle.value.trim()||p.name,system:isDnd?'dnd':'limiar',people:[p],photos:{},notes:'',log:[],board:{title:p.scene,round:1,active:0,map:isDnd?'068-map-2.01-keep-locations-player.webp':'',tokens:[{name:p.name,init:0,cell:53,enemy:false}]}}
 editor.inert=true
 try{
 const initial=await fetch(url)
 const r=await fetch(url,{method:'POST',headers:{'X-Version':initial.headers.get('X-Version')},body:JSON.stringify(data)})
 if(!r.ok)throw Error('Falha ao criar campanha')
 location.href='/?c='+id
 }catch(e){alert(e.message);editor.inert=false}
 },additional?'Adicionar':'Iniciar campanha')
 if(isDnd)startForge()
}
function buildDnd(p){
 const bg=findOption('background','originChoice'),job=findOption('class','profession'),race=findOption('race','ancestry')
 const vals=prefix=>Array.from(choices.querySelectorAll('[id^='+prefix+']'),x=>x.value)
 const trained=vals('training')
 p.stats=keys.map((k,i)=>[abilityNames[k],baseScores()[i]+(forge.bonus[k]||0)])
 p.creation={method:forge.mode,base:[...baseScores()],bonus:{...forge.bonus},rolls:forge.mode==='roll'?forge.rolls:null}
 p.hp=(feat(bg)==='tough'?2:0)+job.hd.faces+mod(p.stats[2][1])+(race.name==='Dwarf'?1:0)
 p.dnd=Object.fromEntries(Object.keys(labels).map(k=>[k,'']))
 Object.assign(p.dnd,{species:race.name,background:bg.name,max:p.hp,temp:0,ac:10+mod(p.stats[1][1])+(job.name==='Monk'?mod(p.stats[4][1]):job.name==='Barbarian'?mod(p.stats[2][1]):0),speed:race.speed?.walk||race.speed||30,hitDice:'1d'+job.hd.faces,saves:job.proficiency.join(', '),trained:[...Object.keys(bg.skillProficiencies[0]),...trained].join(', '),feat:Object.keys(bg.feats[0])[0].split('|')[0],magic:job.spellcastingAbility||'',xp:0})
 p.dnd.details=tool(bg)
 equip(p,job,bg)
 p.skills=job.classFeatures.map(x=>(x.classFeature||x).split('|')).filter(x=>x[3]==='1').map(([name])=>[name,'Consulte a biblioteca · '+job.name,'',0,'','Classe'])
 applyFeatures(p)
 return true
}
function dndSheet(){
 const a=c.dnd,bonus=2+Math.floor((Number(c.level)-1)/4)
 const value=k=>mod(c.stats.find(x=>x[0]===abilityNames[k])?.[1]||10)
 const has=(field,k)=>String(a[field]).toLowerCase().split(/[,;\n]/).some(x=>x.trim()===k)
 const skill=k=>checkBonus(c,'skill',k)
 const roll=(n,v)=>'<button data-name="'+esc(n)+'" onclick="testRoll(this.dataset.name,'+v+')">'+esc(n)+' '+sign(v)+'</button>'
 return '<h2>'+esc(c.role)+' · '+esc(a.species)+'</h2><div class="row"><button class="gold" onclick="editDnd()">Editar ficha D&D</button>'+roll('Iniciativa',value('dex')+alertBonus(c))+'<b>Proficiência '+sign(bonus)+' · Percepção passiva '+(10+skill('perception'))+'</b></div>'+
 '<div class="tiles">'+list(Object.keys(abilityNames),k=>'<div class="box"><h3>'+abilityNames[k]+' · '+esc(c.stats.find(x=>x[0]===abilityNames[k])?.[1])+'</h3>'+roll(k,value(k))+' '+roll('Salva '+k,value(k)+(has('saves',k)?bonus:0))+'</div>')+'</div><h2>Perícias</h2><div class="row">'+list(Object.keys(proficiency),k=>roll(k,skill(k)))+'</div>'+
 (abilityNames[a.magic]?'<h2>Magia · CD '+(8+bonus+value(a.magic))+'</h2>'+roll('Ataque mágico',bonus+value(a.magic)):'')+
 '<div class="tiles">'+list(Object.keys(labels),k=>panel(labels[k],String(a[k]||'')))+inventoryView()+panel('Cena',c.scene)+panel('História',c.bonds)+'</div>'+list(c.milestones||[],milestoneCard)
}
function testRoll(name,bonus){
 diceWindow({name:pt(name),bonus,adjustable:true})
}
function editDnd(){
 const p=structuredClone(c)
 const num=(label,id,v,min,max)=>field(label,v,'id="'+id+'" type="number" required min="'+min+'" max="'+max+'"')
 const area=(label,id,v)=>'<label>'+label+'<textarea id="'+id+'">'+esc(v)+'</textarea></label>'
 show('<h2>Ficha D&D 2024</h2>'+field('Nome',p.name,'id="pcName" required')+field('Classe',p.role,'id="pcClass" readonly')+'<div class="grid">'+field('Nível',p.level,'id="pcLevel" readonly')+num('PV','pcHealth',p.hp,0,9999)+list(p.stats,([n,v],i)=>num(n,'attr'+i,v,1,30))+'</div>'+
 list(Object.keys(labels),k=>['max','temp','ac','speed','xp'].includes(k)?num(labels[k],'pc_'+k,p.dnd[k],k==='max'?1:0,9999999):area(labels[k],'pc_'+k,p.dnd[k]))+area('Inventário','gear',p.items)+area('Condições','effects',p.conditions)+area('História','historyPC',p.bonds),()=>{
 for(const k of Object.keys(labels))p.dnd[k]=document.getElementById('pc_'+k).value
 if(+pcHealth.value>+p.dnd.max)return alert('PV acima do máximo.')
 p.stats.forEach((x,i)=>x[1]=+document.getElementById('attr'+i).value)
 Object.assign(p,{name:pcName.value,role:pcClass.value,level:pcLevel.value,hp:+pcHealth.value,items:gear.value,conditions:effects.value,bonds:historyPC.value})
 change(p.name+' · ficha D&D',p)
 })
}

function library(){
 show('<h2>Biblioteca local · 2024</h2><p>Busca por nome em inglês. Os livros do mestre e a aventura contêm spoilers.</p><select id="sourceBook" onchange="searchBook()"><option value="XPHB">Player’s Handbook</option><option value="XDMG">Dungeon Master’s Guide</option><option value="XMM">Monster Manual</option><option value="HotB">Heroes of the Borderlands</option></select><input id="searchTerm" placeholder="Ex. Fighter, Fire Bolt, Grappled" oninput="searchBook()"><div id="results"></div>',()=>modal.close(),'Fechar')
 searchBook()
}
let requestNumber=0
async function searchBook(offset=0){
 const request=++requestNumber
 const data=await get('/livros?'+new URLSearchParams({source:sourceBook.value,q:searchTerm.value,offset}))
 if(request!==requestNumber||!document.getElementById('results'))return
 bookHits=data.hits
 results.innerHTML='<p>'+data.total+' resultados</p>'+list(data.hits,(r,i)=>'<details class="box"><summary>'+esc(r.name)+' · '+esc(r.kind)+(r.page?' · p. '+r.page:'')+'</summary>'+(dnd()&&['spell','feat'].includes(r.kind)?'<button type="button" onclick="learn('+i+')">Adicionar à ficha</button>':'')+'<p>'+esc(r.text)+'</p></details>')+(offset?'<button type="button" onclick="searchBook('+(offset-25)+')">Anterior</button>':'')+(offset+25<data.total?'<button type="button" onclick="searchBook('+(offset+25)+')">Mais →</button>':'')
 modal.scrollTop=0
}
async function versions(){
 meta=await get('/campanhas')
 const groups={}
 for(const x of meta.campaigns)for(const t of x.tests){
  const key=[x.system||'limiar',t.system,t.narrator,t.mode].join(' · ')
  ;(groups[key]??=[]).push(t)
 }
 show('<h2>Versões e testes</h2><p>Mesa '+meta.systemVersion+' · Narrador '+meta.direction.version+'</p>'+list(Object.entries(meta.direction.history),([v,n])=>panel('Narrador '+v,n))+list(meta.campaigns,x=>panel(esc(x.title),x.corrections+' correções aplicadas · '+x.pendingRewards+' consequências pendentes · '+x.tests.filter(t=>t.rating?.startsWith('Cena estagnada')).length+' cenas estagnadas · '+x.tests.filter(t=>t.rating?.startsWith('Perda de continuidade')).length+' perdas de continuidade'))+'<h3>Sistema · Mesa · Narrador · Modo</h3>'+list(Object.entries(groups),([k,rows])=>panel(k,rows.length+' turnos · média '+(rows.reduce((a,t)=>a+t.ms,0)/rows.length/1000).toFixed(1)+' s\n'+usageSummary(rows)+'\n'+rows.filter(x=>x.rating).map(x=>x.rating).join(' · '))),()=>modal.close(),'Fechar')
}
function rateTurn(){
 show('<h2>Avaliar último turno</h2>'+choose('rating',['Fluiu bem','Cena estagnada','Erro de regra','Perda de continuidade'])+field('Observação','','id="feedback"'),()=>{
 const next=structuredClone(db)
 next.log.find(l=>l.turn).turn.metrics.rating=rating.value+(feedback.value?' · '+feedback.value:'')
 save(next)
 })
}
async function pickMap(){
 catalog??=await get('/opcoes')
 show('<h2>Mapas de Borderlands</h2><p>Versões sem “player” podem revelar segredos.</p>'+choose('mapChoice',catalog.maps,board().map),()=>{
 const b=board();delete b.image;b.map=mapChoice.value;b.title=b.map.replace(/^\d+-map-[\d.]+-|\.webp$/g,'').replaceAll('-',' ')
 saveBoard(b,b.title)
 })
}
function musicPanel(){
 if(music)toggleMusic()
 let dock=document.getElementById('player')
 if(dock){dock.hidden=!dock.hidden;return}
 dock=document.createElement('div')
 dock.id='player';dock.className='box'
 dock.innerHTML='<div class="row"><h3 class="grow">Trilha sonora</h3><button onclick="player.hidden=true">Ocultar</button><button onclick="player.remove()">Parar</button></div><p>Álbum de BG3 · Spotify online</p><button id="stream">Abrir player</button> <a target="_blank" rel="noopener" href="https://open.spotify.com/album/6JR4qLOXu96krMWxBTpXSR">Álbum completo ↗</a><div id="embed"></div><label>Arquivos locais<input id="songs" type="file" accept="audio/*" multiple></label><select id="playlist" hidden></select><audio id="localAudio" controls hidden></audio>'
 document.body.append(dock)
 stream.onclick=()=>{localAudio.pause();embed.innerHTML='<iframe title="BG3" width="100%" height="352" src="https://open.spotify.com/embed/album/6JR4qLOXu96krMWxBTpXSR" allow="autoplay; encrypted-media"></iframe>'}
 let link
 songs.onchange=()=>{
 if(!songs.files.length)return
 playlist.hidden=localAudio.hidden=false
 playlist.innerHTML=list([...songs.files],f=>'<option>'+esc(f.name)+'</option>')
 playlist.onchange=()=>{
 embed.innerHTML=''
 if(link)URL.revokeObjectURL(link)
 localAudio.src=link=URL.createObjectURL(songs.files[playlist.selectedIndex])
 localAudio.play()
 }
 localAudio.onended=()=>{playlist.selectedIndex=(playlist.selectedIndex+1)%songs.files.length;playlist.onchange()}
 playlist.onchange()
 }
}
function equipmentText(items){
 return items.map(x=>x.value?x.value/100+' GP':(x.quantity?x.quantity+' × ':'')+(x.displayName||x.item||x.equipmentType||x.special||String(x)).split('|')[0]).join(', ')
}
function equipmentOptions(label,id,packs){
 return '<label>'+label+' '+choose(id,Object.keys(packs))+'</label>'+list(Object.entries(packs),([k,items])=>'<p>'+k+' · '+esc(equipmentText(items))+'</p>')
}
function equip(p,job,bg){
 const items=[...job.startingEquipment.defaultData[0][classPack.value],...bg.startingEquipment[0][originPack.value]]
 p.items=equipmentText(items.filter(x=>!x.value))
 p.dnd.money=items.reduce((sum,x)=>sum+(x.value||0),0)/100+' GP'
 const dex=mod(p.stats[1][1]),gear=p.items.toLowerCase()
 const armor=gear.includes('chain mail')?16:gear.includes('scale mail')?14+Math.min(2,dex):gear.includes('chain shirt')?13+Math.min(2,dex):gear.includes('studded leather')?12+dex:gear.includes('leather armor')?11+dex:p.dnd.ac
 p.dnd.ac=armor+(gear.includes('shield')?2:0)
 if(p.dnd.magic)p.dnd.slots=job.name==='Warlock'?'1º · 1/1':'1º · 2/2'
}
let bookHits=[]
function learn(i){
 const r=bookHits[i],p=structuredClone(c)
 if(p.skills.some(s=>s[0]===r.name))return alert('Já consta no repertório.')
 p.skills.push([r.name,r.text,'',0,'',r.kind==='spell'?'Magias':'Talentos'])
 const k=r.kind==='spell'?'spells':'feat'
 p.dnd[k]=[p.dnd[k],r.name].filter(Boolean).join('\n')
 change(p.name+' · '+r.name,p)
}

function usageSummary(rows){
 const known=rows.filter(t=>t.usage)
 const sum=k=>known.reduce((total,t)=>total+(t.usage[k]||0),0)
 return known.length?known.length+' turnos medidos · tokens de entrada '+sum('input_tokens')+' (cache '+sum('cached_input_tokens')+') · saída '+sum('output_tokens'):'Sem medição de tokens'
}

function damageDialog(){
 show(field('Dano final após resistências',1,'id="damageValue" type="number" required min="1" max="99999"'),()=>{
  const p=structuredClone(c),damage=Number(damageValue.value)
  const absorbed=Math.min(Number(p.dnd.temp),damage)
  p.dnd.temp-=absorbed
  p.hp=Math.max(0,p.hp-damage+absorbed)
  change(p.name+' · dano '+damage+' · absorvido '+absorbed+' · PV '+p.hp,p)
 },'Aplicar')
}
