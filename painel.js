const attributes={
 Força:['◆','Potência muscular para erguer, empurrar e transmitir impacto.'],
 Agilidade:['➶','Coordenação, velocidade e precisão ao mudar de direção.'],
 Resistência:['⬡','Capacidade física de sustentar esforço e tolerar desgaste.'],
 Percepção:['◎','Detecção de movimentos, sinais sutis e mudanças no ambiente.'],
 Intelecto:['⌘','Análise de padrões, aprendizado e elaboração de arquiteturas complexas.'],
 Vontade:['✦','Foco e firmeza mental sob pressão ou interferência.'],
 Aether:['◈','Potencial de canalização e controle. A reserva disponível é medida separadamente.']
}
function statsView(){
 if(dnd())return dndSheet()
 return '<h2>Atributos</h2><div class="tiles">'+list(c.stats,([n,v])=>{
  const [icon,desc]=attributes[n]||['◇','Atributo personalizado.']
  return '<div class="box stat"><b>'+esc(v)+'</b><small>'+icon+' '+esc(n)+'</small><p>'+desc+'</p></div>'
 })+'</div>'
}
function conditions(){
 return list(c.conditions.split(/\n| · /).filter(Boolean),s=>'<div class="condition '+(/desativ|inativ/i.test(s)?'off':'')+'">'+esc(s)+'</div>')||'Sem registro'
}
function parts(name){
 const m=name.match(/^(.*?)\s*[·—–-]?\s*((?:Lv\.?|Nv\.?|Nível|Grau)\s*\d+|Initiate)$/i)
 return m?[m[1].trim(),m[2].replace(/^(Lv|Nv)\.?\s*/i,'Nível ')]:[name,'']
}
function badge(name){
 const [title,rank]=parts(name)
 return '<span class="badge">✧ '+esc(title)+(rank?' <small>'+esc(rank)+'</small>':'')+'</span>'
}
function family([n,,,,,group]){
 if(group&&!['Arquitetura','Técnica','Combinação','Aether','Aerath','Habilidade inicial'].includes(group))return group
 if(/step|vento de aço|corpo silencioso/i.test(n))return 'Mobilidade'
 if(/golden|riposte|mão vazia|excision/i.test(n))return 'Ofensiva'
 if(/forma|dança|dançarina|mantle|flow state/i.test(n))return 'Formas e estados'
 if(/dragon|sora|symbiotic|relacional|bilateral|vaeryn/i.test(n))return 'Vínculos'
 if(/leitura|percepção/i.test(n))return 'Sensoriais'
 return 'Controle de Aether'
}
function repertoire(){
 const groups=[...new Set(c.skills.map(family))]
 return '<h2>Repertório</h2><div class="row"><input class="grow" id="querySkill" placeholder="Buscar técnica ou efeito" oninput="filterSkills()"><select id="groupSkill" onchange="filterSkills()"><option value="">Todas as famílias</option>'+list(groups,g=>'<option>'+esc(g)+'</option>')+'</select></div><div class="tiles">'+list(c.skills,([n,e,r,k,t],i)=>{
  const [title,rank]=parts(n),g=family(c.skills[i])
  return '<div class="box talent" data-family="'+esc(g)+'"><small>'+esc(g)+'</small>'+(rank?'<b>'+esc(rank)+'</b>':'')+'<h3>'+esc(title)+'</h3><details><summary>Registro e efeitos</summary><p>'+esc(e)+'</p>'+esc((k?k+' '+r:'')+' '+t)+'</details><button onclick="prepare('+i+')">✧ Jogar</button> <button onclick="useSkill('+i+')">Registrar</button></div>'
 })+'</div>'
}
function filterSkills(){
 document.querySelectorAll('.talent').forEach(el=>el.hidden=!!(groupSkill.value&&el.dataset.family!==groupSkill.value||!el.textContent.toLowerCase().includes(querySkill.value.toLowerCase())))
}
function prepare(i){
 page=6;render()
 actionText.value+=' '+parts(c.skills[i][0])[0]
 actionText.oninput();actionText.focus()
}
function board(){
 return structuredClone(db.board||{round:1,active:0,tokens:[{name:c.name,cell:53,init:0,enemy:false}]})
}
let picked=null
function saveBoard(b,message){
 picked=null
 return change('Combate · '+message,c,index,db.notes,{previousBoard:db.board||null},b)
}
function arena(){
 if(db.board?.mode==='story')return combatLayout(board())
 const b=board()
 const grid=list(Array.from({length:96}),(_,cell)=>{
  const i=b.tokens.findIndex(t=>t.cell===cell),t=b.tokens[i]
  return '<button title="'+esc(t?.name||'Casa '+(cell+1))+'" onclick="moveToken('+cell+')">'+(t?'<b class="'+(t.enemy?'enemy ':'')+(i===b.active?'current ':'')+(i===picked?'picked':'')+'">'+(i+1)+'</b>':'')+'</button>'
 })
 if(b.map&&!b.image)requestAnimationFrame(()=>{const el=document.querySelector('.arena');if(el){el.style.backgroundImage='url(/mapas/'+encodeURIComponent(b.map)+')';el.style.backgroundSize='100% 100%'}})
 if(b.image)requestAnimationFrame(()=>{
 const grid=document.querySelector('.arena')
 if(grid&&db.photos[b.image])grid.style.backgroundImage='url("'+db.photos[b.image]+'")'
})
 const header=(dnd()?'<button onclick="pickMap()">Mapas de Borderlands</button>':'')+'<h2>'+esc(b.title||'Cenário')+'</h2><button style="margin-bottom:12px" onclick="editMap()">Cenário</button>'
 const map='<div class="arena '+(b.hall&&!b.image?'hall':'')+'">'+grid+'</div><p>Selecione uma peça e clique na casa de destino. A borda dourada indica o turno.</p>'
 if(b.mode)return combatLayout(b,(b.setup?header:'')+map)
 return '<button onclick="chooseCombat()">Iniciar combate</button>'+header+'<div class="row"><small>Rodada '+b.round+'</small><button onclick="initiative()">⚄ Iniciativa</button><button onclick="editToken(-1)">＋ Participante</button><button class="gold" onclick="advance()">Avançar peça (manual)</button></div>'+map+'<div class="row">'+list(b.tokens,(t,i)=>'<button class="'+(i===b.active?'gold':'')+'" onclick="editToken('+i+')">'+(i+1)+' · '+esc(t.name)+' ⟡ '+t.init+'</button>')+'</div>'
}
async function encounterCommand(type,extra={}){
 const b=db.board
 const command={id:crypto.randomUUID(),actor:index,active:b.active,round:b.round,type,...extra}
 try{await saveOperation('/encontro',command,version,index);picked=null;return true}catch(e){alert(e.message);return false}
}
function moveToken(cell){
 const b=board(),i=b.tokens.findIndex(t=>t.cell===cell)
 if(i>=0){picked=picked===i?null:i;render()}
 else if(picked!=null&&b.tokens[picked]){
  if(b.mode&&!b.setup){
   if(pending||latest()?.check||picked!==b.active||!b.tokens[picked].hero)return
   return encounterCommand('move',{cell})
  }
  b.tokens[picked].cell=cell
  saveBoard(b,b.tokens[picked].name+' → casa '+(cell+1))
 }
}
async function initiative(){
 if(pending||latest()?.check)return
 try{
  await requestRoll({id:crypto.randomUUID(),actor:index,initiative:true},version)
  cue('dice');render()
  await runNPC(false)
 }catch(e){alert(e.message)}
}
async function advance(){
 if(pending||latest()?.check)return
 if(db.board?.mode){
  const b=board();if(b.setup||!b.tokens[b.active].hero)return
  if(await encounterCommand(cannotAct(db,b.tokens[b.active])?'skip':'advance'))await runNPC(false);return
 }
 const b=board()
 b.active=(b.active+1)%b.tokens.length
 if(!b.active)b.round++
 saveBoard(b,'turno de '+b.tokens[b.active].name)
}
function editToken(i){
 const b=board(),active=b.tokens[b.active],t=b.tokens[i]||{init:0,cell:Array.from({length:96},(_,j)=>(j+36)%96).find(j=>!b.tokens.some(x=>x.cell===j))}
 if(t.cell==null)return alert('Tabuleiro cheio.')
 if(b.mode&&t.hero)return
 show(field('Nome',t.name,'id="unit" required maxlength="40"')+field('Iniciativa',t.init,'id="score" type="number" required min="-999" max="999"')+'<label>Lado <select id="side"><option>Aliado</option><option '+(t.enemy?'selected':'')+'>Oponente</option></select></label>'+(i>=0&&b.tokens.length>1?'<button type="button" id="removeUnit">Remover</button>':''),()=>{
  if(b.mode&&(!unit.value.trim()||b.tokens.some(x=>x!==t&&x.name===unit.value.trim())))return alert("Use um nome único.")
  const name=unit.value.trim()
  if(b.mode&&name!==t.name){
   const candidates=[...db.people.filter(p=>p.name===name),...namedEntities(atlas.records,'Pessoa',name)]
   if(candidates.length>1)return alert('Participante ambíguo. Escolha um nome ou alias exclusivo.')
   delete t.entityId
   if(candidates[0]?.entityId)t.entityId=candidates[0].entityId
  }
  Object.assign(t,{name,init:+score.value,enemy:side.selectedIndex===1})
  if(i<0)b.tokens.push(t)
  b.tokens.sort((a,z)=>z.init-a.init)
  b.active=b.tokens.indexOf(active)
  saveBoard(b,t.name)
 })
 const remove=document.getElementById('removeUnit')
 if(remove)remove.onclick=()=>{
  b.tokens.splice(i,1)
  b.active=active===t?i%b.tokens.length:b.tokens.indexOf(active)
  saveBoard(b,'removido · '+t.name)
 }
}

