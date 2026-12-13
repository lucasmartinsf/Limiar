// The only monetary balance is the active D&D sheet. Dialogue is evidence, never a ledger.
const {key}=require('./localizacao')
function reject(reason,resourceCode='incompatible-resource'){
 throw Object.assign(Error(reason),{code:'RESOURCE',status:422,resourceCode})
}

// Preserve the existing GP / PO notation. Never infer a balance from prose.
function gold(value){
 const m=typeof value==='string'&&value.trim().match(/^(\d+)(?:[.,](\d{1,2}))?\s*(GP|PO)$/i)
 if(!m)reject('Valor monetário desconhecido. Confira a ficha D&D em GP ou PO.','unknown-balance')
 const cents=Number(m[1])*100+Number((m[2]||'').padEnd(2,'0'))
 if(!Number.isSafeInteger(cents))reject('Valor monetário inválido.','invalid-amount')
 return {cents,unit:m[3].toUpperCase()}
}
function balance(value,delta){
 const {cents,unit}=gold(value)
 const total=cents+delta
 if(!Number.isSafeInteger(total))reject('Saldo monetário inválido.','invalid-amount')
 if(total<0)reject('Saldo insuficiente em '+unit+'. Nenhum pagamento efetuado.','insufficient-balance')
 return Math.floor(total/100)+(total%100?'.'+String(total%100).padStart(2,'0').replace(/0$/,''):'')+' '+unit
}


// Recognize denomination-bearing amounts separately from plain counters such as "2/3".
const currency=/(?:\d+(?:[.,]\d+)?\s*(?:GP|PO|peças?\s+de\s+ouro)|(?:uma?|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez)\s+peças?\s+de\s+ouro)\b/giu
const prices=text=>String(text).match(currency)||[]
const monetary=value=>typeof value==='string'&&prices(value).length>0
function quote(value){
 const units={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10}
 const number=value.replace(/\s*peças?\s+de\s+ouro$/iu,'')
 return gold(number===value?value:(units[key(number)]??number)+' GP').cents
}
const names=p=>[p.name,...(p.aliases||[])].map(key).filter(Boolean)
const mentions=(text,p)=>names(p).some(n=>(' '+key(text)+' ').includes(' '+n+' '))
const textOf=t=>t.lines.map(l=>l.text).join(' ')
const moneyKeys=['payment','transfer','receipt']
function variants(){
 const amount={type:'string'},id={type:'string'}
 function shape(keys,fields){
  const properties={key:{type:'string',enum:keys},value:amount,...fields}
  return {type:'object',properties,required:Object.keys(properties),additionalProperties:false}
 }
 return [shape(['payment','transfer'],{recipientId:id,item:{type:'string'}}),shape(['receipt'],{payerId:id})]
}

// Only consecutive, public, persisted dialogue at the same location can supply missing terms.
// Never use the incoming narration, memory, unselected suggestions or another actor as authority.
function context(ctx,people){
 const {history,index,origin,originId}=ctx
 const turns=[]
 for(const row of history.slice(0,3)){
  const t=row.turn,a=t?.authority
  if(!a?.intentId||t.actor!==index||t.outside||t.check||a.resourcePlan?.payment||
     (originId&&a.locationId?originId!==a.locationId:key(a.destination)!==key(origin)))break
  turns.push(t)
 }
 if(!turns.length)return
 const latest=turns[0],text=key(textOf(latest))
 if(/\b(?:se terminar|se concluir|se fizer|caso|nao posso|nao aceito|recusou|sem acordo)\b/.test(text))return
 const ready=/\b(?:pagamento|recompensa|remuneracao)\b/.test(text)&&
  /\b(?:esta pront[oa]|pront[oa] para entrega|terminou|concluido|concluida|separa as moedas|pode receber)\b/.test(text)
 const offered=/\b(?:por|custa|preco|servico|cobra|pagamento|pagar|valor)\b/.test(text)&&!/\b(?:te pago|lhe pago|pago \d|pagarei|voce recebe)\b/.test(text)
 if(!ready&&!offered||/\b(?:nao foi feit[ao]|preciso que|antes de comecar)\b/.test(text))return
 const parties=t=>people.filter(p=>t.lines.some(l=>l.entityId?l.entityId===p.entityId:mentions(l.speaker,p)||mentions(l.text,p)))
 const partiesNow=parties(latest)
 if(partiesNow.length!==1)return
 const party=partiesNow[0],values=prices(textOf(latest)).map(quote)
 // A job may have been priced just before completion. The last line alone must
 // establish readiness. Older suggestions can expose a conflict but never fund a credit.
 if(ready&&!values.length){
  const hints=[]
  for(const t of turns){
   if(t!==latest){
    const actors=parties(t)
    if(actors.length!==1||actors[0]!==party||!/\b(trabalho|pagamento|pago|moedas|servico)\b/.test(key(textOf(t))))break
    values.push(...prices(textOf(t)).map(quote))
   }
   for(const s of t.suggestions||[])hints.push(...prices(s.text).map(quote))
  }
  if(values.length)values.push(...hints)
 }
 if(!values.length)return
 const terms=new Set(values)
 return {party,direction:ready?'credit':'debit',price:terms.size===1?values[0]:null,source:latest.authority.intentId,text,
  suggested:latest.suggestions?.some(s=>!s.check&&key(s.text)===key(ctx.action).replace(/ como combinado$/,''))}
}

