let atlas,worldTab='Lugar',intent='Jogar'
const worldKinds=['Lugar','Pessoa','Missão','Item','Pista','Estado']
const worldTitles=['Mapa','Personagens','Missões','Itens','Pistas','Mudanças']
function recordIndex(kind,name,id){
 if(id)return atlas.records.findIndex(r=>r.kind===kind&&r.entityId===id)
 const hits=namedEntities(atlas.records,kind,name)
 return hits.length===1?atlas.records.indexOf(hits[0]):-1
}
function avatar(r,name){
 const photo=db.photos[r?.portrait]||db.photos[db.people.find(p=>p.name===name)?.photo]
 return photo?'<img class="avatar" alt="" src="'+esc(photo)+'">':'<span class="avatar">'+esc(name.slice(0,1))+'</span>'
}
function speakerLink(name,entityId){
 const i=recordIndex('Pessoa',name,entityId)
 return '<button class="speaker" '+(i<0?'disabled':'onclick="worldDetail('+i+')"')+'>'+avatar(atlas.records[i],name)+esc(name)+'</button>'
}
function worldTile(r){
 const i=atlas.records.indexOf(r)
 return btn((r.kind==='Pessoa'?avatar(r,r.name)+relationView(r,i):'')+'<small>'+esc(r.entityId===atlas.hereId&&r.kind==='Lugar'?'Você está aqui':r.status||r.kind)+'</small><h3>'+esc(r.name)+'</h3><p>'+esc(r.place||r.from&&'Via '+r.from||r.note?.slice(0,90)||'')+'</p>','worldDetail('+i+')','class="worldTile"')
}
function worldView(){
 const rows=atlas.records.filter(r=>r.kind===worldTab)
 return '<h2>Mundo</h2><div class="row">'+list(worldKinds,(k,i)=>btn(worldTitles[i],"worldTab='"+k+"';render()",worldTab===k?'class="gold"':''))+'</div>'+
  (worldTab==='Lugar'&&atlas.route.length?'<div class="journey">'+atlas.route.map((name,i)=>btn(esc(name),'worldDetail('+recordIndex('Lugar',name,atlas.routeIds[i])+')')).join(' → ')+'</div>':'')+
 '<div class="tiles '+(worldTab==='Lugar'?'route':'')+'">'+(list(rows,worldTile)||'<p>As descobertas aparecerão aqui durante a aventura.</p>')+'</div>'+btn('＋ Registrar','editWorld(-1)')
}
function pendingAgreement(r){
 if(!r.entityId||!['Oferecida','Adiada','Consequência pendente'].includes(r.status))return
 return db.log.find(row=>row.turn?.authority?.resourcePlan?.agreement?.questId===r.entityId)?.turn.authority.resourcePlan.agreement
}
function questButtons(r,i){
 const statuses=['Oferecida','Adiada'].includes(r.status)?['Aceita','Recusada','Adiada']:r.status==='Consequência pendente'?['Concluída']:[]
 const agreement=pendingAgreement(r),terms=agreement?.pending
 if(terms?.by==='player')return '<small>Aguardando resposta à contraproposta de '+esc(terms.value)+'</small>'
 const labels={Aceita:terms?'Aceitar por '+terms.value:'Aceitar',Recusada:'Recusar',Adiada:'Decidir depois',Concluída:agreement?'Receber combinado':'Confirmar consequência'}
 return list(statuses,s=>btn(labels[s],"questDecision("+i+",'"+s+"')",pending?'disabled':''))
}
async function deliverReward(kind,source,actor){
 const quest=kind==='quest'&&atlas.records.find(r=>r.entityId===source)
 const plan=kind==='turn'&&db.log.find(l=>l.turn?.authority?.privateRef===source)?.turn.authority.rewardPlan
 const summary=quest?[quest.name,quest.reward||'Cumprimento sem pagamento']:plan?[plan.xp&&plan.xp+' XP',...plan.explored,plan.milestone?.title]:[]
 if(!(quest&&pendingAgreement(quest)?.released)&&!confirm('Confirmar entrega para '+db.people[actor].name+'?\n'+summary.filter(Boolean).join(' · ')))return
 try{await saveOperation('/recompensa',{id:crypto.randomUUID(),kind,source,actor},version,actor)}catch(e){alert(e.message)}
}
function questDecision(i,status){
 const r=atlas.records[i]
 if(status==='Concluída'){
  const a=pendingAgreement(r)
  if(a&&!a.released)return chooseReply({text:'Recebo o combinado pela missão “'+r.name+'” de '+r.giver+'.'})
  return deliverReward('quest',r.entityId,index)
 }else answerQuest(r,status)
}
function questCards(t){
 return list((t.world||[]).filter(f=>f.kind==='Missão'),f=>{
  const i=recordIndex(f.kind,f.name,f.entityId),r=atlas.records[i]
  if(!r)return ''
  if(!r)return panel(esc(f.name),esc(f.status||'Referência ambígua'))
  const current=r.history.filter(x=>x.log.turn).at(-1)?.log.turn.id===t.id
  return '<div class="box event"><small>'+esc(current?r.status:f.status)+'</small><h3>'+esc(f.name)+'</h3><p>'+esc([f.giver,f.note,f.reward].filter(Boolean).join('\n'))+'</p>'+btn('Histórico','worldDetail('+i+')')+(current?questButtons(r,i):'')+'</div>'
 })
}
function playerMap(r){
 if(!dnd()||r.kind!=='Lugar')return ''
 const name=(r.map||r.name).toLowerCase().replace(/^borderlands +/,'')
 const file=/keep|fortaleza/.test(name)?'068-map-2.01-keep-locations-player.webp':/wilderness|ermos/.test(name)?'109-map-3.01-wilderness-player.webp':catalog?.maps.find(x=>x.includes('-'+name.replace('cave','')+'-')&&x.includes('player')&&/^cave[a-k]$/.test(name))
 return file?'<details><summary>Ver mapa do jogador · mostra a área inteira</summary><a href="/mapas/'+file+'" target="_blank"><img style="width:100%" src="/mapas/'+file+'"></a>'+btn('Usar no combate',"useWorldMap('"+file+"',"+atlas.records.indexOf(r)+")")+'</details>':''
}
function useWorldMap(file,i){
 const b=board();delete b.image;b.map=file;b.title=atlas.records[i].name
 page=8;saveBoard(b,b.title)
}
function worldDetail(i){
 const r=atlas.records[i]
 const related=r.kind==='Lugar'?atlas.records.filter(x=>x!==r&&(x.place===r.name||x.history.some(h=>h.f.place===r.name))):[]
 const maneuvers=r.kind==='Pessoa'?db.people.flatMap(p=>p.skills.filter(s=>s[1]?.includes(r.name))):[]
 show('<small>'+esc([r.kind,r.status].filter(Boolean).join(' · '))+'</small><h2>'+esc(r.name)+'</h2>'+
 (r.kind==='Pessoa'?avatar(r,r.name):'')+panel('Registro',r.note)+(r.history.length?panel('Último registro',r.history.at(-1).log.time):'')+panel('Último local registrado',r.place)+panel('Proponente',r.giver)+panel('Consequência prevista',r.reward)+panel('Confirmado',r.receipt)+
 playerMap(r)+list(maneuvers,s=>'<details><summary>'+esc(s[0])+'</summary><p>'+esc(s[1])+'</p></details>')+
 '<div class="row">'+(r.kind==='Missão'?questButtons(r,i):'')+btn('Corrigir / personalizar','editWorld('+i+')')+'</div>'+
 (related.length?'<h3>Registros ligados ao lugar</h3><div class="tiles">'+list(related,worldTile)+'</div>':'')+
 '<h3>Histórico</h3>'+list([...r.history].reverse(),({log,f})=>'<div class="box"><small>'+esc(log.time)+'</small><p>'+esc([f.status,f.place,f.note].filter(Boolean).join(' · '))+'</p>'+btn(esc(log.message),'sourceTurn('+db.log.indexOf(log)+')')+'</div>'),()=>modal.close(),'Fechar')
}
function sourceTurn(i){
 const log=db.log[i]
 if(!log.turn)return show(panel(log.time,log.message),()=>modal.close(),'Fechar')
 modal.close();page=6;render()
 requestAnimationFrame(()=>document.getElementById('turn-'+log.turn.id)?.scrollIntoView({block:'start'}))
}
function editWorld(i){
 const r=atlas.records[i]||{kind:worldTab}
 const fields={name:'Nome',note:'Descrição',place:'Local',status:'Estado',...(r.kind==='Missão'?{giver:'Proponente',reward:'Recompensa'}:{})}
 const voices=window.speechSynthesis?.getVoices()||[]
 show('<h2>'+esc(r.kind)+'</h2>'+list(Object.entries(fields),([k,label])=>field(label,r[k]||'','id="world_'+k+'" '+(k==='name'?(i>=0&&!['Pessoa','Missão'].includes(r.kind)?'readonly':'required'):'')))+
 (r.kind==='Pessoa'?'<label>Retrato<input type="file" id="portraitFile" accept="image/png,image/jpeg,image/webp"></label><label>Voz '+choose('voiceName',['Automática',...voices.map(v=>v.name)],r.voice)+'</label>':''),async()=>{
 const f={kind:r.kind}
 if(['Pessoa','Missão'].includes(r.kind))f.entityId=r.entityId||crypto.randomUUID()
 if(r.kind==='Lugar'&&r.entityId)f.entityId=r.entityId
 for(const k of Object.keys(fields))f[k]=document.getElementById('world_'+k).value.trim()
 if(!f.name||i<0&&!f.entityId&&recordIndex(f.kind,f.name,f.entityId)>=0)return alert('Use um nome novo ou edite o registro existente.')
 if(!f.status&&i<0)f.status=r.kind==='Missão'?'Oferecida':r.kind==='Lugar'?'Visitado':''
 let photo
 if(r.kind==='Pessoa'){
  f.voice=voiceName.value
  const file=portraitFile.files[0]
  if(file){
   if(file.size>2000000||!['image/png','image/jpeg','image/webp'].includes(file.type))return alert('Use PNG, JPG ou WebP até 2 MB.')
   editor.inert=true
   try{
    photo=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)})
    f.portrait=crypto.randomUUID()
   }catch{return alert('Falha ao abrir retrato.')}finally{editor.inert=false}
  }
 }
 show('<h2>Revisar alterações</h2>'+list(Object.keys(f).filter(k=>k!=='kind'&&f[k]!==r[k]),k=>panel(fields[k]||k,(r[k]||'—')+' → '+(k==='portrait'?'Novo retrato':f[k]||'—'))),()=>{
 if(photo)db.photos[f.portrait]=photo
 change('Mundo · '+f.name,c,index,db.notes,{worldEdit:f,correction:i>=0})
 },'Aplicar')
 },'Revisar')
}
function directionBar(){
 return '<div class="director">'+list(['Jogar','Aprofundar','Avançar até a próxima decisão','Fora de cena'],s=>btn(s,"intent='"+s+"';render();actionText.focus()",s===intent?'class="selected"':''))+'</div>'
}
function readTurn(i){
 if(remoteVoice(i))return
 const synth=window.speechSynthesis
 if(!synth)return alert('Leitura indisponível neste navegador.')
 if(synth.speaking){synth.cancel();return}
 const voices=synth.getVoices(),ptVoices=voices.filter(v=>v.lang.startsWith('pt'))
 for(const line of db.log[i].turn.lines){
  if(line.speaker.trim().toLowerCase()==='sistema')continue
  const r=atlas.records[recordIndex('Pessoa',line.speaker)]
  const voice=voices.find(v=>v.name===r?.voice)||ptVoices[line.speaker.length%ptVoices.length]
  for(const phrase of line.text.match(/.{1,190}(?:\s|$)|.{1,190}/g)||[]){
   const u=new SpeechSynthesisUtterance(phrase);u.lang='pt-BR';if(voice)u.voice=voice
   synth.speak(u)
  }
 }
}
window.speechSynthesis?.getVoices()

