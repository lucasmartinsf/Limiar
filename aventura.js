const normalizeNPC=n=>n.trim().toLowerCase()
const relationKey=n=>'npc:'+normalizeNPC(n)
const bondNames=[['Desconhecido','Conhecido','Amigo','Confidente','Laço profundo'],['Sem vínculo','Interesse','Aproximação','Intimidade','Laço profundo']]
function bondKey(person,record){
 if(!record?.entityId)return relationKey(record.name)
 const key='npc:'+record.entityId
 if(person.relations?.[key])return key
 for(const name of [record.name,...(record.aliases||[])]){
  const legacy=relationKey(name)
  if(person.relations?.[legacy]){
   const hits=namedEntities(atlas.records,'Pessoa',name)
   if(hits.length===1&&hits[0].entityId===record.entityId)return legacy
  }
 }
 return key
}
function relationView(r,i){
 const v=c.relations?.[bondKey(c,r)]||{}
 return '<section class="folio"><small>Vínculo com '+esc(c.name)+'</small>'+list(v.enabled?['friendship','romance']:['friendship'],(k,j)=>{
 const n=v[k]||0
 return '<p>'+(j?'♡ Romance':'✦ Amizade')+' · '+bondNames[j][Math.floor(n/25)]+' · '+n+'/100</p><meter max="100" value="'+n+'"></meter>'
 })+btn(v.enabled?'Pausar romance':'Habilitar romance · ambos adultos','toggleBond('+i+')')+'</section>'
}
function toggleBond(i){
 const p=structuredClone(c),record=atlas.records[i]
 const v=((p.relations??={})[bondKey(p,record)]??={})
 v.enabled=!v.enabled
 change('Romance '+(v.enabled?'habilitado':'pausado')+' · '+name,p)
}
function updateRelations(p,t){
 const seen=new Set(),notices=[]
 for(const r of t.rapport||[]){
  const key=relationKey(r.name)
  if(!r.reason?.trim()||seen.has(key)||['npc:sistema','npc:narrador','npc:mesa',...db.people.map(p=>relationKey(p.name))].includes(key))continue
  if(!t.lines.some(l=>relationKey(l.speaker)===key)&&!t.world.some(f=>f.kind==='Pessoa'&&relationKey(f.name)===key)&&recordIndex('Pessoa',r.name)<0)continue
  const hits=typeof atlas!=='undefined'&&atlas?(r.entityId?atlas.records.filter(p=>p.kind==='Pessoa'&&p.entityId===r.entityId):namedEntities(atlas.records,'Pessoa',r.name)):[]
  if(hits.length>1)continue
  const record=hits[0]??t.world.find(f=>f.kind==='Pessoa'&&(r.entityId?f.entityId===r.entityId:f.name===r.name))??r
  const storageKey=bondKey(p,record)
  if(seen.has(storageKey))continue
  seen.add(storageKey)
  const v=((p.relations??={})[storageKey]??={})
  for(const [i,k] of ['friendship','romance'].entries()){
   if((i&&!v.enabled)||!Number.isInteger(r[k]))continue
   const old=v[k]||0,n=v[k]=Math.max(0,Math.min(100,old+Math.max(-5,Math.min(5,r[k]))))
   if(Math.floor(n/25)!==Math.floor(old/25))notices.push({title:(i?'♡ Romance':'✦ Amizade')+' · '+r.name+' · '+n+'/100',level:bondNames[i][Math.floor(n/25)],reason:r.reason})
  }
 }
 return notices
}
function rapportToast(rows){
 if(!rows.length)return
 const box=document.createElement('aside')
 box.className='bondToast folio';box.setAttribute('role','status')
 box.innerHTML=list(rows,r=>'<small>'+esc(r.title)+'</small><h2>'+esc(r.level)+'</h2><p>'+esc(r.reason)+'</p>')+'<button onclick="this.parentElement.remove()">Fechar</button>'
 document.body.append(box);setTimeout(()=>box.remove(),10000)
}
function borderIntro(){
 return '<article class="folio"><small>Heroes of the Borderlands · Prólogo</small><h2>Às portas da Fortaleza</h2><p>A estrada termina sob as muralhas da Fortaleza. Carroças aguardam inspeção. Para além das terras patrulhadas, as trilhas se perdem nos ermos, na direção das Cavernas do Caos.</p><p>Aqui você pode buscar abrigo, ouvir rumores e preparar expedições. O que trouxe você à fronteira?</p></article>'
}
function replyOptions(t){
 if(!t||t.check||t.outside||t.actor!==index||pending)return ''
 return '<div class="replies">'+list((t.suggestions||[]).slice(0,3),(s,i)=>{
 const x=s.check,k=x?.key?.toLowerCase()
 const test=x?'Previsto · d20 · '+({initiative:'Iniciativa',save:'Salvaguarda',attack:'Ataque'}[x.kind]||'Teste')+' '+(abilityNames[k]||pt(k))+' '+sign(checkBonus(c,x.kind,k,x.bonus))+' · '+x.mode:'Sem rolagem prevista'
 return btn('<small>'+esc(test)+'</small>'+esc(s.text),'chooseReply(latest().suggestions['+i+'])')
 })+'</div>'
}
function chooseReply(s){
 if(pending||app.inert)return
 if(modal.open)modal.close()
 if(latest()?.check)return openCheck()
 const b=db.board
 if(b?.mode&&(b.setup||index!==b.player||!b.tokens[b.active]?.hero))return alert('Aguarde o turno do personagem.')
 if(sessionStorage.getItem(draftKey())?.trim()&&!confirm('Substituir o rascunho e enviar esta resposta?'))return
 intent='Jogar';page=b?.mode?combatPage():6;render()
 actionText.value=s.text;sessionStorage.setItem(draftKey(),s.text)
 return sendTurn(null,false,s)
}
function answerQuest(r,status){
 const verb={Aceita:'Aceito',Recusada:'Recuso',Adiada:'Vou decidir depois sobre'}[status]
 return chooseReply({text:verb+' a proposta “'+r.name+'”'+(r.giver?' de '+r.giver:'')+'.',name:r.name,entityId:r.entityId,status})
}
function confirmQuest(t,s){
 t.world=t.world.filter(f=>f.kind!=='Missão'||normalizeNPC(f.name)!==normalizeNPC(s.name))
 t.world.push({kind:'Missão',name:s.name,status:s.status})
}
const sizesPC={T:'Minúsculo',S:'Pequeno',M:'Médio',L:'Grande',H:'Enorme',G:'Colossal'}
function physiqueFields(v={}){
 return '<label>Tamanho<select id="heroSize">'+list(Object.keys(sizesPC),k=>'<option value="'+k+'" '+(k===(v.size||'M')?'selected':'')+'>'+sizesPC[k]+'</option>')+'</select></label>'+field('Altura (cm)',v.height||'','id="heroHeight" type="number" step="any" min="0.1"')+field('Peso (kg)',v.weight||'','id="heroWeight" type="number" step="any" min="0.1"')+'<label>Aparência (opcional)<textarea id="appearancePC">'+esc(v.appearance||'')+'</textarea></label>'
}
function sizeOptions(r=findOption('race','ancestry')){
 const allowed=r?.size||['M'],old=heroSize.value
 heroSize.replaceChildren(...allowed.map(k=>new Option(sizesPC[k],k)))
 heroSize.value=allowed.includes(old)?old:allowed[0]
}
function readPhysique(){return {size:heroSize.value,height:heroHeight.value,weight:heroWeight.value,appearance:appearancePC.value.trim()}}
function editPhysique(){
 show(physiqueFields(c.physique),()=>change('Aparência',{...c,physique:readPhysique()}))
 if(dnd()){const r=catalog.race.find(r=>r.name===c.dnd.species||pt(r.name)===c.dnd.species);if(r)sizeOptions(r)}
}
function heroSheet(){
 const v=c.physique||{},a=c.dnd
 const details=[sizesPC[v.size],v.height&&v.height+' cm',v.weight&&v.weight+' kg'].filter(Boolean)
 return '<div class="heroSheet"><article class="folio"><small>'+esc([c.role,...details].join(' · '))+'</small><h2>'+esc(c.name)+'</h2><div class="badges">'+list(a?['PV '+c.hp+'/'+a.max,'CA '+a.ac,'Desloc. '+a.speed,'Nível '+c.level]:['PV '+c.hp,'Nível '+c.level],x=>'<b>'+esc(x)+'</b>')+'</div><p>'+esc(v.appearance||'')+'</p>'+btn('Aparência','editPhysique()')+' '+btn('Equipamento','page=10;render()')+'</article>'+statusView()+'</div>'
}
const bodySlots=['Cabeça','Pescoço','Capa','Torso','Luvas','Botas','Anel esquerdo','Anel direito','Mão principal','Mão secundária','À distância','Munição']
function gearCounts(p,system){
 const bag=new Map()
 const add=(name,count)=>{
  if(typeof name!=='string'||!Number.isSafeInteger(count)||count<0)return
  name=name.trim().replace(/^-\s+/,'').trim()
  if(name)bag.set(name,(bag.get(name)||0)+count)
 }
 const read=text=>{
  for(const part of text.split(system==='dnd'||p.dnd?/,|\n/:/\n/)){
   const match=part.trim().replace(/^-\s+/,'').match(/^(?:(\d+)\s*[×x]\s*)?(.+)$/i)
   if(match)add(match[2],Number(match[1]??1))
  }
 }
 if(typeof p.items==='string')read(p.items)
 else if(Array.isArray(p.items))for(const item of p.items){
  if(typeof item==='string')read(item)
  else if(Array.isArray(item))add(item[0],item[1]??1)
  else if(item&&!item.hidden&&!item.private&&!item.gmOnly&&!item.dmOnly&&!['hidden','private','secret'].includes(item.visibility))add(item.name,item.quantity??item.qty??item.count??1)
 }
 return bag
}
function inventoryLines(bag){return [...bag].map(([name,n])=>n===1?name:n+' × '+name)}
function compactItems(person,action,system){
 const entries=[...gearCounts(person,system)]
 const relevant=entries.filter(([name])=>action.toLowerCase().includes(name.toLowerCase())).slice(0,2)
 return inventoryLines(new Map([...relevant,...entries.slice(0,3)]))
}
function cleanEquipment(p){
 if(!p.equipment)return p
 const bag=gearCounts(p),equipment={}
 for(const slot of bodySlots){
  const name=p.equipment[slot],n=bag.get(name)
  if(n>0){equipment[slot]=name;bag.set(name,n-1)}
 }
 return {...p,equipment}
}
function gearView(){
 const bag=gearCounts(c),worn=c.equipment||{}
 const free=n=>bag.get(n)-Object.values(worn).filter(v=>v===n).length
 return '<article class="folio"><small>'+esc(c.name)+' · Equipamento</small><h2>Itens equipados</h2><div class="paperdoll"><div class="effigy" aria-hidden="true"><svg viewBox="0 0 120 270"><circle cx="60" cy="28" r="17"/><path d="M50 44 L26 54 5 139 17 145 36 84 42 118 31 252 49 252 60 157 71 252 89 252 78 118 84 84 103 145 115 139 94 54 70 44Z"/></svg></div>'+list(bodySlots,(slot,i)=>'<label>'+slot+'<select onchange="equipSlot('+i+',this.value)"><option value="">— Vazio —</option>'+list([...bag.keys()],n=>'<option '+(worn[slot]===n?'selected':free(n)<=0?'disabled':'')+' value="'+esc(n)+'">'+esc(n)+'</option>')+'</select></label>')+'</div><p>Equipamento manual · ajuste CA e bônus na ficha.</p></article><h2>Mochila</h2>'+btn('Editar itens','editBag()')+'<div class="tiles">'+list([...bag.keys()].filter(n=>free(n)>0),n=>panel(free(n)+' ×',n))+'</div>'
}
function editBag(){show('<label>Itens · um por linha, ex. 2 × Anel<textarea id="bagText">'+esc(typeof c.items==='string'?c.items:inventoryLines(gearCounts(c)).join('\n'))+'</textarea></label>',()=>change('Inventário',{...c,items:bagText.value}))}
function equipSlot(i,name){
 const slot=bodySlots[i]
 change(slot+' · '+(name||'Vazio'),{...c,equipment:{...c.equipment,[slot]:name}})
}