function intention(ctx){
 const {action}=ctx,input=key(action).replace(/^eu /,'')
 if(/[?;]|[-+]\s*\d|\d[.,]\d+[.,]\d/.test(action)||/\b(nao|se|ou|talvez|caso|depois|amanha|antes|tento|recuso|desisto)\b/.test(input))return
 if(/^(?:confirmo e |aceito e )?(?:recebo|recolho|aceito receber)\b/.test(input))return 'credit'
 if(/^(pago|compro|transfiro)\b/.test(input)||/^(?:claro )?(?:tome|entrego|dou)\b/.test(input)&&
    (monetary(action)||/\b(?:pagamento|peca de ouro|moeda|quantia)\b/.test(input)))return 'debit'
 if(ctx.selected&&/^fechado\b/.test(input))return 'accept'
 if(/^(?:confirmo|aceito|sim|combinado)\b/.test(input))return 'accept'
}
function accepts(action,offer){
 const input=key(action)
 if(/^(sim|confirmo|aceito|combinado)$/.test(input))return true
 if(offer.suggested&&(monetary(action)||/\b(?:pagamento|servico|faca|recebo)\b/.test(input)))return true
 // A confirmation of an unrelated topic is not an acceptance of a price.
 const terms=key(action.replace(currency,'')).split(' ').filter(w=>w.length>3&&
  !['confirmo','aceito','combinado','como','pelo','pela','para','esse','essa'].includes(w))
 return terms.length>0&&terms.every(w=>offer.text.split(' ').includes(w)||names(offer.party).includes(w))
}
function checkMission(ctx,turn,party){
 const linked=f=>f.kind==='Missão'&&(f.giver===party.entityId||mentions(f.giver,party))
 if(ctx.locations.records.some(f=>linked(f)&&(!f.reward||monetary(f.reward)||f.status==='Consequência pendente'))||
    turn.world.some(f=>f.kind==='Missão')||/\b(?:missao|recompensa)\b/.test(key(ctx.action+' '+textOf(turn))))
  reject('Confira o cumprimento no atlas e entregue a recompensa pela missão.','quest-required')
}

