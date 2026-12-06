const worldKey=(kind,name)=>kind+'|'+name.trim().toLowerCase()
function buildWorld(data){
 const records=new Map()
 const after=new Map(),people=[...data.people]
 for(const log of data.log){after.set(log,people[log.i]);people[log.i]=log.previous}
 const route=[]
 let here='',lastPlace=''
 function put(f,log){
  if(!f.name?.trim())return
  const key=worldKey(f.kind,f.name)
  let r=records.get(key)
  if(!r){r={kind:f.kind,name:f.name,history:[]};records.set(key,r)}
  if(f.kind==='Missão'&&!log.worldFixes&&!log.worldEdit&&['Recusada','Concluída'].includes(r.status))return
  const update=Object.fromEntries(Object.entries(f).filter(([,v])=>v!==''))
  if(f.kind==='Missão'&&r.reward&&!log.worldFixes&&!log.worldEdit)delete update.reward
  if(log?.worldEdit)Object.assign(update,f)
  if(f.kind==='Missão'&&log.turn&&['Aceita','Adiada','Consequência pendente'].includes(r.status)&&update.status==='Oferecida')delete update.status
  Object.assign(r,update)
  if(f.kind==='Lugar'&&f.status==='Visitado'&&(!log.correction||!here)){
   if(here&&here!==r.name)lastPlace=here
   if(here!==r.name)route.push(r.name)
   here=r.name
   r.from=lastPlace
  }
  if(log)r.history.push({log,f})
 }
 for(const log of [...data.log].reverse()){
  const t=log.turn
  if(t&&!t.outside){
   const body=t.lines.map(l=>l.text).join(' ')
   if(!t.world&&!data.title){
    const place=/bloco suspenso/i.test(t.scene)?'Bloco suspenso':/bacias|segundo gume/i.test(t.scene)?'Sala das bacias':/fase III|continuidade|ponte/i.test(t.scene)?'Ponte da prova':''
    if(place)put({kind:'Lugar',name:place,status:'Visitado',note:t.scene},log)
    if(/Auren/.test(body))put({kind:'Pessoa',name:'Auren',note:'Vínculo de Wyrdal',place:here},log)
    if(/vaso sem sangue/i.test(body+t.action))put({kind:'Item',name:'Vaso sem Sangue',note:/200/.test(t.action)?'Carga anterior relatada · cerca de 200 pts. Saldo após recarga sem medição.':'Saldo sem medição.',place:here},log)
   }
   for(const f of t.world||[])if(f.kind==='Lugar'){
    put(f,log)
    if(f.status==='Visitado')for(const r of records.values())if(r.kind==='Pessoa'&&r.status==='Acompanha'&&r.place!==here)put({kind:r.kind,name:r.name,place:here},log)
   }
   for(const name of new Set(t.lines.map(l=>l.speaker))){
    if(!['Sistema','Narrador',t.name].includes(name))put({kind:'Pessoa',name,place:here},log)
   }
   for(const f of t.world||[])if(f.kind!=='Lugar')put({...f,status:f.kind==='Missão'&&f.status==='Concluída'?'Consequência pendente':f.status,place:f.place||here},log)
   const m=t.milestone
   if(m&&!records.has(worldKey('Missão',m.title))||m&&m.status==='Concluído'){
    const promised=records.get(worldKey('Missão',m.title))?.reward
    const earned=(!promised||promised===m.skill)&&after.get(log)?.skills.some(s=>s[0]===m.skill)
    put({kind:'Missão',name:m.title,note:m.result||m.goal,reward:m.skill||m.stakes,place:here,status:m.status==='Concluído'?(earned?'Concluída':'Consequência pendente'):'Aceita'},log)
   }
  }
  if(log.worldEdit)put(log.worldEdit,log)
  for(const fix of log.worldFixes||[])put(fix,log)
  const p=after.get(log)
  if(p&&log.previous)for(const [key,label] of Object.entries({conditions:'Condições',reserve:'Aether',hp:'Vida',items:'Inventário',level:'Nível',bonds:'Vínculos',discover:'Descobertas'})){
   if(p[key]!==log.previous[key])put({kind:'Estado',name:p.name+' · '+label,note:String(p[key]??'Sem leitura')||'Sem registro',place:here},log)
  }
 }
 for(const p of data.people){
  for(const item of (p.items||'').split(data.system==='dnd'?/,\s*|\n/:/\n/)){
   if(!item.trim()||item.length>82||(!data.title&&!item.startsWith('- ')))continue
   const name=item.replace(/^- |[.;]$/g,'')
   if(!records.has(worldKey('Item',name)))put({kind:'Item',name,note:'Inventário de '+p.name},null)
  }
 }
 if(data.system==='dnd'&&!here&&!records.has(worldKey('Lugar','Keep on the Borderlands')))put({kind:'Lugar',name:'Keep on the Borderlands',status:'Conhecido',map:'keep',note:'Ponto de partida da aventura'},null)
 return {here,route,records:[...records.values()]}
}
if(typeof module!=='undefined')module.exports=buildWorld
