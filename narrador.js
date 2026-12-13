const fs=require('fs')
const {generate}=require('./ai/providers')
const damage=require('./dano')
const checks=require('./testes-mesa')
const gameplay=require('./ai/gameplay')
const spatial=require('./movimento')
const resources=require('./recursos')
const agreements=require('./acordos')
const read=name=>fs.readFileSync(name,'utf8')
module.exports=async function narrate(req,res,data,hash){
 let input=''
 req.setEncoding('utf8')
 for await(const chunk of req){
  input+=chunk
  if(input.length>30000)return res.writeHead(413).end()
 }
 if(typeof data==='function')data=data()
 if(req.headers['x-version']!==hash(data))return res.writeHead(409).end('A campanha mudou. Recarregue antes de jogar.')
 const payload=JSON.parse(input),campaign=req.campaignId??'original',base=req.headers['x-version']
 let identity,config,hit
 try{
  config=gameplay.limits()
  identity=gameplay.identify(campaign,base,payload)
  hit=gameplay.lookup(identity)
 }catch(e){
  return res.writeHead(e.message==='BUSY'?429:e.message==='CONFLICT'?409:400).end(e.message==='BUSY'?'Outra geração em andamento.':'Configuração ou identificador incompatível.')
 }
 if(hit){
  const {body,status}=await hit
  return res.writeHead(status,{'Content-Type':status===200?'application/json':'text/plain; charset=utf-8'}).end(body)
 }
 const {index,full,fast,intent,checkId}=payload
 let {action}=JSON.parse(input)
 const preset=JSON.parse(input).provider==='local'?'local':'codex'
 const db=JSON.parse(data)
 if(!['dnd','limiar'].includes(resources.system(db))||payload.system!=null&&payload.system!==resources.system(db))return res.writeHead(422).end('Sistema de campanha incompatível.')
 if(payload.intentId&&db.log.some(l=>l.turn?.authority?.intentId===payload.intentId||l.encounter?.id===payload.intentId))return res.writeHead(409).end('Esta intenção já foi aplicada.')
 const passive=db.system==='dnd'&&db.people[index]?.dnd?10+require('./modificadores').checkBonus(db.people[index],'skill','perception'):null
 const turns=db.log.filter(l=>l.turn).map(l=>l.turn)
 const pendingCheck=turns[0]?.check&&turns[0]
 let resolution
 if(checkId||pendingCheck){
  const saved=db.log.find(l=>l.checkId===pendingCheck?.id&&l.dice)
  if(!pendingCheck||!saved||pendingCheck.actor!==index||(checkId&&checkId!==pendingCheck.id))
   return res.writeHead(409).end('Confirme o teste pendente antes de resolver o turno.')
  if(intent==='Fora de cena'||db.log.some(l=>l.turn?.resolved===pendingCheck.id))return res.writeHead(409).end('Resolução indisponível.')
  resolution=saved.adjudication??checks.adjudicate(db,pendingCheck,saved.roll??{})
  action='Decisão mecânica autorizada: '+JSON.stringify(resolution)+'. Resultado local confirmado · '+saved.message+'. Resolva a ação pendente.'
 }
 if(db.board?.mode&&intent!=='Fora de cena')require('./encontro').validateActor(db,index,JSON.parse(input).npc,resolution)
 const direction=JSON.parse(read('direcao.json')),started=Date.now()
 const dnd=db.system==='dnd'
 const regions=dnd?undefined:payload.regions
 const authority=require('./autoridade')
 const atlas=require('./mundo')(db)
 // Spatial decisions are public. Hidden journal entries cannot establish the player's location.
 const publicState=require('./publico').publicValue(db,'campaign')
 const locations=require('./mundo')(publicState)
 const origin=authority.current(publicState,index,locations)
 const previous=turns.find(t=>!t.outside&&t.actor===index)
 if(!locations.here&&previous?.authority?.destination===origin&&previous.authority.locationId)locations.hereId=previous.authority.locationId
 const sameOrigin=locations.hereId?previous?.authority?.locationId===locations.hereId:previous?.authority?.destination===origin
 const priorTarget=previous?.actor===index&&sameOrigin?previous._travelTarget:''
 const priorTrip=priorTarget?previous._travel:undefined
 const places=locations.records.filter(r=>r.kind==='Lugar')
 const customIds=places.some(r=>r.entityId!==require('./mundo').entityId('Lugar',r.name))
 const outside=intent==='Fora de cena'
 const npcTurn=!!(db.board?.mode&&!outside&&!db.board.tokens[db.board.active]?.hero)
 const limits=npcTurn?require('./encontro').npcLimits(db):null
 const ref=payload.suggestionRef
 let selected=false
 if(ref){
  const offer=publicState.log.find(row=>row.turn)?.turn
  const item=offer?.suggestions?.[ref.position]
  if(!ref.source||ref.source!==offer?.authority?.intentId||offer.actor!==index||
     !Number.isInteger(ref.position)||!item||item.text.trim()!==action||
     !require('node:util').isDeepStrictEqual(item,payload.choice)||outside||npcTurn||resolution)
   return res.writeHead(409).end('Sugestão desatualizada. Confira o turno atual ou envie o texto revisado.')
  // Apenas o recibo do marco em andamento do próprio turno é administrativo.
  const [head,prior]=publicState.log,plan=offer.authority.rewardPlan
  const recorded=prior?.turn===offer&&head.reward?.kind==='turn'&&head.reward.actor===index&&
   head.reward.source&&head.reward.source===offer.authority.privateRef&&plan?.milestone?.status==='Em andamento'&&
   !plan.xp&&!plan.explored?.length
  selected=(head.turn===offer||recorded)&&sameOrigin&&!item.check
 }
 if(payload.choice?.text&&!selected){
  const choice=payload.choice
  const card=locations.records.find(f=>f.kind==='Missão'&&f.entityId===choice.entityId)
  const verb={Aceita:'Aceito',Recusada:'Recuso',Adiada:'Vou decidir depois sobre'}[choice.status]
  if(!card||!verb||choice.name!==card.name||choice.text!==action||
     action!==verb+' a proposta “'+card.name+'”'+(card.giver?' de '+card.giver:'')+'.')delete payload.choice
 }
 const ctx={db,index,action,locations,npcTurn,outside,resolution,selected,choice:payload.choice,history:publicState.log,origin,originId:locations.hereId}
 const prepared=Object.create(null)
 function prepare(profile){
  const compact=profile==='compact'
  const schema=checks.schemaForCheck(damage.gameplaySchema(JSON.parse(read('turno.json'))),resolution)
  schema.properties.movement=spatial.schema
  schema.required.push('movement')
  delete schema.properties.scene
  schema.required=schema.required.filter(k=>k!=='scene')
  require('./npc').extend(schema,customIds)
  // Keep the strict provider contract lean and accept legacy scene labels on input.
  // Accept legacy proposals only at the gateway boundary. Domain validation rejects incompatible effects.
  const original=structuredClone(schema.properties)
  resources.specialize(schema,dnd)
  if(dnd){
   schema.properties.agreement=agreements.schema
   schema.required.push('agreement')
   schema.properties.world.items.anyOf[1].properties.kind.enum.push('Missão')
  }
  const validationSchema=s=>{
   const properties={...s.properties,scene:{type:'string'},changes:original.changes,
    dndUpdates:original.dndUpdates,xpAward:original.xpAward,explored:original.explored}
   if(dnd)properties.dndUpdates={...s.properties.dndUpdates,items:{anyOf:[original.dndUpdates.items,...s.properties.dndUpdates.items.anyOf.slice(1)]}}
   return {...s,required:s.required.filter(k=>k!=='movement'&&k!=='agreement'),properties}
  }
  const basic=dnd&&db.board?.mode&&!db.board.setup&&!outside&&!resolution
  if(basic)schema.properties.combat.anyOf.push({type:'object',properties:{weapon:{type:'string'},target:{type:'string'},distance:{type:['number','null']}},required:['weapon','target','distance'],additionalProperties:false})
  const attackPolicy=basic?'Ataque básico com arma: combat contém somente weapon (nome exato da arma equipada ou ação do bestiário), target (nome da peça), distance (null no grid, pés estabelecidos no descritivo). Sem distância conhecida, deixe null. Não role, declare acerto, proponha dano ou avance a cena. O recibo do servidor é definitivo. ':''
  const recentAttack=db.log.find(l=>l.attack||l.turn)?.attack
  if(basic&&npcTurn){
   const variant=structuredClone(schema.properties.combat.anyOf.at(-1))
   Object.assign(variant.properties,{bonus:{type:'string'},movement:{type:'string'},cell:{type:['integer','null']}})
   variant.required.push('bonus','movement','cell')
   schema.properties.combat.anyOf.push(variant)
  }
  const npcPolicy=npcTurn?'Escolha segundo os objetivos e conhecimento do NPC ativo. Agrupe ação, bônus e movimento em uma proposta quando possível. Antes de atacar pode incluir bonus, movement e cell no próprio ataque. Distância ao alvo após movimento. Use done=false só para um passo necessário, done=true ao concluir. Respeite gastos atuais. Não debite recursos do NPC na ficha do jogador. '+(dnd?'Use o nome da ação básica (Esquiva, Disparada, Desengajar, Esconder, Ajudar, Procurar, Observar, Aguardar ou Improvisar). ':'')+'Descreva sua decisão nas falas. Recursos especiais sem resolução devem permanecer pendentes. Capacidades mecânicas confirmadas: '+JSON.stringify(limits)+'. ':''
  const receiptPolicy=recentAttack?'Último ataque autorizado: '+JSON.stringify({attacker:recentAttack.attacker,target:recentAttack.target,outcome:recentAttack.outcome,amount:recentAttack.damage?.amount??0})+'. Consequências já aplicadas; não proponha nova rolagem ou dano para este ataque. ':''
  const damagePolicy=npcPolicy+receiptPolicy+attackPolicy+(dnd?'Em combate D&D com deslocamento conhecido, movement usa distância em pés, vazio se não houve movimento. ':'')+'No grid informe a casa de destino. Teste: use basis secret e dc numérica apenas no campo privado, nunca na memória, sugestões ou prosa. Para oposto use opposed, sem critério use unknown, ambos com dc null. Ao resolver, respeite a decisão autorizada, devolva verdict e descreva a consequência sem repetir números nem reclassificar o teste. Dano confirmado na ficha ativa: uma entrada changes com field damage, value = quantidade após resistências ('+(dnd?'PV inteiros':'perda estabelecida em pontos percentuais')+'), region vazio, grade 0. Não envie saldo hp ou temp junto. Narre o impacto qualitativamente. A mesa informa absorção e saldo. Nunca repita dano registrado.\n'
  const validate=turn=>turn.lines.length>0
  const recent=turns.slice(0,full&&!compact?14:compact?5:10).reverse().map(({name,action,lines,check,outside})=>({name,action,lines:lines.filter(l=>l.speaker.trim().toLowerCase()!=="sistema"),check,outside}))
  const docs=dnd||req.campaignId!=='original'?[]:fs.readdirSync('.').filter(n=>/^Limiar_(Canon|Diretrizes).*\.md$/i.test(n)).sort().reverse().map(n=>compact?(n.includes('Diretrizes')?read(n).slice(0,7000):require('./contexto')(read(n),action+' '+(turns[0]?.scene||'Nhal-Veyr')).slice(0,9000)):full||n.includes('Diretrizes')?read(n):require('./contexto')(read(n),action+' '+(turns[0]?.scene||'Nhal-Veyr')))
  const useFull=full&&!compact,useFast=fast||compact
  const incremental=!useFull&&turns.length%8!==0
  const pace=useFull?'':'Ritmo ágil: ajuste a extensão ao arco da ação. Preserve diálogos, agência e desfecho; expanda quando pedido. Retorne apenas campos alterados.\n'
  const campaign=dnd?direction.dnd+'\n'+require('./livros').context(db,index,action,turns[0],useFull,useFast)+'\n'+(incremental?'memory apenas novidades':'memory cumulativa')+'\n':pace+'Conduza arcos até seu clímax e desfecho. O mundo e os adversários tomam iniciativa. Evite encadear salas de transição ou adiar resoluções já conquistadas.\n'+`Narre o RPG Limiar em português brasileiro, seguindo as diretrizes e o estilo da conversa. Apenas gere a resposta estruturada. Não use ferramentas, arquivos ou comandos. Preserve agência, segredos e incertezas. Continue exatamente do último turno. Para dúvidas fora da cena, responda sem avançar. Não imponha rolagens nem invente resultados de dados. Use os dados locais quando pertinentes.
lines em ordem, speaker "Narrador" para prosa, nome do personagem para cada fala, sem markdown. mood acompanha a cena. ${incremental?'memory contém APENAS novidades deste turno, em até 30 palavras. O servidor acumula.':'memory é resumo cumulativo das novidades desde o início da mesa, decisões e pendências, até 450 palavras.'} changes são atualizações de estado para a ficha ativa, apenas mudanças fundamentadas, value substitui o campo inteiro (preserve detalhes válidos). HP apenas percentual explicitamente estabelecido. reserve é saldo em pts, % ou descrição sem falsa precisão. Para wounds/fatigue use nome exato da região, grade 1 a 4 ou 0 para limpar, value como anotação. Outros campos region vazio e grade 0. OBRIGATÓRIO: ao ativar/desativar formas ou Strain atualize conditions com uma linha por estado atual, removendo leituras antigas. A cada gasto ou recuperação de Aether atualize reserve. Com saldo numérico anterior, estime gasto líquido contextual se necessário e devolva saldo numérico isolado (ex. ≈92,5 pts ou ≈80%), mantendo ≈ se a base era estimada. Explique estimativas na linha Sistema como simulação de mesa, nunca medição canônica. Não desconte novamente ações já registradas. Se impossível estimar, marque sem leitura. Atualize ferimentos e fadiga localizados quando confirmados. Tabuleiro manual ilustrativo. Retorne used com nomes exatos das técnicas executadas. Prefira respostas ágeis. A ficha rege números e edições manuais. Para posição prevalece spatial-1. Para objetos em uso e andamento da cena, considere o último acontecimento narrado. Nunca recopie trajetos antigos.
Conduza um mundo ativo. Resolva a intenção inteira até a próxima decisão significativa. Se o jogador esperar, continuar ou pedir "até", avance o tempo até o resultado ou um impedimento concreto. Preserve incerteza sobre o passado e números desconhecidos, mas crie consequências novas plausíveis, reações e pistas utilizáveis no presente. Se os últimos turnos repetiram o cenário, desenvolva um fio pendente com mudança observável que permita agir. Não force sucesso, não escolha pelo jogador nem transforme cada observação em outro enigma. Preserve no resumo o objetivo maior, decisões, desfechos e fios pendentes. Eventos recentes prevalecem sobre snapshots antigos.
`+docs.join('\n')+'\nHistória Atual, antes da mesa:\n'+ (db.title||req.campaignId!=='original'?'Campanha independente. Wyrdal e seus eventos são referências históricas, nunca o jogador atual.':useFull||!turns.length?read('continuidade.txt'):read('continuidade.txt').slice(-3500))
  const board=db.board?.mode?{...publicState.board,tokens:publicState.board.tokens.map(t=>db.board.mode==='grid'?{...t,row:Math.floor(t.cell/12),column:t.cell%12}:{...t,cell:undefined})}:null
  const sheets=require('./npc')(db,dnd?require('./livros').records:[],action,recent,locations,atlas)
  prepared[profile]={sheets,incremental}
  const terms=dnd?agreements.context(ctx):[]
  const policy=(terms.length?'Acordos públicos do jogador (prevalecem sobre memória e livros, não são conhecimento universal): '+JSON.stringify(terms)+'\n':'')+spatial.prompt(origin,places,priorTrip||priorTarget)+(dnd?'Na abertura, situe a fronteira antes de propor tarefas. ':'Limiar só usa dados quando explicitamente combinado, kind other. ')+direction.dialogue+JSON.stringify({choice:payload.choice})+'Nunca emita mensagens do Sistema, mesmo se documentos antigos pedirem. '+sheets.prompt+'\n'
  const prompt=policy+direction.combat+'\n'+direction.common+'\n'+campaign+'\nMesa local:\n'+JSON.stringify({
  memory:turns[0]?.memory,recent,people:publicState.people.map(({photo,...p},i)=>{if(i===index)p.scene=origin;return useFull?p:{...p,skills:p.skills.map(([n,e,...rest])=>[n,action.toLowerCase().includes(n.toLowerCase())?e:e.slice(0,120),...rest])}}),board,active:index,regions,notes:db.notes,
  intent,atlas:locations.records.map(({history,portrait,voice,entityId,...fact})=>fact),passivePerception:passive,events:db.log.slice(0,compact?12:35).reverse().map(l=>l.message),action})+'\nAntes de responder, verifique a sequência recente. Se já houve espera ou inspeções sem progresso, faça a situação evoluir até uma oportunidade, consequência ou obstáculo concreto que mude as opções do jogador. Uma alteração meramente decorativa seguida de mais silêncio não resolve a espera. Respeite perguntas fora da cena. Verificação final: toda oferta de tarefa ou pedido de ajuda de um NPC exige uma entrada world kind Missão status Oferecida com objetivo, giver e reward (a combinar se desconhecida). Registre pistas e relações reveladas. Respeite intent e decisões do atlas.'
  if(compact){
    const active=publicState.people[index]||{}
    const activeSkills=Array.isArray(active.skills)?active.skills:[]
    const relevantSkills=activeSkills.filter(([name])=>action.toLowerCase().includes(String(name).toLowerCase())).slice(0,3)
    const dndContext=dnd?require('./livros').context(db,index,action,turns[0],false,true):''
    const localState={
     campaign:db.title||'Campanha Limiar',scene:origin,memory:(turns[0]?.memory||'').slice(-750),
     recent:recent.slice(-2).map(t=>({name:t.name,action:String(t.action||'').slice(0,150),lines:(t.lines||[]).slice(-2).map(l=>({speaker:l.speaker,text:String(l.text).slice(0,140)})),check:t.check})),
     quests:require('./mundo')(db).records.filter(r=>r.kind==='Missão').map(({name,status,giver})=>({name,status,giver})),character:{physique:active.physique,equipment:active.equipment,relations:active.relations,name:active.name,role:active.role,stats:active.stats,resources:active.resources,conditions:active.conditions,
      skills:[...relevantSkills,...activeSkills.filter(s=>!relevantSkills.includes(s)).slice(0,3)].map(([name,desc])=>[name,String(desc).slice(0,100)]),
      items:require('./aventura').compactItems(active,action,db.system),
      hp:active.hp,conditions:active.conditions,...(dnd?{dnd:active.dnd}:{reserve:active.reserve,wounds:active.wounds,fatigue:active.fatigue})},
     party:db.people.filter((_,i)=>i!==index).map(p=>({name:p.name,role:p.role})),
     board,regions,notes:String(db.notes||'').slice(-300),
     knownWorld:locations.records.slice(-4).map(({kind,name,place,status,note})=>({kind,name,place,status,note:String(note||'').slice(0,60)})),
     events:db.log.slice(0,3).map(l=>String(l.message||'').slice(0,100)),intent,passivePerception:passive,action
    }
    const source=dndContext||docs.join('\n')
    const compactSource=source.length>1600?source.slice(0,500)+'\n[trechos relevantes]\n'+source.slice(-1100):source
    const limiarLocalRules='No Limiar, conduza a intenção até uma decisão significativa e faça o mundo avançar. Nunca invente rolagens. Ao usar ou encerrar técnicas, atualize Aether em reserve e estados ativos em conditions, inclusive Strain. Registre ferimentos e fadiga por membro somente quando confirmados. used contém os nomes exatos das técnicas executadas. HP só muda quando explicitamente estabelecido. milestones apenas ao abrir, alterar ou concluir um avanço. Reações, pistas e consequências devem continuar a história.'
    const rules=dnd?direction.dnd.slice(0,2000):direction.common.slice(0,1300)+'\n'+limiarLocalRules+'\n'+compactSource+'\n'+campaign.slice(0,600)
    const localPrompt=policy+direction.combat+'\nCampanha: '+(db.title||'Limiar')+'\nREGRAS E CÂNONE:\n'+rules+'\nESTADO ATUAL (prevalece sobre versões antigas):\n'+JSON.stringify(localState)
    const all=schema.properties
    const localKeys=[...(resolution?['verdict']:[]),'combat','movement','mood','lines','memory','changes','used','check','world','rapport','suggestions',...(dnd?['agreement','dndUpdates','xpAward']:[])]
    const localSchema={type:'object',properties:Object.fromEntries(localKeys.map(k=>[k,all[k]])),required:localKeys,additionalProperties:false}
    const props=localSchema.properties
    props.memory.maxLength=120
    props.lines.maxItems=2;for(const variant of props.lines.items.anyOf){variant.properties.speaker.maxLength=48;variant.properties.text.maxLength=140}
    props.changes.maxItems=2;props.changes.items.properties.value.maxLength=70;props.changes.items.properties.region.maxLength=30
    props.used.maxItems=3;props.used.items.maxLength=60
    if(dnd){props.dndUpdates.maxItems=2;props.xpAward.anyOf[1].properties.reason.maxLength=90}
    const checkObject=props.check.anyOf.find(v=>v.type==='object')
    for(const key of ['key','reason'])if(checkObject.properties[key])checkObject.properties[key].maxLength=75
    return {prompt:localPrompt+'\n'+damagePolicy,schema:localSchema,validationSchema:validationSchema(localSchema),validate,system:'Você narra RPG em português brasileiro. Siga exatamente o schema JSON. Escreva até 2 frases curtas; memory no máximo 20 palavras. changes só incluem novidades necessárias. Preserve escolhas. Nunca invente dados. Se precisar de teste, preencha check e pare antes do resultado. Campos sem atualização usam [] ou null.'}
  }
  const fixture={mood:'Mistério',lines:[{speaker:'Narrador',text:'Turno simulado.'}],memory:'',changes:[],used:[],milestone:null,...(dnd?{agreement:null,dndUpdates:[],explored:[],xpAward:null}:{}),check:null,world:[],combat:null,suggestions:[],rapport:[]}
  if(resolution)fixture.verdict=resolution.outcome
  return {prompt:prompt+'\n'+damagePolicy,schema,validationSchema:validationSchema(schema),validate,fixture}
 }
 const stop=new AbortController()
 res.on('close',()=>stop.abort())
 const charge=gameplay.budget(campaign,db,payload,config)
 const finish=gameplay.begin(identity)
 let audit
 let replyBody='Geração interrompida.'
 const reply={writeHead(status){res.writeHead(status);return this},end(body){replyBody=body;return res.end(body)}}
 try{
  const result=await generate({preference:db.narratorPreference,charge,intentId:identity.id,singleRoute:config.action===1,task:JSON.parse(input).npc?'npc':'narrator',preset,mode:full?'full':fast?'fast':'normal',prepare,promptVersion:direction.version,signal:stop.signal})
  if(stop.signal.aborted||res.destroyed)return
  const {sheets,incremental}=prepared[result.profile]
  const turn=result.output,compact=result.profile==='compact'
  if(!dnd){turn.dndUpdates??=[];turn.explored??=[];turn.xpAward??=null}
  if(compact)Object.assign(turn,{dndUpdates:turn.dndUpdates??[],explored:turn.explored??[],xpAward:turn.xpAward??null,milestone:null})
  const memoryUpdate=turn.memory
  if(incremental||!turn.memory.trim())turn.memory=[turns[0]?.memory,turn.memory].filter(Boolean).join('\n')
  turn.metrics={...result.metrics,system:req.systemVersion,narrator:direction.version,mode:compact?'Local':full?'Completo':fast?'Ágil':'Narrativo',ms:Date.now()-started}
  res.setHeader('Content-Type','application/json')
  if(turn.combat&&Object.hasOwn(turn.combat,'weapon')){
   const b=db.board,targets=b.tokens.filter(t=>t.entityId===turn.combat.target||t.name===turn.combat.target)
   const target=targets.length===1?b.tokens.indexOf(targets[0]):-1
   if(target<0||turn.check||turn.changes.length||turn.dndUpdates?.length)throw Object.assign(Error('Ataque sem alvo válido ou com consequências paralelas.'),{code:'COMBAT'})
   const command={id:identity.id,type:'attack',actor:index,active:b.active,round:b.round,target,weapon:turn.combat.weapon,distance:turn.combat.distance}
   if(npcTurn&&(turn.combat.bonus||turn.combat.movement||turn.combat.cell!=null)){
    command.beforeAttack={bonus:turn.combat.bonus,movement:turn.combat.movement,cell:turn.combat.cell}
   }
   return reply.end(JSON.stringify({attackCommand:command,base,metrics:turn.metrics}))
  }
  if(npcTurn){
   require('./encontro').checkBonusAction(db,turn.combat?.bonus,limits)
   if(turn.changes.some(c=>['reserve','items'].includes(c.field)||dnd&&['damage','hp'].includes(c.field))||turn.dndUpdates?.length)
    throw Object.assign(Error('Proposta do NPC altera recursos da ficha do jogador fora do comando autorizado.'),{code:'COMBAT'})
   if(dnd&&!turn.check&&turn.combat?.action&&!/^(?:defesa|esquiva|dodge|dash|disparada|disengage|desengajar|hide|esconder|help|ajudar|search|procurar|observar|esperar|aguardar|improvisar)$/iu.test(turn.combat.action.trim()))
    throw Object.assign(Error('Ação D&D sem resolução confirmada. Use o ataque estruturado ou uma ação básica disponível.'),{code:'COMBAT'})
  }
  const previousAttack=db.log[0]?.attack
  if(previousAttack&&!turn.combat?.action&&!turn.combat?.bonus&&!outside){
   const opposite=previousAttack.outcome==='erro'?/\b(?:acertou|atingiu|foi crítico)\b/iu:/\b(?:errou|falhou|não acertou)\b/iu
   if(turn.lines.some(l=>opposite.test(l.text))||turn.check?.kind==='attack'||turn.changes.some(f=>f.field==='damage'))
    throw Object.assign(Error('A proposta conflita com o último ataque registrado.'),{code:'COMBAT'})
  }
  if(dnd&&db.board?.mode&&!outside&&/^(?:ataque básico|ataque corpo a corpo|basic melee attack)\b/iu.test(turn.combat?.action||''))
   throw Object.assign(Error('O ataque básico requer arma e alvo para resolução pela mesa.'),{code:'COMBAT'})
  sheets.respond(reply,turn,validated=>{
   audit=gameplay.spatialAudit(identity.id,result.metrics,validated,{origin,originId:locations.hereId,priorTrip,priorTarget,action:resolution?null:action})
   if(ref)audit.suggestion=selected?'current':'revalidated'
   agreements.prepare(validated,ctx,audit)
   if(!outside)require('./missoes').prepare(validated,atlas.records,ctx.handledChoice?null:payload.choice,action)
   if(ctx.questFact)validated.world.push(ctx.questFact)
   const arrivalLine=validated.movement?.arrivalLine
   authority.resolve(validated,{origin,atlas,locations,outside,index,action,audit,prepareNPC:location=>sheets.prepare(validated,location,audit,arrivalLine),priorTrip,selected,travelCheck:['intended','travelling','redirected'].includes(pendingCheck?.authority?.movement),successfulCheck:resolution?.outcome==='sucesso',failedCheck:resolution?.outcome==='falha',
    priorTarget,priorNames:priorTarget?previous._travelNames:undefined,
    history:publicState.log.map(l=>l.turn).filter(t=>t&&!t.outside&&t.actor===index).slice(0,8),resolving:!!resolution,npcTurn,actorId:db.people[index]?.entityId,version:base})
   const decision=validated.authority
   if(!outside)spatial.checkContinuity(validated,ctx,memoryUpdate)
   resources.prepare(validated,ctx,audit)
   if(decision.requiresApproval&&!audit.confirmationReason)audit.confirmationReason='legacy-arrival'
   if(decision.reviewNarrative)audit.confirmationReason='uncertain-departure'
   audit.after={name:decision.destination,id:decision.locationId,trip:validated._travel||validated._travelTarget||null,movement:decision.movement}
   for(const row of audit.resources||[])if(row.discarded)gameplay.locationEvent(audit,row.discarded,'discarded','Anotação acessória incompatível, sem efeito na ficha.')
   for(const code of decision.discarded)gameplay.locationEvent(audit,code,'discarded')
   for(const code of new Set(audit.npcs?.map(e=>e.discarded).filter(Boolean)))gameplay.locationEvent(audit,code,'discarded')
   const rewardPlan=!outside&&require('./recompensas').plan(validated,db,index)
   validated.authority.rewardCycle=true
   if(rewardPlan)validated.authority.rewardPlan=rewardPlan
   validated.authority.questCycle=true
   checks.prepare(validated,resolution,req.campaignId)
   if(db.board?.mode&&!outside){
    validated.authority.encounter={campaign:req.campaignId,round:db.board.round,active:db.board.active}
    if(!validated.check&&validated.combat?.end)validated.authority.endEncounter=true
    if(npcTurn&&limits.speed!=null)validated.authority.npcSpeed=limits.speed
    validated.authority.npc=!!JSON.parse(input).npc
    try{require('./combate').resolveCombat(structuredClone(db.board),validated,db)}catch(e){throw Object.assign(e,{code:'COMBAT',status:422})}
   }
   damage.prepareTurn(validated,db,req.campaignId)
   if(ctx.agreement)audit.agreement.authorized=ctx.agreement.op
   const trace=decision.contract||audit.npcs||audit.resources||audit.agreement?audit:undefined
   if(trace)gameplay.locationEvent(trace,decision.requiresApproval?'confirmation-required':'validated','proposed')
   require('./publico').stage(validated,req.campaignId,base,turns[0]?.memory,trace)
   validated.authority.intentId=identity.id
   validated.authority.signature=authority.proof(validated)
  })
 }catch(e){
  if((e.resourceCode||e.locationCode||e.npcCode)&&audit)gameplay.locationEvent(audit,e.resourceCode||e.locationCode||e.npcCode,'rejected',e.message)
  if((e.code==='RESOURCE'||e.code==='NPC'||e.code==='LOCATION'||e.code==='CHECK'||e.code==='COMBAT'||e instanceof damage.DamageError)&&!res.destroyed)return reply.writeHead(422).end(require('./publico').scrub(e.message)+' Sua ação continua no rascunho.')
  if(e.message==='LIMIT')return reply.writeHead(429).end('Limite de chamadas atingido. Sequência pausada. Retome explicitamente para continuar.')
  const reasons={AUTH:'Credencial ausente ou inválida no servidor.',REJECTED:'Modelo, endpoint ou esforço recusado pelo provedor.',PROVIDER:'Provedor indisponível.',TIMEOUT:'Tempo esgotado.',INVALID:'Resposta inválida.',CONFIG:'Confira a configuração da IA.',UNSUPPORTED:'Modelo incompatível.'}
  if(!res.destroyed&&!res.headersSent)reply.writeHead(502).end((Object.hasOwn(reasons,e.message)?reasons[e.message]:'Confira conexão, login e disponibilidade do narrador.')+' Sua ação continua no rascunho.')
 }finally{finish(replyBody,res.destroyed?499:res.statusCode)}
}
