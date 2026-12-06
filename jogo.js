const moods={
 'Mistério':[50,72,[0,7,3,10,2,7,12,3]],
 'Combate':[45,138,[0,0,7,3,0,1,7,12]],
 'Refúgio':[53,68,[0,4,7,11,14,7,4,12]],
 'Travessia':[48,92,[0,7,12,2,9,7,4,2]]
}
let audio,bus,timer,beat=0,override='',music=false,fx=true,volume=.36
const latest=()=>db.log.find(l=>l.turn)?.turn
const mood=()=>override||latest()?.mood||'Mistério'
function sound(){
 if(!audio){
  audio=new AudioContext()
  bus=audio.createGain()
  bus.gain.value=volume
  bus.connect(audio.destination)
 }
 audio.resume()
}
function tone(note,length,power,delay=0,type='sine',slide=0){
 const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+delay
 const hz=n=>440*2**((n-69)/12)
 o.type=type
 o.frequency.setValueAtTime(hz(note),t)
 o.frequency.exponentialRampToValueAtTime(hz(note+slide),t+length)
 g.gain.setValueAtTime(.0001,t)
 g.gain.linearRampToValueAtTime(power,t+Math.min(.32,length*.12))
 g.gain.exponentialRampToValueAtTime(.0001,t+length)
 o.connect(g).connect(bus)
 o.start(t);o.stop(t+length)
}
function playBeat(){
 const [root,bpm,pattern]=moods[mood()],step=60/bpm
 const base=root+[0,-5,-2,-7][Math.floor(beat/8)%4]
 if(beat%4===0){
  tone(base-12,step*6,.11)
  tone(base+7,step*5,.042,0,'triangle')
 }
 tone(base+12+pattern[beat%8],step*3,.055)
 tone(base+24+pattern[beat%8],step*2,.015,step*.48)
 if(mood()==='Combate')tone(48,.32,.16,0,'sine',-20)
 beat++
 timer=setTimeout(playBeat,step*1000)
}
function toggleMusic(){
 sound();music=!music
 if(music)playBeat()
 else clearTimeout(timer)
 render()
}
function cue(name){
 if(!fx)return
 sound()
 if(name==='dice'){
  for(let i=0;i<6;i++)tone(70+Math.random()*20,.06,.12,i*.065,'triangle',-18)
 }else if(/step|transpos|vento/i.test(name)){
  tone(52,.38,.15,0,'triangle',34);tone(86,.65,.08,.26)
 }else{
  const base=/golden|sol|flash/i.test(name)?64:/lâmina|golpe/i.test(name)?44:55
  ;[0,7,12,19].forEach((n,i)=>tone(base+n,.85,.075,i*.065,'triangle'))
 }
}
const draftKey=()=>'limiar-draft-'+campaignQuery+index
function bubble(speaker,text,mine=false){
 const kind=mine?'mine':speaker==='Narrador'?'prose':speaker==='Sistema'?'system':'speech'
 const hue=Array.from(speaker).reduce((v,ch)=>v+ch.charCodeAt(0)*11,0)%360
 return '<div class="line '+kind+'" style="--voice:hsl('+hue+' 60% 76%)">'+(kind==='prose'?'':kind==='speech'?speakerLink(speaker):'<small>'+esc(speaker)+'</small>')+'<div>'+esc(text)+'</div></div>'
}
function chat(){
 const turn=latest()
 const feed=list(db.log.filter(l=>l.turn||l.dice).reverse(),l=>{
  const t=l.turn
  return t?'<div class="round" id="turn-'+esc(t.id)+'">'+btn('♫ Ler / parar','readTurn('+db.log.indexOf(l)+')','class="readTurn"')+(t.outside?'<small>Fora de cena</small>':'')+(t.action&&!t.resolved?bubble(t.name,t.action,true):'')+turnCards(t)+questCards(t)+milestoneCard(t.milestone)+list(t.lines,line=>bubble(line.speaker,line.text))+'</div>':bubble('Sistema',l.message)
 })
 requestAnimationFrame(()=>{
  const box=document.getElementById('feed')
  if(box){
   const last=box.lastElementChild
   box.scrollTop=last?.classList.contains('round')?last.offsetTop:box.scrollHeight
  }
 })
 return '<div class="stage"><small>'+esc(mood())+'</small><h2>'+esc(turn?.scene||db.title||'Nhal-Veyr · A prova da Lâmina')+'</h2></div>'+
  '<div class="mix row"><label class="engine-choice"><span>NARRADOR</span><select aria-label="Narrador" onchange="setEngine(this.value)"><option value="codex" '+(engine==='codex'?'selected':'')+'>Codex</option><option value="local" '+(engine==='local'?'selected':'')+'>Local · Qwen 0.5B</option></select></label><span class="engine-note">'+(engine==='local'?'Roda no seu PC · rápido e compacto':'Codex · conectado à sua sessão')+'</span><select aria-label="Contexto do narrador" onchange="full=this.selectedIndex===2;fast=this.selectedIndex===1"><option>Narrativo</option><option '+(fast?'selected':'')+'>Ágil</option><option '+(full?'selected':'')+'>Cânone completo</option></select><button onclick="toggleMusic()">'+(music?'Ⅱ Pausar':'♫ Sintetizador')+'</button><select aria-label="Ambiente" onchange="override=this.value;render()"><option value="">Automático</option>'+list(Object.keys(moods),m=>'<option '+(override===m?'selected':'')+'>'+m+'</option>')+'</select><button onclick="fx=!fx;render()">Efeitos '+(fx?'✓':'×')+'</button><input aria-label="Volume" type="range" min="0" max="1" step=".01" value="'+volume+'" oninput="volume=+this.value;if(bus)bus.gain.value=volume"></div>'+ 
 '<div id="feed" role="log">'+(db.title?bubble('Sistema',db.title+' · Descreva sua entrada em cena ou peça ao mestre para abrir a jornada.'):bubble('Narrador','Uma plataforma atravessa o vazio negro. A cinquenta metros, a figura ergue a espada. Atrás dela, dezenas de silhuetas ocupam a passagem. Nenhuma corre ainda.')+bubble('Sistema','Fase III · Continuidade\nAlcance a saída sem interromper a ofensiva.'))+feed+'</div>'+
 (turn?.outside&&turn.actor===index?correctionButton(turn):'')+(turn?.changes.length&&turn.actor===index&&!db.log.some(l=>l.applied===turn.id)?'<button onclick="review()">Revisar mudanças na ficha · '+turn.changes.length+'</button>':'')+
 (turn?.metrics?'<button onclick="rateTurn()">Avaliar turno · '+(turn.metrics.ms/1000).toFixed(1)+' s</button>':'')+'<div class="box composer">'+directionBar()+'<textarea id="actionText" maxlength="8000" aria-label="Ação · Enter envia, Shift + Enter quebra linha" placeholder="O que '+esc(c.name)+' faz ou diz?" oninput="sessionStorage.setItem(draftKey(),this.value)" onkeydown="actionKey(event)">'+esc(sessionStorage.getItem(draftKey())||'')+'</textarea><div class="row"><select aria-label="Inserir técnica" style="max-width:180px" onchange="insertSkill(this)"><option selected disabled>＋ Técnica</option>'+list(c.skills,([n])=>'<option>'+esc(n)+'</option>')+'</select><button onclick="diceDialog()">⚄ Rolar</button><span class="keyhint">Shift + Enter · nova linha</span><button class="gold" style="margin-left:auto" title="Enter envia · Shift + Enter quebra linha" onclick="sendTurn()" '+(pending?'disabled':'')+'>Enviar ↵</button></div></div>'
}
function insertSkill(select){
 actionText.setRangeText(select.value+' ',actionText.selectionStart,actionText.selectionEnd,'end')
 actionText.oninput()
 actionText.focus()
 select.selectedIndex=0
}
function diceDialog(){
 show(field('Rolagem · exemplo 2d6+3','1d20','id="formula" required')+field('Motivo','','id="reason"'),()=>{
  const expr=formula.value.replace(/\s/g,'')
  const m=expr.match(/^(\d{0,2})d(\d{1,3})([+-]\d{1,4})?$/i)
  if(!m||+(m[1]||1)<1||+m[2]<2)return alert('Use de 1 a 99 dados com 2 a 999 faces.')
  diceWindow({name:reason.value||'Rolagem livre',count:+(m[1]||1),sides:+m[2],bonus:Number(m[3]||0),adjustable:+(m[1]||1)===1&&+m[2]===20})
 },'Preparar')
}
let pending=false,full=false,fast=false
const engineKey='limiar-engine-'+campaignQuery
let engine=localStorage.getItem(engineKey)==='local'?'local':'codex'
function syncTurn(turn,before,current){
 const p=structuredClone(current)
 turn.updates=[]
 const award=turn.xpAward
 if(p.dnd&&xpMode(p)&&xpMode(before)&&award&&Number.isSafeInteger(award.amount)&&award.amount>0&&award.amount<=999999){
  const id=award.encounter.trim().toLowerCase()
  p.awards??=[]
  if(id&&!p.awards.includes(id)){
   p.awards.push(id)
   p.dnd.xp=Number(p.dnd.xp)+award.amount
   turn.updates.push('+'+award.amount+' XP → '+p.dnd.xp+' · '+award.reason)
  }
 }
 if(p.dnd)for(const {key,value} of turn.dndUpdates||[]){
   if(!Object.hasOwn(labels,key)||key==='subclass'||key==='xp')continue
   if(current.dnd[key]!==before.dnd[key]){turn.updates.push('Conferir '+labels[key]+' · '+value);continue}
   if(['max','temp','ac','speed','xp'].includes(key)&&(!/^\d+$/.test(value)||key==='max'&&+value<1))continue
   p.dnd[key]=value
   turn.updates.push(labels[key]+' · '+value)
 }
 turn.changes=turn.changes.filter(({field:key,value,region,grade})=>{
  if(!['conditions','hp','reserve','scene','event','wounds','fatigue'].includes(key))return true
  if(JSON.stringify(current[key])!==JSON.stringify(before[key]))return true
  if(layers[key]){
   if(!regions.some(r=>r[0]===region)||!Number.isInteger(grade)||grade<0||grade>4)return true
   p[key]??={}
   if(grade)p[key][region]={grade,note:value}
   else delete p[key][region]
   turn.updates.push(region+' · '+layers[key].grades[grade])
  }else{
   if(key==='hp'){
    if(!reading(value)||reading(value).n>Number(p.dnd?.max??100))return true
    p.hp=reading(value).n
   }else p[key]=value
   if(key==='reserve')turn.updates.push('Aether · '+(before.reserve||'?')+' → '+value)
   if(key==='hp')turn.updates.push('HP · '+p.hp+(p.dnd?' PV':'%'))
   if(key==='conditions')turn.updates.push(...value.split('\n').filter(v=>!before.conditions.includes(v)))
  }
  return false
 })
 if(turn.milestone&&!recordMilestone(p,turn.milestone))turn.milestone=null
 return p
}
function turnCards(t){
 const used=t.used||db.people[t.actor]?.skills.filter(([n])=>t.action.includes(parts(n)[0])).map(([n])=>n)||[]
 return (t.metrics?.provider?'<small class="engine-stamp '+(t.metrics.provider==='local'?'local':'')+'">✦ '+(t.metrics.provider==='local'?'Narrador local · Qwen 0.5B':'Narrador Codex')+'</small>':'')+'<div class="moves">'+list(used,badge)+list(t.updates||[],v=>'<span class="delta">'+esc(v)+'</span>')+'</div>'
}
async function sendTurn(result){
 if(!result&&latest()?.check)return openCheck()
 let committed=false
 const draft=actionText.value
 const steering=result?'Jogar':intent
 const action=result?'Resultado local confirmado · '+result.message+'. Resolva a ação pendente.':draft.trim()||(['Aprofundar','Avançar até a próxima decisão'].includes(steering)?steering:'')
 if(!action||pending||app.inert)return
 const actor=index,before=c,key=draftKey(),controller=new AbortController()
 const wait=document.createElement('div'),start=Date.now()
 wait.className='waiting box'
 wait.innerHTML='<span></span> <button>Cancelar</button>'
 const tick=()=>wait.firstChild.textContent='✦ Narrando · '+Math.floor((Date.now()-start)/1000)+' s'
 tick()
 const clock=setInterval(tick,1000)
 wait.querySelector('button').onclick=()=>controller.abort()
 document.body.append(wait)
 pending=true
 sessionStorage.setItem(key,draft)
 render()
 try{
  const skill=before.skills.find(([n])=>action.toLowerCase().includes(parts(n)[0].toLowerCase()))
  if(skill)cue(skill[0])
  const r=await fetch('/jogar'+campaignQuery,{method:'POST',headers:{'X-Version':version},signal:controller.signal,body:JSON.stringify({action,intent:steering,provider:engine,passive:before.dnd?10+checkBonus(before,"skill","perception"):null,index:actor,full,fast,regions:regions.map(x=>x[0])})})
  if(!r.ok)throw Error(await r.text()||'Falha ao consultar o narrador.')
  const turn={...await r.json(),action,resolved:result?.checkId,actor,name:before.name,id:crypto.randomUUID()}
  clearInterval(clock)
  wait.firstChild.textContent='Resposta pronta · aguardando edição'
  while((modal.open||app.inert)&&!controller.signal.aborted)await new Promise(r=>setTimeout(r,120))
  if(controller.signal.aborted)return
  wait.remove()
  turn.outside=steering==='Fora de cena'
  if(turn.outside){
   turn.proposals=turn.world;turn.world=[]
   Object.assign(turn,{scene:latest()?.scene||before.scene,memory:latest()?.memory||'',mood:latest()?.mood||'Mistério',used:[],explored:[],milestone:null,check:null,xpAward:null})
  }
  const person=turn.outside?db.people[actor]:syncTurn(turn,before,db.people[actor])
  await change(before.name+' · '+turn.scene,person,actor,db.notes,{turn})
  if(latest()?.id===turn.id){
   committed=true;if(intent===steering)intent='Jogar'
   if(!result&&sessionStorage.getItem(key)===draft)sessionStorage.removeItem(key)
   if(page!==6)unread=true
  }else show('<label>Copie a resposta antes de recarregar<textarea rows="12">'+esc(turn.lines.map(l=>l.speaker+' · '+l.text).join('\n'))+'</textarea></label>',()=>modal.close(),'Fechar')
 }catch(e){if(!controller.signal.aborted)alert(e.message)}
 finally{clearInterval(clock);pending=false;wait.remove();render();if(committed&&latest()?.check)openCheck();else if(committed)offerLevel()}
}
function setEngine(value){engine=value==='local'?'local':'codex';localStorage.setItem(engineKey,engine);render()}
let unread=false
function review(){
 const t=latest(),labels={...profile,hp:dnd()?'PV':'HP %',conditions:'Condições',items:'Inventário',wounds:'Ferimentos',fatigue:'Fadiga'}
 const changes=t.changes.filter(x=>Object.hasOwn(labels,x.field)&&(!layers[x.field]||regions.some(r=>r[0]===x.region)&&x.grade>=0&&x.grade<=4))
 show('<h2>Atualizar '+esc(c.name)+'</h2><p>Marque os campos que deseja substituir.</p>'+list(changes,({field:key,region,value,grade},i)=>{
  const map=layers[key],old=map?c[key]?.[region]:c[key]
  return '<label class="box"><input style="display:inline;width:auto" type="checkbox" value="'+i+'"> '+labels[key]+' '+esc(region)+'<p>'+esc(map&&old?map.grades[old.grade]+' · '+old.note:old??'Sem registro')+'</p>→ '+esc((map?map.grades[grade]+' · ':'')+value)+'</label>'
 }),()=>{
  const p=structuredClone(c)
  for(const box of editor.querySelectorAll(':checked')){
   const {field:key,region,value,grade}=changes[+box.value]
   if(layers[key]){
    p[key]??={}
    if(grade)p[key][region]={grade,note:value}
    else delete p[key][region]
   }else if(key==='hp'){
    const hp=reading(value)
    if(!hp||hp.n>Number(p.dnd?.max??100))return alert('HP inválido. Desmarque esse campo.')
    p.hp=hp.n
   }else p[key]=value
  }
  change(c.name+' · revisão de '+t.scene,p,index,db.notes,{applied:t.id,correction:!!t.outside})
 },'Concluir revisão')
}