function authorize(u,ctx,person,turn,row){
 const {action,locations,index,db,outside,npcTurn,resolution,selected}=ctx
 const credit=u.key==='receipt',direction=credit?'credit':'debit'
 const id=credit?u.payerId:u.recipientId
 row.type=u.key
 row.direction=direction
 const agreement=ctx.agreement
 const intent=agreement?agreement.direction:intention(ctx)
 const amount=gold(agreement?.value??u.value),input=key(action).replace(/^eu /,'')
 row.amount=balance('0 '+amount.unit,amount.cents)
 if(!amount.cents||!intent||outside||npcTurn||resolution||turn.check||turn.authority.movement==='arrived'||db.board?.mode)
  reject('Pagamento sem autorização inequívoca. Confira a operação e o acordo.','unauthorized-payment')
 if(intent!=='accept'&&intent!==direction)reject('Receber e pagar são operações distintas. Confira a direção.','direction-conflict')
 const people=locations.records.filter(r=>r.kind==='Pessoa')
 const named=people.filter(r=>mentions(action,r))
 const party=people.find(p=>p.entityId===id)
 if(!id||!party||!require('./npc').present(party,turn.authority)||named.length>1||named.length&&named[0]!==party)
  reject('Contraparte ausente, ambígua ou diferente da indicada.','invalid-recipient')
 if(!named.length&&/\b(?:para|ao) \w+/.test(input)&&intent==='debit')
  reject('O destinatário informado não foi identificado.','invalid-recipient')
 const offer=agreement?null:context(ctx,people)
 if(agreement){
  const a=agreement
  const kind=credit?'receipt':a.kind==='transfer'?'transfer':'payment'
  if(a.op!=='settle'||!a.settlement||a.npcId!==id||kind!==u.key||
     (u.item||'')!==(a.kind==='purchase'?a.subject:''))
   reject('Operação diferente do compromisso autorizado.','agreement-mismatch')
  if(amount.cents!==gold(u.value).cents)reject('Preço diferente do acordo.','agreement-price')
  row.source=a.id
 }
 const explicit=prices(action)
 if(explicit.length>1||explicit.length&&quote(explicit[0])!==amount.cents)
  reject('Preço diferente do valor autorizado.','price-conflict')
 if(offer){
  if(intent==='accept'&&!accepts(action,offer))reject('Confirme a oferta atual ou especifique o pagamento.','unclear-agreement')
  if(offer.party!==party)reject('Contraparte diferente da oferta atual.','invalid-recipient')
  if(offer.direction!==direction)reject('Direção diferente do acordo registrado.','direction-conflict')
  if(offer.price===null)reject('Há valores divergentes no acordo. Peça à contraparte que confirme o preço final.','ambiguous-price')
  if(offer.price!==amount.cents)reject('O valor não corresponde ao acordo.','price-conflict')
  row.source=offer.source
 }else if(!agreement&&(credit||intent==='accept'||!explicit.length||!named.length)){
  reject('Faltam preço, direção ou contraparte confirmados. Peça uma oferta clara.','missing-agreement')
 }
 if(credit&&!agreement)checkMission(ctx,turn,party)
 if(u.key==='transfer'&&!/^(transfiro|dou|entrego)\b/.test(input))reject('Transferência sem autorização direta.','unauthorized-payment')
 if(/\ba peca de ouro\b/.test(input)&&amount.cents!==100)reject('Uma peça corresponde a 1 GP.','price-conflict')
 const item=credit?'':u.item?.trim()
 if(item==null||item&&!input.startsWith('compro ')||u.key==='transfer'&&item||(input.startsWith('compro ')&&!item)||
    item&&(!key(item)||item.length>80||monetary(item)||/[\r\n,;×]/.test(item)||typeof person.items!=='string'||
     /\b\d+\b/.test(key(action.replace(explicit[0]||'','')))||!(' '+input+' ').includes(' '+key(item)+' '))||
    turn.changes.some(f=>f.field==='items'))reject('Compra ambígua. Especifique um item e o preço total.','invalid-purchase')
 const before=person.dnd.money,after=balance(before,credit?amount.cents:-amount.cents)
 const kind=credit?'receipt':item?'purchase':u.key==='transfer'?'transfer':'service'
 row.basis=selected?'suggestion':agreement?'agreement':offer?'context':'explicit'
 row.type=kind
 const summary='Moedas · '+before+' → '+after+(item?' · +1 '+item:'')
 return {actor:index,direction,kind,...(credit?{payerId:id}:{recipientId:id}),amount:row.amount,before,after,item,summary}
}

