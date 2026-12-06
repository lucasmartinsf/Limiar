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
 return structuredClone(db.board||{round:1,active:0,tokens:['Wyrdal','Silhueta I','Silhueta II','Silhueta III'].map((name,i)=>({name,cell:[38,39,51,41][i],init:0,enemy:i>0}))})
}
let picked=null
function saveBoard(b,message){
 picked=null
 change('Combate · '+message,c,index,db.notes,{previousBoard:db.board||null},b)
}
function arena(){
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
 return (dnd()?'<button onclick="pickMap()">Mapas de Borderlands</button>':'')+'<h2>'+esc(b.title||'Ponte de Nhal-Veyr')+'</h2><button style="margin-bottom:12px" onclick="editMap()">Cenário</button><div class="row"><small>Rodada '+b.round+'</small><button onclick="initiative()">⚄ Iniciativa</button><button onclick="editToken(-1)">＋ Participante</button><button class="gold" onclick="advance()">Próximo turno →</button></div><div class="arena '+(b.hall&&!b.image?'hall':'')+'">'+grid+'</div><p>Selecione uma peça e clique na casa de destino. A borda dourada indica o turno.</p><div class="row">'+list(b.tokens,(t,i)=>'<button class="'+(i===b.active?'gold':'')+'" onclick="editToken('+i+')">'+(i+1)+' · '+esc(t.name)+' ⟡ '+t.init+'</button>')+'</div>'
}
function moveToken(cell){
 const b=board(),i=b.tokens.findIndex(t=>t.cell===cell)
 if(i>=0){picked=picked===i?null:i;render()}
 else if(picked!=null&&b.tokens[picked]){
  b.tokens[picked].cell=cell
  saveBoard(b,b.tokens[picked].name+' → casa '+(cell+1))
 }
}
function initiative(){
 const b=board()
 for(const t of b.tokens){
  const hero=db.people.find(p=>p.dnd&&p.name===t.name)
  t.init=1+Math.floor(Math.random()*20)+(hero?mod(hero.stats[1][1])+alertBonus(hero):0)
 }
 b.tokens.sort((a,z)=>z.init-a.init)
 b.active=0;b.round=1;cue('dice')
 saveBoard(b,'iniciativa d20 · '+b.tokens.map(t=>t.name+' '+t.init).join(', '))
}
function advance(){
 const b=board()
 b.active=(b.active+1)%b.tokens.length
 if(!b.active)b.round++
 saveBoard(b,'turno de '+b.tokens[b.active].name)
}
function editToken(i){
 const b=board(),active=b.tokens[b.active],t=b.tokens[i]||{init:0,cell:Array.from({length:96},(_,j)=>(j+36)%96).find(j=>!b.tokens.some(x=>x.cell===j))}
 if(t.cell==null)return alert('Tabuleiro cheio.')
 show(field('Nome',t.name,'id="unit" required maxlength="40"')+field('Iniciativa',t.init,'id="score" type="number" required min="-999" max="999"')+'<label>Lado <select id="side"><option>Aliado</option><option '+(t.enemy?'selected':'')+'>Oponente</option></select></label>'+(i>=0&&b.tokens.length>1?'<button type="button" id="removeUnit">Remover</button>':''),()=>{
  Object.assign(t,{name:unit.value,init:+score.value,enemy:side.selectedIndex===1})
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
 show(field('Nome do cenário',b.title||'Ponte de Nhal-Veyr','id="locationName" required')+'<label>Fundo · JPG, PNG ou WebP até 2 MB · proporção 3 por 2<input type="file" id="mapFile" accept="image/png,image/jpeg,image/webp"></label><button type="button" onclick="resetMap()">Restaurar fundo da ponte</button>',()=>{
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
 saveBoard(b,'Ponte de Nhal-Veyr')
}