function actionKey(e){
 if(e.key!=='Enter'||e.shiftKey||e.isComposing||e.keyCode===229)return
 e.preventDefault()
 if(!e.repeat)sendTurn()
}

function recordMilestone(p,m){
 if(!m?.title?.trim())return false
 const key=s=>s.trim().toLocaleLowerCase('pt-BR')
 const records=p.milestones??=[]
 const i=records.findIndex(r=>key(r.title)===key(m.title))
 if(i>=0&&records[i].status==='Concluído')return false
 if(i<0)records.unshift(m)
 else records[i]=m
 if(m.status==='Concluído'){
  if(m.specialization)p.specialization=m.specialization
  if(m.skill&&m.effect&&!p.skills.some(([name])=>key(name)===key(m.skill))){
   p.skills.push([m.skill,m.effect,'',0,'','Classe'])
  }
 }
 return true
}
function milestoneCard(m){
 if(!m)return ''
 const closed=m.status==='Concluído'
 return '<div class="box event"><small>Marco · '+esc(m.status)+'</small><h3>'+esc(m.title)+'</h3>'+
 (closed?'<p>'+esc(m.result)+'</p>'+(m.specialization?badge(m.specialization):'')+(m.skill?badge(m.skill):'')+'<p>'+esc(m.effect)+'</p>':
 '<p>'+esc(m.goal)+'</p><p>'+esc(m.stakes)+'</p>')+
 (m.pending?'<small>Pendente</small><p>'+esc(m.pending)+'</p>':'')+'</div>'
}
