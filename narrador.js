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
 const db=JSON.parse(data)
 const turns=db.log.filter(l=>l.turn).map(l=>l.turn)
 const recent=turns.slice(0,full?14:10).reverse().map(({name,action,lines,check,outside})=>({name,action,lines,check,outside}))
 const direction=JSON.parse(read('direcao.json')),started=Date.now()
 const dnd=db.system==='dnd'
 const docs=dnd?[]:fs.readdirSync('.').filter(n=>/^Limiar_(Canon|Diretrizes).*\.md$/i.test(n)).sort().reverse().map(n=>full||n.includes('Diretrizes')?read(n):require('./contexto')(read(n),action+' '+(turns[0]?.scene||'Nhal-Veyr')))
 const incremental=!full&&turns.length%8!==0
 const pace=full?'':'Ritmo ágil: ajuste a extensão ao arco da ação. Preserve diálogos, agência e desfecho; expanda quando pedido.  Retorne apenas campos alterados.\n'
 const campaign=dnd?direction.dnd+'\n'+require('./livros').context(db,index,action,turns[0],full,fast)+'\n'+(incremental?'memory apenas novidades':'memory cumulativa')+'\n':pace+'Conduza arcos até seu clímax e desfecho. O mundo e os adversários tomam iniciativa. Evite encadear salas de transição ou adiar resoluções já conquistadas.\n'+`Narre o RPG Limiar em português brasileiro, seguindo as diretrizes e o estilo da conversa. Apenas gere a resposta estruturada. Não use ferramentas, arquivos ou comandos. Preserve agência, segredos e incertezas. Continue exatamente do último turno. Para dúvidas fora da cena, responda sem avançar. Não imponha rolagens nem invente resultados de dados. Use os dados locais quando pertinentes.
lines em ordem, speaker "Narrador" para prosa, "Sistema" para leituras, nome do personagem para cada fala, sem markdown. scene é título curto do lugar e momento. mood acompanha a cena. ${incremental?'memory contém APENAS novidades deste turno, em até 30 palavras. O servidor acumula.':'memory é resumo cumulativo das novidades desde o início da mesa, decisões e pendências, até 450 palavras.'} changes são atualizações de estado para a ficha ativa, apenas mudanças fundamentadas, value substitui o campo inteiro (preserve detalhes válidos). HP apenas percentual explicitamente estabelecido. reserve é saldo em pts, % ou descrição sem falsa precisão. Para wounds/fatigue use nome exato da região, grade 1 a 4 ou 0 para limpar, value como anotação. Outros campos region vazio e grade 0. OBRIGATÓRIO: ao ativar/desativar formas ou Strain atualize conditions com uma linha por estado atual, removendo leituras antigas. A cada gasto ou recuperação de Aether atualize reserve. Com saldo numérico anterior, estime gasto líquido contextual se necessário e devolva saldo numérico isolado (ex. ≈92,5 pts ou ≈80%), mantendo ≈ se a base era estimada. Explique estimativas na linha Sistema como simulação de mesa, nunca medição canônica. Não desconte novamente ações já registradas. Se impossível estimar, marque sem leitura. Atualize ferimentos e fadiga localizados quando confirmados. Tabuleiro manual ilustrativo. Retorne used com nomes exatos das técnicas executadas. Prefira respostas ágeis. A ficha rege números e edições manuais. Para posição, objetos em uso e andamento da cena, prevalece o último acontecimento narrado. Atualize scene em 1–3 frases sempre que mudar a situação. Nunca recopie trajetos antigos.
Conduza um mundo ativo. Resolva a intenção inteira até a próxima decisão significativa. Se o jogador esperar, continuar ou pedir "até", avance o tempo até o resultado ou um impedimento concreto. Preserve incerteza sobre o passado e números desconhecidos, mas crie consequências novas plausíveis, reações e pistas utilizáveis no presente. Se os últimos turnos repetiram o cenário, desenvolva um fio pendente com mudança observável que permita agir. Não force sucesso, não escolha pelo jogador nem transforme cada observação em outro enigma. Preserve no resumo o objetivo maior, decisões, desfechos e fios pendentes. Eventos recentes prevalecem sobre snapshots antigos.
`+docs.join('\n')+'\nHistória Atual, antes da mesa:\n'+ (db.title?'Campanha independente. Wyrdal e seus eventos são referências históricas, nunca o jogador atual.':full||!turns.length?read('continuidade.txt'):read('continuidade.txt').slice(-3500))
 const prompt=direction.common+'\n'+campaign+'\nMesa local:\n'+JSON.stringify({
 memory:turns[0]?.memory,recent,people:db.people.map(({photo,...p})=>full?p:{...p,skills:p.skills.map(([n,e,...rest])=>[n,action.toLowerCase().includes(n.toLowerCase())?e:e.slice(0,120),...rest])}),board:db.board,active:index,regions,notes:db.notes,
 intent,atlas:require('./mundo')(db).records.map(({history,portrait,voice,...fact})=>fact),passivePerception:JSON.parse(input).passive,events:db.log.slice(0,35).reverse().map(l=>l.message),action})+'\nAntes de responder, verifique a sequência recente. Se já houve espera ou inspeções sem progresso, faça a situação evoluir até uma oportunidade, consequência ou obstáculo concreto que mude as opções do jogador. Uma alteração meramente decorativa seguida de mais silêncio não resolve a espera. Respeite perguntas fora da cena. Verificação final: toda oferta de tarefa ou pedido de ajuda de um NPC exige uma entrada world kind Missão status Oferecida com objetivo, giver e reward (a combinar se desconhecida). Use Lugar Visitado ao chegar e registre pistas e relações reveladas. Respeite intent e decisões do atlas.'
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
  turn.metrics={usage,promptChars:prompt.length,model:full?"padrão CLI":fast?"gpt-6-luna":"gpt-6.2-sol",system:req.systemVersion,narrator:direction.version,mode:full?'Completo':fast?'Ágil':'Narrativo',ms:Date.now()-started}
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
