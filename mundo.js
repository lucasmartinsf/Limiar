const worldKey=(kind,name)=>kind+'|'+name.trim().toLowerCase()
// Entity references are scoped to the campaign, like the atlas itself.
const entityId=(kind,name)=>kind+'|'+name.normalize('NFC').trim().toLowerCase()
function namedEntities(records,kind,name){
 const key=worldKey(kind,name)
 return records.filter(r=>r.kind===kind&&[r.name,...(r.aliases||[])].some(n=>worldKey(kind,n)===key))
}
// A abertura é parte da configuração da aventura. O diário continua determinando as visitas seguintes.
const borderStart={
 id:'borderlands-gate-1',gate:'Portão exterior da fortaleza',keep:'Keep on the Borderlands'
}
function buildWorld(data){
 const records=new Map()
 const after=new Map(),people=[...data.people]
 for(const log of data.log){after.set(log,people[log.i]);people[log.i]=log.previous}
 const route=[],routeIds=[]
 let here='',hereId=null,lastPlace=''
 function put(f,log){
  if(!f.name?.trim())return
  const named=['Pessoa','Missão','Lugar'].includes(f.kind)
  const matches=named&&!f.entityId?namedEntities([...records.values()],f.kind,f.name):[]
  if(matches.length>1)return
  const key=f.entityId&&named?f.entityId:matches[0]?.entityId||(f.kind==='Lugar'?entityId:worldKey)(f.kind,f.name)
  if(records.has(key)&&records.get(key).kind!==f.kind)return
  let r=records.get(key)
  if(!r){r={kind:f.kind,name:f.name,history:[]};records.set(key,r)}
  if(f.kind==='Missão'&&!log.worldFixes&&!log.worldEdit&&['Recusada','Concluída'].includes(r.status))return
  const update=Object.fromEntries(Object.entries(f).filter(([,v])=>v!==''))
  if(f.kind==='Missão'&&r.reward&&!log.worldFixes&&!log.worldEdit){
   const a=log.turn?.authority?.resourcePlan?.agreement
   if(a?.op!=='accept'||a.questId!==key||a.value!==f.reward)delete update.reward
  }
  if(log?.worldEdit){
   Object.assign(update,f)
   if(f.kind==='Pessoa'&&f.place!==undefined&&f.place!==r.place)update.placeId=null
  }
  if(f.kind==='Missão'&&log.turn&&['Aceita','Adiada','Consequência pendente'].includes(r.status)&&update.status==='Oferecida')delete update.status
  const prior=r.name
  if(named&&prior!==f.name&&!log?.worldEdit&&r.aliases?.includes(f.name))delete update.name
  Object.assign(r,update)
  if(named&&prior!==r.name)r.aliases=[...new Set([...(r.aliases||[]),prior])]
  r.entityId??=key
  if(f.kind==='Lugar'&&hereId===r.entityId)here=r.name
  if(f.kind==='Lugar'&&f.status==='Visitado'&&(!log?.correction||!here)){
   if(here&&hereId!==r.entityId)lastPlace=here
   if(hereId!==r.entityId){route.push(r.name);routeIds.push(r.entityId)}
   here=r.name;hereId=r.entityId
   r.from=lastPlace
  }
  if(log)r.history.push({log,f})
 }
 if(data.system==='dnd'&&data.opening===borderStart.id){
  const {gate,keep}=borderStart
  put({kind:'Lugar',name:gate,status:'Visitado',boundary:true,place:keep,aliases:['Portão exterior'],note:'Diante da ponte, fora das muralhas.'},null)
  put({kind:'Lugar',name:keep,status:'Conhecido',map:'keep',aliases:['Fortaleza','Interior da fortaleza','Keep'],note:'Área interna além do portão.'},null)
 }
 for(const log of [...data.log].reverse()){
  const t=log.turn
  if(t&&!t.outside){
   if(!t.world&&t.lines&&!data.title&&typeof module!=='undefined')for(const f of require('./atlas-legado')(t,here))put(f,log)
   for(const f of t.world||[])if(f.kind==='Lugar'){
    put(f,log)
    if(f.status==='Visitado')for(const r of records.values())if(r.kind==='Pessoa'&&r.status==='Acompanha'&&(r.placeId!==hereId||r.place!==here)&&!t.world.some(x=>x.kind==='Pessoa'&&x.entityId===r.entityId&&x.status&&x.status!=='Acompanha'))put({kind:r.kind,entityId:r.entityId,name:r.name,place:here,placeId:hereId},log)
   }
   if(!t.authority?.npcCycle)for(const name of new Set((t.lines||[]).map(l=>l.speaker))){
    if(!t.world?.some(f=>f.kind==='Pessoa'&&f.name===name)&&!['Sistema','Narrador',t.name].includes(name))put({kind:'Pessoa',name,place:here},log)
   }
   const a=t.authority?.resourcePlan?.agreement
   const settled=a?.settlement&&a.settlement===t.authority.intentId&&a.status==='closed'
   for(const f of t.world||[])if(f.kind!=='Lugar')put({...f,status:f.kind==='Missão'&&f.status==='Concluída'&&!(settled&&a.questId===f.entityId)?'Consequência pendente':f.status,place:f.kind==='Pessoa'&&t.authority?.npcCycle?f.place:f.place||here},log)
   const m=!t.authority?.questCycle&&t.milestone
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
   if(!(data.system==='dnd'&&key==='reserve')&&p[key]!==log.previous[key])put({kind:'Estado',name:p.name+' · '+label,note:String(p[key]??'Sem leitura')||'Sem registro',place:here},log)
  }
 }
 for(const p of data.people){
  const counts=(typeof module==='undefined'?gearCounts:require('./aventura').gearCounts)(p,data.system)
  for(const [name,quantity] of counts){
   if(name.length>82)continue
   if(!records.has(worldKey('Item',name)))put({kind:'Item',name,note:'Inventário de '+p.name+' · '+quantity},null)
  }
 }
 if(data.system==='dnd'&&!here&&!records.has(worldKey('Lugar','Keep on the Borderlands')))put({kind:'Lugar',name:'Keep on the Borderlands',status:'Conhecido',map:'keep',note:'Ponto de partida da aventura'},null)
 // Presence is relative to the active position. Keep the original fact in history.
 for(const p of records.values()){
  if(p.kind==='Pessoa'&&p.status==='Presente'&&here&&(p.placeId?p.placeId!==hereId:p.place&&p.place!==here))p.status='Em outro local'
 }
 return {here,hereId,route,routeIds,records:[...records.values()].map(r=>({...r,entityId:r.entityId??entityId(r.kind,r.name)}))}
}
if(typeof module!=='undefined')module.exports=Object.assign(buildWorld,{entityId,namedEntities,borderStart})
