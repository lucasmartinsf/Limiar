const {isDeepStrictEqual:equal}=require('node:util')
const {spendTurn,cannotAct,resolveCombat,nextCombat,spendMovement}=require('./combate')
function reject(message,status=422){throw Object.assign(Error(message),{code:'COMBAT',status})}
function validateActor(db,actor,npc,resolving){
 const b=db.board
 if(!b?.mode)return
 const unit=b.tokens[b.active]
 if(cannotAct(db,unit))reject('Participante sem condições de agir.',409)
 if(b.setup||!unit||actor!==b.player||(!resolving&&Boolean(npc)===Boolean(unit.hero)))reject('Participante ou fase incompatível com o encontro.',409)
}
function npcLimits(db){
 if(db.system!=='dnd')return {}
 const unit=db.board.tokens[db.board.active]
 const sheet=require('./combate').participantSheet(db.people,unit)
 const ref=!sheet&&require('./npc').sheetFor(db,unit).ref
 const monster=ref&&require('./livros').combatBooks.monsters.get(ref.toLowerCase())
 const rogue=sheet?.role==='Rogue'&&Number(sheet.level)>=2
 const nimble=monster?.bonus?.some?.(b=>b.name==='Nimble Escape')
 const bonuses=rogue||nimble?['Disengage','Desengajar','Hide','Esconder']:[]
 if(rogue)bonuses.push('Dash','Disparada')
 return {speed:sheet?.dnd?.speed??monster?.speed?.walk,bonuses}
}
function checkBonusAction(db,bonus,limits){
 if(db.system==='dnd'&&bonus&&!limits.bonuses.some(s=>s.toLowerCase()===bonus.trim().toLowerCase()))
  reject('Ação bônus sem capacidade confirmada para este NPC.')
}
function authoritativeBoard(db,turn,submitted,campaign){
 if(!db.board?.mode||turn.outside){
  if(!equal(require('./publico').publicValue(db.board??null,'board',db.system??'limiar'),submitted??null))reject('Tabuleiro incompatível com o turno.')
  return db.board??null
 }
 if(!equal(turn.authority?.encounter,{campaign,round:db.board.round,active:db.board.active}))reject('Decisão de encontro inválida.')
 if(turn.authority.endEncounter&&turn.authority.approved!==true)reject('Confirme o encerramento do encontro.')
 validateActor(db,turn.actor,turn.authority.npc,turn.resolved)
 let result
 try{result=resolveCombat(structuredClone(db.board),turn,db)}catch(e){reject(e.message)}
 if(!equal(require('./publico').publicValue(result,'board',db.system??'limiar'),submitted))reject('O tabuleiro diverge do resultado da mesa.')
 return result
}
function apply(db,c,version,expected,face){
 if(!c||typeof c.id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(c.id)||!['advance','end','move','attack','skip'].includes(c.type))reject('Comando de encontro inválido.')
 const fields=['id','type','actor','active','round',...(c.type==='attack'&&Object.hasOwn(c,'beforeAttack')?['beforeAttack']:[]),...(c.type==='move'?['cell']:c.type==='attack'?['target','weapon','distance']:[])]
 if(!equal(Object.keys(c).sort(),fields.sort()))reject('Campos inesperados no comando de encontro.')
 const prior=db.log.find(l=>l.encounter?.id===c.id)
 if(prior){
  if(!equal(prior.encounter,c))reject('Identificador de encontro reutilizado.',409)
  return false
 }
 if(db._undoneEncounter?.includes(c.id))reject('Comando já desfeito.',409)
 if(version!==expected)reject('A campanha mudou.',409)
 const b=structuredClone(db.board),unit=b?.tokens?.[b.active]
 if(!b?.mode||!unit||c.actor!==b.player||c.active!==b.active||c.round!==b.round||db.log.find(l=>l.turn)?.turn.check)reject('Participante ou turno indisponível.',409)
 if(c.type!=='end'&&c.type!=='skip'&&cannotAct(db,unit))reject('Participante sem condições de agir.',409)
 let hit
 if(c.type==='attack'){
  if(db.system!=='dnd')reject('Ataque indeterminado · este sistema não define ataque por d20 contra CA.')
  if(Object.hasOwn(c,'beforeAttack')){
   const step=c.beforeAttack
   if(unit.hero||!step||!equal(Object.keys(step).sort(),['bonus','cell','movement'])||
      typeof step.bonus!=='string'||typeof step.movement!=='string'||(step.cell!==null&&!Number.isInteger(step.cell)))reject('Preparação de ataque inválida.')
   const limits=npcLimits(db)
   checkBonusAction(db,step.bonus,limits)
   try{spendTurn(b,step,db,limits.speed)}catch(e){reject(e.message)}
  }
  hit=require('./ataque').attack(db,b,c,require('./livros').combatBooks,face)
 }else if(c.type==='skip'){
  if(b.setup||!cannotAct(db,unit))reject('O participante pode agir.',409)
  nextCombat(b)
 }else if(c.type==='end')delete b.mode
 else{
  if(!unit.hero||b.setup)reject('Aguarde o turno do jogador.',409)
  if(c.type==='advance')nextCombat(b)
  else{
   if(b.mode!=='grid'||!Number.isInteger(c.cell)||c.cell<0||c.cell>=96||b.tokens.some(t=>t.cell===c.cell))reject('Destino inválido.')
   try{spendMovement(b,{cell:c.cell},db)}catch(e){reject(e.message)}
   b.used.movement=[b.used.movement,unit.cell+' → '+c.cell].filter(Boolean).join(', ')
   unit.cell=c.cell
  }
 }
 const messages={skip:'participante sem condições de agir · '+unit.name,end:'encerrado',advance:'fim do turno',move:'movimento'}
 db.log.unshift({encounter:c,...(hit?{attack:hit.receipt,attackSecond:hit.second}:{}),i:hit?.i??c.actor,previous:hit?.previous??db.people[c.actor],previousBoard:db.board,notes:db.notes,time:new Date().toLocaleString('pt-BR'),message:hit?(c.beforeAttack?[c.beforeAttack.movement,c.beforeAttack.bonus].filter(Boolean).join(' · ')+' · ':'')+hit.receipt.attacker+' → '+hit.receipt.target+' · '+hit.receipt.weapon+' · '+hit.receipt.outcome+' ('+hit.receipt.roll.total+' vs CA '+hit.receipt.ac+')'+(hit.receipt.damage?' · dano '+hit.receipt.damage.amount+' · PV '+hit.receipt.damage.hp:''):'Combate · '+messages[c.type]})
 db.board=b
 return true
}
function guardSave(old,next,campaign){
 const b=old?.board,n=next.board,last=old?.log[0],entry=next.log[0]
 const undone=last&&equal(next.log,old.log.slice(1))&&equal(next.people,old.people.map((p,i)=>i===last.i&&last.previous?last.previous:last.attackSecond?.i===i?last.attackSecond.previous:p))&&equal(next.notes,last.notes)
 if(Object.hasOwn(next,'_undoneEncounter'))reject('Histórico privado do encontro.')
 if(old?._undoneEncounter)next._undoneEncounter=old._undoneEncounter
 if(undone&&Object.hasOwn(last,'previousBoard')&&equal(n,last.previousBoard)){
  if(last.encounter||last.turn?.authority?.encounter||last.rollIntent?.initiative&&last.previousBoard?.mode)
   next._undoneEncounter=[...(old._undoneEncounter??[]),last.encounter?.id??last.turn?.id??last.rollIntent.id]
  return
 }
 const protectedRows=log=>log.flatMap((l,i)=>l.encounter||l.attack||l.attackSecond||l.previousBoard?.mode||l.turn?.authority?.encounter?
  [[log.length-i,l.encounter,l.attack,l.attackSecond,l.attack?l.message:null,l.previousBoard,l.turn?.authority?.encounter,l.turn?.combat,l.turn?.combatSummary,l.i,l.previous]]:[])
 const added=next.log.length===(old?.log.length??0)+1
 if(!equal(protectedRows(old?.log??[]),protectedRows(added?next.log.slice(1):next.log))||added&&(entry.encounter||entry.attack||entry.attackSecond))reject('Histórico do encontro alterado.')
 if(added&&entry.previousBoard?.mode&&!equal(entry.previousBoard,b))reject('Histórico de tabuleiro inválido.')
 if(!b?.mode&&!n?.mode)return
 if(added&&(entry.previousBoard!==undefined||entry.turn&&!entry.turn.outside)){
  if(!equal(entry.previous,old?.people[entry.i])||!equal(entry.notes,old?.notes))reject('Registro anterior do participante incompatível.')
 }
 if(added&&entry.turn){
  if(b?.mode&&!entry.turn.outside&&!equal(entry.previousBoard,b))reject('Estado anterior do encontro inválido.')
  next.board=authoritativeBoard(old,entry.turn,n,campaign)
  return
 }
 if(equal(b,n)){
  if(added&&Object.hasOwn(entry,'previousBoard')&&!equal(entry.previousBoard,b))reject('Estado anterior inválido.')
  return
 }
 if(!added||!equal(entry.previousBoard,b??null)||n?.setup!==true||!['grid','story'].includes(n.mode)||b?.mode&&!b.setup||
    !Number.isInteger(n.player)||!next.people[n.player]||!Array.isArray(n.tokens)||!n.tokens.length||n.tokens.length>96||
    n.round!==1||!equal(n.used,{})||!Number.isInteger(n.active)||!n.tokens[n.active]||n.tokens.filter(t=>t.hero).length!==1||
    !n.tokens.some(t=>t.hero&&t.name===next.people[n.player].name)||new Set(n.tokens.map(t=>t.entityId||t.name)).size!==n.tokens.length||
    n.tokens.some(t=>typeof t.name!=='string'||!t.name.trim()||typeof t.enemy!=='boolean'||(t.hero!=null&&typeof t.hero!=='boolean')||!Number.isFinite(t.init)||!Number.isInteger(t.cell)||t.cell<0||t.cell>=96)||new Set(n.tokens.map(t=>t.cell)).size!==n.tokens.length||
    (b?.mode&&(n.mode!==b.mode||n.player!==b.player))||old?.log.find(l=>l.turn)?.turn.check)reject('Alteração do encontro não autorizada.')
}
module.exports={npcLimits,checkBonusAction,apply,validateActor,authoritativeBoard,guardSave}