function editMap(){
 const b=board()
 show(field('Nome do cenário',b.title||'Cenário','id="locationName" required')+'<label>Fundo · JPG, PNG ou WebP até 2 MB · proporção 3 por 2<input type="file" id="mapFile" accept="image/png,image/jpeg,image/webp"></label><button type="button" onclick="resetMap()">Restaurar fundo da ponte</button>',()=>{
  b.title=locationName.value
  const file=mapFile.files[0]
  if(!file)return saveBoard(b,b.title)
  if(file.size>2000000||!['image/png','image/jpeg','image/webp'].includes(file.type))return alert('Use JPG, PNG ou WebP até 2 MB.')
  editor.inert=true
  const reader=new FileReader()
  reader.onerror=()=>{editor.inert=false;alert('Erro ao ler imagem.')}
  reader.onload=()=>{
   b.image=crypto.randomUUID()
   db.photos[b.image]=reader.result
   saveBoard(b,b.title)
  }
  reader.readAsDataURL(file)
 })
}
function resetMap(){
 const b=board()
 delete b.hall;delete b.image
 delete b.title
 saveBoard(b,'Cenário')
}

function combatPage(){return db.board?.mode==='grid'?8:6}
function chooseCombat(roster){
 if(pending||latest()?.check||db.board?.mode)return
 const b=board(),hero=c.name,player=index
 const members=roster?.length?roster:b.tokens
 const names=new Set([c.entityId||hero])
 const tokens=[{...(c.entityId?{entityId:c.entityId}:{}),name:hero,enemy:false,hero:true}]
 for(const {name,enemy,entityId:id} of members){
  if(!name?.trim()||names.has(id||name)||!id&&name===hero)continue
  const sheets=db.people.filter(p=>id?p.entityId===id:p.name===name)
  if(sheets.length>1)return alert('Participante ambíguo. Selecione uma ficha identificada.')
  const matches=typeof atlas!=='undefined'&&atlas?(id?atlas.records.filter(p=>p.kind==='Pessoa'&&p.entityId===id):namedEntities(atlas.records,'Pessoa',name)):[]
  if(matches.length>1||sheets.length&&matches.length&&sheets[0].entityId!==matches[0].entityId)return alert('Participante ambíguo no atlas.')
  const entityId=id||(sheets.length?sheets[0].entityId:matches[0]?.entityId)
  names.add(entityId||name);tokens.push({...(entityId?{entityId}:{}),name,enemy,hero:false})
 }
 if(tokens.length>96)return alert('O tabuleiro comporta até 96 participantes.')
 for(const t of tokens){
  const old=b.tokens.find(x=>t.entityId?x.entityId===t.entityId:x.name===t.name)
  t.cell=old?.cell;t.init=old?.init||0
  if(old?.hp!=null){t.hp=old.hp;if(dnd())t.temp=old.temp??0}
 }
 for(const t of tokens)if(t.cell==null)t.cell=Array.from({length:96},(_,i)=>(i+(t.hero?53:31))%96).find(j=>!tokens.some(x=>x.cell===j))
 show('<h2>Como jogar este combate?</h2><label>Modo<select id="combatMode"><option value="grid">Grid tático</option><option value="story">Descritivo</option></select></label><p>Confira os participantes e ajuste as posições antes de rolar iniciativa. Peças novas recebem casas provisórias.</p>',()=>{
  Object.assign(b,{encounterId:crypto.randomUUID(),tokens,player,active:0,round:1,mode:document.getElementById('combatMode').value,setup:true,used:{}})
  page=b.mode==='grid'?8:6
  saveBoard(b,'preparação')
 },'Preparar')
}
let npcChain=false
async function runNPC(resume=true){
 if(npcChain||pending)return
 npcChain=true
 try{
  const sequenceId=crypto.randomUUID()
  let firstGeneration=true
  const limit=Math.min(12,(db.board?.tokens.length??0)*3)
  for(let step=0;step<limit;step++){
   const b=db.board,unit=b?.tokens?.[b.active]
   if(!b?.mode||b.setup||!unit||unit.hero||latest()?.check)return
   index=b.player;page=combatPage();render()
   const previous=db.log[0]
   if(cannotAct(db,unit)){
    if(!await encounterCommand('skip'))return
   }else{
    if(!await sendTurn(null,true,null,{sequenceId,resume:resume&&firstGeneration}))return
    firstGeneration=false
   }
   if(db.log[0]===previous)return
  }
  if(db.board?.mode&&!db.board.tokens[db.board.active].hero&&!latest()?.check)alert('Sequência pausada. Use Resolver turno do NPC para continuar.')
 }finally{npcChain=false}
}
async function endCombat(){
 if(pending||latest()?.check)return
 if(await encounterCommand('end')){page=6;render()}
}
function basicAttack(){
 const b=db.board,unit=b.tokens[b.active],base=version
 const sheet=db.people.find(p=>p.name===unit.name)
 const weapons=['Mão principal','À distância'].map(k=>sheet?.equipment?.[k]).filter(Boolean)
 const targets=b.tokens.map((t,i)=>i===b.active?'':'<option value="'+i+'">'+esc(t.name)+'</option>').join('')
 show('<h2>Ataque básico</h2><p>'+esc(unit.name)+'</p><label>Alvo<select id="attackTarget">'+targets+'</select></label>'+
  (sheet?'<label>Arma equipada<select id="attackWeapon" required>'+weapons.map(w=>'<option>'+esc(w)+'</option>').join('')+'</select></label>':field('Ação do bestiário','','id="attackWeapon" required maxlength="100"'))+
  (b.mode==='story'?field('Distância estabelecida (pés)','','id="attackDistance" required type="number" min="0" step="any"'):''),
  async()=>{
   if(version!==base)return alert('O encontro mudou. Reabra o ataque.')
   await encounterCommand('attack',{target:Number(attackTarget.value),weapon:attackWeapon.value,distance:b.mode==='story'&&attackDistance.value!==''?Number(attackDistance.value):null})
  },'Resolver ataque')
}
function combatLayout(b,map=''){
 const unit=b.tokens[b.active],u=b.used
 return '<div class="battle"><div>'+map+chat()+'</div><div class="tracker box"><h3>'+(b.setup?'Preparação':'Rodada '+b.round)+'</h3>'+
 list(b.tokens,(t,i)=>'<button '+(b.setup?'onclick="editToken('+i+')"' : '')+' class="'+(i===b.active?'gold':'')+'">'+(i+1)+' · '+esc(t.name)+' · '+(t.hero?'Você':t.enemy?'Inimigo':'Aliado')+' ⟡ '+t.init+'</button>')+
 (b.setup?'<button onclick="editToken(-1)">＋ Participante</button><button onclick="initiative()">⚄ Rolar e iniciar</button>':
 '<p>Ação · '+esc(u.action||'disponível')+'<br>Bônus · '+esc(u.bonus||'se aplicável')+'<br>Movimento · '+esc(u.movement||'disponível')+'</p>'+
 (db.system==='dnd'&&!u.action?'<button onclick="basicAttack()">Ataque básico</button>':'')+
 (unit.hero?'<button onclick="advance()">Encerrar meu turno →</button>':'<button onclick="runNPC()">Resolver turno do NPC</button>'))+
 '<button onclick="endCombat()">Voltar à narrativa</button></div></div>'
}
function playView(){return db.board?.mode?arena():'<button onclick="chooseCombat(latest()?.combat?.participants)">Iniciar combate</button>'+chat()}
