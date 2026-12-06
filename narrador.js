const fs=require('fs')
const {spawn}=require('child_process')
const path=require('path')
let busy=false
const read=name=>fs.readFileSync(name,'utf8')
module.exports=async function narrate(req,res,data,hash){
 let input=''
 req.setEncoding('utf8')
 for await(const chunk of req){
  input+=chunk
  if(input.length>30000)return res.writeHead(413).end()
 }
 if(busy)return res.writeHead(429).end('Já existe um turno em andamento.')
 if(req.headers['x-version']!==hash(data))return res.writeHead(409).end('A campanha mudou. Recarregue antes de jogar.')
 const {action,index,regions,full,fast,intent}=JSON.parse(input)
 const provider=JSON.parse(input).provider==='local'?'local':'codex'
 const db=JSON.parse(data)
 const turns=db.log.filter(l=>l.turn).map(l=>l.turn)
 const recent=turns.slice(0,full&&provider!=='local'?14:provider==='local'?5:10).reverse().map(({name,action,lines,check,outside})=>({name,action,lines,check,outside}))
 const direction=JSON.parse(read('direcao.json')),started=Date.now()
 const dnd=db.system==='dnd'
 const docs=dnd?[]:fs.readdirSync('.').filter(n=>/^Limiar_(Canon|Diretrizes).*\.md$/i.test(n)).sort().reverse().map(n=>provider==='local'?(n.includes('Diretrizes')?read(n).slice(0,7000):require('./contexto')(read(n),action+' '+(turns[0]?.scene||'Nhal-Veyr')).slice(0,9000)):full||n.includes('Diretrizes')?read(n):require('./contexto')(read(n),action+' '+(turns[0]?.scene||'Nhal-Veyr')))
 const useFull=full&&provider!=='local',useFast=fast||provider==='local'
 const incremental=!useFull&&turns.length%8!==0
 const pace=useFull?'':'Ritmo ágil: ajuste a extensão ao arco da ação. Preserve diálogos, agência e desfecho; expanda quando pedido. Retorne apenas campos alterados.\n'
 const campaign=dnd?direction.dnd+'\n'+require('./livros').context(db,index,action,turns[0],useFull,useFast)+'\n'+(incremental?'memory apenas novidades':'memory cumulativa')+'\n':pace+'Conduza arcos até seu clímax e desfecho. O mundo e os adversários tomam iniciativa. Evite encadear salas de transição ou adiar resoluções já conquistadas.\n'+`Narre o RPG Limiar em português brasileiro, seguindo as diretrizes e o estilo da conversa. Apenas gere a resposta estruturada. Não use ferramentas, arquivos ou comandos. Preserve agência, segredos e incertezas. Continue exatamente do último turno. Para dúvidas fora da cena, responda sem avançar. Não imponha rolagens nem invente resultados de dados. Use os dados locais quando pertinentes.
lines em ordem, speaker "Narrador" para prosa, "Sistema" para leituras, nome do personagem para cada fala, sem markdown. scene é título curto do lugar e momento. mood acompanha a cena. ${incremental?'memory contém APENAS novidades deste turno, em até 30 palavras. O servidor acumula.':'memory é resumo cumulativo das novidades desde o início da mesa, decisões e pendências, até 450 palavras.'} changes são atualizações de estado para a ficha ativa, apenas mudanças fundamentadas, value substitui o campo inteiro (preserve detalhes válidos). HP apenas percentual explicitamente estabelecido. reserve é saldo em pts, % ou descrição sem falsa precisão. Para wounds/fatigue use nome exato da região, grade 1 a 4 ou 0 para limpar, value como anotação. Outros campos region vazio e grade 0. OBRIGATÓRIO: ao ativar/desativar formas ou Strain atualize conditions com uma linha por estado atual, removendo leituras antigas. A cada gasto ou recuperação de Aether atualize reserve. Com saldo numérico anterior, estime gasto líquido contextual se necessário e devolva saldo numérico isolado (ex. ≈92,5 pts ou ≈80%), mantendo ≈ se a base era estimada. Explique estimativas na linha Sistema como simulação de mesa, nunca medição canônica. Não desconte novamente ações já registradas. Se impossível estimar, marque sem leitura. Atualize ferimentos e fadiga localizados quando confirmados. Tabuleiro manual ilustrativo. Retorne used com nomes exatos das técnicas executadas. Prefira respostas ágeis. A ficha rege números e edições manuais. Para posição, objetos em uso e andamento da cena, prevalece o último acontecimento narrado. Atualize scene em 1–3 frases sempre que mudar a situação. Nunca recopie trajetos antigos.
Conduza um mundo ativo. Resolva a intenção inteira até a próxima decisão significativa. Se o jogador esperar, continuar ou pedir "até", avance o tempo até o resultado ou um impedimento concreto. Preserve incerteza sobre o passado e números desconhecidos, mas crie consequências novas plausíveis, reações e pistas utilizáveis no presente. Se os últimos turnos repetiram o cenário, desenvolva um fio pendente com mudança observável que permita agir. Não force sucesso, não escolha pelo jogador nem transforme cada observação em outro enigma. Preserve no resumo o objetivo maior, decisões, desfechos e fios pendentes. Eventos recentes prevalecem sobre snapshots antigos.
`+docs.join('\n')+'\nHistória Atual, antes da mesa:\n'+ (db.title?'Campanha independente. Wyrdal e seus eventos são referências históricas, nunca o jogador atual.':useFull||!turns.length?read('continuidade.txt'):read('continuidade.txt').slice(-3500))
 const prompt=direction.common+'\n'+campaign+'\nMesa local:\n'+JSON.stringify({
 memory:turns[0]?.memory,recent,people:db.people.map(({photo,...p})=>useFull?p:{...p,skills:p.skills.map(([n,e,...rest])=>[n,action.toLowerCase().includes(n.toLowerCase())?e:e.slice(0,120),...rest])}),board:db.board,active:index,regions,notes:db.notes,
 intent,atlas:require('./mundo')(db).records.map(({history,portrait,voice,...fact})=>fact),passivePerception:JSON.parse(input).passive,events:db.log.slice(0,provider==='local'?12:35).reverse().map(l=>l.message),action})+'\nAntes de responder, verifique a sequência recente. Se já houve espera ou inspeções sem progresso, faça a situação evoluir até uma oportunidade, consequência ou obstáculo concreto que mude as opções do jogador. Uma alteração meramente decorativa seguida de mais silêncio não resolve a espera. Respeite perguntas fora da cena. Verificação final: toda oferta de tarefa ou pedido de ajuda de um NPC exige uma entrada world kind Missão status Oferecida com objetivo, giver e reward (a combinar se desconhecida). Use Lugar Visitado ao chegar e registre pistas e relações reveladas. Respeite intent e decisões do atlas.'
 if(provider==='local'){
  busy=true
  let generated=''
  try{
   const active=db.people[index]||{}
   const activeSkills=Array.isArray(active.skills)?active.skills:[]
   const activeItems=Array.isArray(active.items)?active.items:[]
   const relevantSkills=activeSkills.filter(([name])=>action.toLowerCase().includes(String(name).toLowerCase())).slice(0,3)
   const dndContext=dnd?require('./livros').context(db,index,action,turns[0],false,true):''
   const localState={
    campaign:db.title||'Campanha Limiar',scene:turns[0]?.scene||active.scene||'',memory:(turns[0]?.memory||'').slice(-750),
    recent:recent.slice(-2).map(t=>({name:t.name,action:String(t.action||'').slice(0,150),lines:(t.lines||[]).slice(-2).map(l=>({speaker:l.speaker,text:String(l.text).slice(0,140)})),check:t.check})),
    character:{name:active.name,role:active.role,stats:active.stats,resources:active.resources,conditions:active.conditions,
     skills:[...relevantSkills,...activeSkills.filter(s=>!relevantSkills.includes(s)).slice(0,3)].map(([name,desc])=>[name,String(desc).slice(0,100)]),
     items:activeItems.filter(x=>action.toLowerCase().includes(String(x).toLowerCase())).slice(0,2).concat(activeItems.slice(0,3)),
     wounds:active.wounds,fatigue:active.fatigue,dnd:active.dnd},
    party:db.people.filter((_,i)=>i!==index).map(p=>({name:p.name,role:p.role})),
    board:db.board,regions,notes:String(db.notes||'').slice(-300),
    knownWorld:require('./mundo')(db).records.slice(-4).map(({kind,name,place,status,note})=>({kind,name,place,status,note:String(note||'').slice(0,60)})),
    events:db.log.slice(0,3).map(l=>String(l.message||'').slice(0,100)),intent,passivePerception:JSON.parse(input).passive,action
   }
   const source=dndContext||docs.join('\n')
   const compactSource=source.length>1600?source.slice(0,500)+'\n[trechos relevantes]\n'+source.slice(-1100):source
   const limiarLocalRules='No Limiar, conduza a intenção até uma decisão significativa e faça o mundo avançar. Nunca invente rolagens. Ao usar ou encerrar técnicas, atualize Aether em reserve e estados ativos em conditions, inclusive Strain. Registre ferimentos e fadiga por membro somente quando confirmados. used contém os nomes exatos das técnicas executadas. HP só muda quando explicitamente estabelecido. milestones apenas ao abrir, alterar ou concluir um avanço. Reações, pistas e consequências devem continuar a história.'
   const rules=dnd?direction.dnd.slice(0,2000):direction.common.slice(0,1300)+'\n'+limiarLocalRules+'\n'+compactSource+'\n'+campaign.slice(0,600)
   const localPrompt='Campanha: '+(db.title||'Limiar')+'\nREGRAS E CÂNONE:\n'+rules+'\nESTADO ATUAL (prevalece sobre versões antigas):\n'+JSON.stringify(localState)
   const fullSchema=JSON.parse(read('turno.json')),all=fullSchema.properties
   const localKeys=['scene','mood','lines','memory','changes','used','check',...(dnd?['dndUpdates','xpAward']:[])]
   const localSchema={type:'object',properties:Object.fromEntries(localKeys.map(k=>[k,all[k]])),required:localKeys,additionalProperties:false}
   const props=localSchema.properties
   props.scene.maxLength=75;props.memory.maxLength=120
   props.lines.maxItems=2;props.lines.items.properties.speaker.maxLength=32;props.lines.items.properties.text.maxLength=140
   props.changes.maxItems=2;props.changes.items.properties.value.maxLength=70;props.changes.items.properties.region.maxLength=30
   props.used.maxItems=3;props.used.items.maxLength=60
   if(dnd){props.dndUpdates.maxItems=2;props.xpAward.anyOf[1].properties.reason.maxLength=90}
   const checkObject=props.check.anyOf.find(v=>v.type==='object')
   for(const key of ['key','reason'])if(checkObject.properties[key])checkObject.properties[key].maxLength=75
   const response=await fetch('http://127.0.0.1:11434/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(90000),body:JSON.stringify({model:'qwen2.5-coder:0.5b',stream:false,format:localSchema,keep_alive:'10m',options:{temperature:0.2,num_ctx:4096,num_predict:650,num_batch:128,num_gpu:20},messages:[{role:'system',content:'Você narra RPG em português brasileiro. Siga exatamente o schema JSON. Escreva até 2 frases curtas; memory no máximo 20 palavras. changes só incluem novidades necessárias. Preserve escolhas. Nunca invente dados. Se precisar de teste, preencha check e pare antes do resultado. Campos sem atualização usam [] ou null.'},{role:'user',content:localPrompt}]})})
   if(!response.ok)throw Error('Ollama respondeu HTTP '+response.status+'.')
   const result=await response.json(),raw=result.message?.content
   if(!raw)throw Error('O modelo local não retornou uma resposta.')
   generated=' (contexto '+localPrompt.length+' caracteres; '+result.eval_count+' tokens gerados)'
   const turn=JSON.parse(raw)
   Object.assign(turn,{dndUpdates:turn.dndUpdates||[],explored:[],xpAward:turn.xpAward??null,milestone:null,world:[],used:turn.used||[],changes:turn.changes||[],check:turn.check??null,memory:turn.memory||turns[0]?.memory||''})
   const required=Object.keys(JSON.parse(read('turno.json')).properties)
   if(required.some(key=>!Object.hasOwn(turn,key))||!Array.isArray(turn.lines)||!turn.lines.length)throw Error('A resposta local veio incompleta.')
   if(incremental||!turn.memory?.trim())turn.memory=[turns[0]?.memory,turn.memory].filter(Boolean).join('\n')
   turn.metrics={usage:{input_tokens:result.prompt_eval_count,output_tokens:result.eval_count},promptChars:localPrompt.length,provider:'local',model:'qwen2.5-coder:0.5b',system:req.systemVersion,narrator:direction.version,mode:'Local',ms:Date.now()-started}
   res.setHeader('Content-Type','application/json')
   res.end(JSON.stringify(turn))
  }catch(e){
   res.writeHead(502).end((e.name==='TimeoutError'?'O narrador local demorou demais. Tente de novo ou troque para Codex.':e.message==='fetch failed'?'Ollama não está disponível. Abra o Limiar pelo atalho que inicia o Ollama ou selecione Codex.':'Narrador local: '+e.message+generated+' Troque para Codex ou tente novamente.'))
  }finally{busy=false}
  return
 }
 const dir=fs.mkdtempSync(path.join(require('os').tmpdir(),'limiar-'))
 const output=path.join(dir,'reply.json')
 busy=true
 try{
  const args=['exec','--json',...(full?[]:['-m',fast?'gpt-6-luna':'gpt-6.2-sol','-c','model_verbosity="low"']),'--ephemeral','--ignore-user-config','--ignore-rules','--skip-git-repo-check','-s','read-only','--disable','shell_tool','--disable','apps','-c','web_search="disabled"','-c','model_reasoning_effort="low"','--output-schema',path.resolve('turno.json'),'-o',output,'-']
  const child=spawn(process.env.LIMIAR_CODEX||'codex.exe',args,{cwd:dir,windowsHide:true,stdio:['pipe','pipe','ignore'],timeout:240000})
  let usage=null
  require('readline').createInterface({input:child.stdout}).on('line',line=>{
   try{const event=JSON.parse(line);if(event.type==='turn.completed')usage=event.usage}catch{}
  })
  res.on('close',()=>{if(child.exitCode===null) child.kill()})
  child.stdin.on('error',()=>{})
  child.stdin.end(prompt)
  const code=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',resolve)})
  if(code!==0)throw Error()
  const turn=JSON.parse(read(output))
  if(incremental||!turn.memory?.trim())turn.memory=[turns[0]?.memory,turn.memory].filter(Boolean).join('\n')
  turn.metrics={usage,promptChars:prompt.length,provider:'codex',model:full?"padrão CLI":fast?"gpt-6-luna":"gpt-6.2-sol",system:req.systemVersion,narrator:direction.version,mode:full?'Completo':fast?'Ágil':'Narrativo',ms:Date.now()-started}
  if(!turn.lines?.length) throw Error()
  res.setHeader('Content-Type','application/json')
  res.end(JSON.stringify(turn))
 }catch{
  res.writeHead(502).end('O Codex não concluiu o turno. Confira conexão, login e limite de uso. Sua ação continua no rascunho.')
 }finally{
  busy=false
  fs.rmSync(output,{force:true})
  try{fs.rmdirSync(dir)}catch{}
 }
}