// Prose is a veto, never a source of permission to move money.
function verifyNarrative(turn,ctx,operation){
 if(ctx.outside)return
 const intent=intention(ctx)
 const transfer=(intent==='debit'||intent==='credit')&&(monetary(ctx.action)||/\b(pagamento|moeda|peca de ouro)\b/.test(key(ctx.action)))
 const accepted=!operation&&intent==='accept'&&context(ctx,ctx.locations.records.filter(r=>r.kind==='Pessoa'))
 let refusal=false,settled=false,pending=false,quoted=0,delivered=!!operation?.item
 const party=operation&&ctx.locations.records.find(p=>p.kind==='Pessoa'&&p.entityId===(operation.payerId||operation.recipientId))
 for(const l of turn.lines){
  for(const sentence of l.text.split(/[!;\n]|\.(?!\d)/)){
   const text=key(sentence)
   if(!text)continue
   if(/\b(?:recusa|recusou|nao aceita|nao paga|nao recebe|nao entrega|nao foi pago|sem pagar|saldo insuficiente|nao ha saldo)\b/.test(text)){
    refusal=true;continue
   }
   if(/\b(?:aguarda|espera|pendente|falta|ainda nao|antes de)\b/.test(text)&&/\b(?:pagamento|cobranca|entrega|receber|pagar)\b/.test(text))pending=true
   if(sentence.includes('?')||/^(?:pago|pagarei|ofereco) \d/.test(text)||/\b(?:se|quando|antes de|ainda nao|aguarda|oferece|pode receber|esta pronto|esta pronta)\b/.test(text))continue
   if(operation?.kind==='service'&&/\b(serve|servida|entrega|conclui|termina|realiza|executa|faz|marca)\b/.test(text))delivered=true
   const amounts=prices(sentence)
   const cash=amounts.length||/\b(pagamento|moedas?|recompensa|pecas? de ouro)\b/.test(text)
   const incoming=/\bvoce (?:recebe|recebeu|recolhe)\b|\b(?:pagamento|recompensa) (?:combinad[oa] )?(?:agora )?e (?:seu|sua)\b/.test(text)
   const outgoing=/\bvoce (?:paga|pagou|compra|comprou|gasta|gastou|entrega)\b/.test(text)
   if(cash&&(incoming||outgoing||/\b(?:entrega|entregou|entregue|recebido|recolhe|foi pago|esta pago|quitado|depositou|creditado)\b/.test(text))){
    settled=true
    quoted+=amounts.length
    if(quoted>1)reject('A narrativa descreve mais de uma quantia liquidada.','duplicate-transfer')
    if(party&&ctx.locations.records.some(p=>p.kind==='Pessoa'&&p!==party&&mentions(text,p)&&!mentions(text,party)))
     reject('A narrativa atribui o pagamento a outra pessoa.','invalid-recipient')
    const other=party&&names(party).some(name=>text.startsWith(name+' '))
    const toPlayer=incoming||other&&/\bentrega(?: as?| os?)? (?:\d|moedas?|pagamento)\b/.test(text)
    const fromPlayer=outgoing||other&&/\b(?:recolhe|recebe) (?:as? |os? )?(?:\d|moedas?|pagamento)\b/.test(text)
    if(operation&&((toPlayer&&operation.direction!=='credit')||(fromPlayer&&operation.direction!=='debit')))
     reject('A narrativa inverte a operação monetária.','direction-conflict')
    if(operation&&amounts.some(v=>quote(v)!==gold(operation.amount).cents))
     reject('Preço narrado diferente do valor autorizado.','price-conflict')
   }
  }
 }
 // A signed inventory delivery is independently verifiable. For a service consumed
 // immediately, require a result in the response, not just a debit or a quoted fee.
 if(operation&&(refusal||!settled&&(pending||!delivered||ctx.agreement&&!operation.item)))
  reject('A narrativa não confirma a entrega ou a liquidação proposta.','settlement-conflict')
 if(!operation&&(settled||!ctx.agreement&&!refusal&&!turn.check&&!ctx.npcTurn&&(transfer||accepted&&accepts(ctx.action,accepted))))
  reject('Transferência sem operação autorizada. Confira o pagamento ou a recompensa no atlas.','missing-transfer')
}
module.exports={prices,quote,mentions,intention,reject,gold,balance,monetary,moneyKeys,variants,authorize,verifyNarrative}