let voiceJob
function voicePicker(){
 return '<label>Leitura<select onchange="sessionStorage.voiceAI=this.value">'+list(['','coral','onyx','nova','sage'],v=>'<option value="'+v+'" '+(sessionStorage.voiceAI===v?'selected':'')+'>'+(v?'OpenAI · '+v+' · IA paga':'Navegador')+'</option>')+'</select></label>'
}
function remoteVoice(i){
 if(voiceJob){voiceJob.abort();return true}
 const voice=sessionStorage.voiceAI
 if(!voice)return false
 const lines=db.log[i].turn.lines.filter(l=>normalizeNPC(l.speaker)!=='sistema')
 const text=lines.map(l=>l.text).join('\n')
 if(!confirm('Enviar '+text.length+' caracteres deste turno à OpenAI? Voz gerada por IA, cobrada pela API separadamente.'))return true
 window.speechSynthesis?.cancel()
 const job=voiceJob=new AbortController()
 playSpeech(text,voice,job.signal).catch(e=>{if(!job.signal.aborted)alert(e.message)}).finally(()=>{voiceJob=null})
 return true
}
async function playSpeech(text,voice,signal){
 while(text.length&&!signal.aborted){
  const end=text.length<=2500?text.length:text.lastIndexOf(' ',2500)>0?text.lastIndexOf(' ',2500):2500
  const r=await fetch('/voz',{method:'POST',body:JSON.stringify({voice,input:text.slice(0,end)}),signal})
  if(!r.ok)throw Error(await r.text()||'Erro na leitura.')
  text=text.slice(end).trimStart()
  const url=URL.createObjectURL(await r.blob()),audio=new Audio(url)
  try{
   await new Promise((ok,fail)=>{
    signal.onabort=ok;audio.onended=ok;audio.onerror=()=>fail(Error('Falha no áudio.'))
    if(signal.aborted)ok();else audio.play().catch(fail)
   })
  }finally{signal.onabort=null;audio.pause();URL.revokeObjectURL(url)}
 }
}

if(typeof module!=='undefined')module.exports={gearCounts,compactItems}