function inventoryView(){
 const bag=gearCounts(c)
 return panel('Inventário',inventoryLines(bag).join('\n'))+'<div class="chips">'+list(atlas.records.filter(r=>r.kind==='Item'&&[...bag.keys()].some(name=>name.toLowerCase()===r.name.toLowerCase())),r=>btn(esc(r.name),'worldDetail('+atlas.records.indexOf(r)+')'))+'</div>'
}
function correctionButton(t){
 return (t.proposals?.length||t.dndUpdates?.length)&&!db.log.some(l=>l.corrected===t.id)?btn('Revisar correções do mestre','reviewWorld()'):''
}
function reviewWorld(){
 const t=latest(),rows=[]
 for(const f of t.proposals||[]){
  const old=atlas.records[recordIndex(f.kind,f.name,f.entityId)]
  const diff=Object.keys(f).filter(k=>!['name','kind'].includes(k)&&f[k]&&f[k]!==old?.[k]).map(k=>(old?.[k]||'—')+' → '+f[k])
  if(diff.length)rows.push({label:f.name,text:diff.join('\n'),f})
 }
 for(const {key,value} of t.dndUpdates||[]){
  if(!dnd()||!c.dnd||['money','xp'].includes(key)||!Object.hasOwn(labels,key))continue
  if(['xp','max','ac','speed','temp'].includes(key)&&(!/^\d+$/.test(value)||key==='max'&&+value<Math.max(1,c.hp)))continue
  rows.push({label:labels[key],text:c.dnd[key]+' → '+value,key,value})
 }
 show('<h2>Revisar correções</h2>'+list(rows,(x,i)=>'<label class="box"><input style="width:auto;display:inline" type="checkbox" value="'+i+'"> '+esc(x.label)+'<p>'+esc(x.text)+'</p></label>'),()=>{
  const p=structuredClone(c),worldFixes=[]
  const checked=[...editor.querySelectorAll(':checked')]
  for(const box of checked){
   const x=rows[+box.value]
   if(x.f)worldFixes.push(x.f)
   else p.dnd[x.key]=x.value
  }
  change('Revisão fora de cena · '+checked.length+' alterações',p,index,db.notes,{corrected:t.id,worldFixes,correction:!!checked.length})
 },'Aplicar seleção')
}
