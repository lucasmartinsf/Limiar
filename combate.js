function participantSheet(people,token){
 const matches=people.filter(p=>token.entityId?p.entityId===token.entityId:p.name===token.name||p.aliases?.includes(token.name))
 if(matches.length>1)throw Object.assign(Error('Ficha de participante ambígua.'),{code:'COMBAT',status:422})
 return matches[0]
}
function cannotAct(db,unit){
 if(db?.system!=='dnd'||!unit)return false
 const sheet=participantSheet(db.people,unit)
 const hp=sheet?sheet.hp:unit.hp
 const conditions=[unit.conditions,sheet?.conditions].flatMap(v=>typeof v==='string'?v.split(/[;,\n]/):Array.isArray(v)?v:[])
 return hp===0||hp==='0'||conditions.some(v=>/^(?:incapacitad[oa]|incapacitated|inconsciente|unconscious|paralisad[oa]|paralyzed|atordoad[oa]|stunned|petrificad[oa]|petrified|mort[oa]|dead)$/iu.test(String(v).trim()))
}
function nextCombat(b){
 b.active=(b.active+1)%b.tokens.length
 if(!b.active)b.round++
 b.used={}
}
function resolveCombat(b,t,dbState){
 if(t.check){
  const r=t.combat
  if(!b.tokens[b.active]?.hero&&r&&(r.end||r.action||r.bonus||r.movement||r.cell!=null))throw Error('Resolva o teste antes das consequências do NPC.')
  return b
 }
 if(b.setup||!b.mode)throw Error('Encontro não está ativo.')
 const r=t.combat,u=b.used,unit=b.tokens[b.active]
 if(cannotAct(dbState,unit))throw Error('Participante sem condições de agir.')
 const progress=r&&(r.action?.trim()||r.bonus?.trim()||r.movement?.trim()||r.cell!=null&&r.cell!==unit.cell)
 if(!r||(!unit.hero&&!r.end&&!progress&&!(r.done&&u.parts)))
  throw Error('Turno incompleto. A iniciativa foi mantida. Tente novamente.')
 if(!unit.hero&&!r.done&&!r.end&&(u.parts??0)>=2)throw Error('Conclua o turno com os recursos restantes.')
 spendTurn(b,r,dbState,t.authority?.npcSpeed)
 t.combatSummary=[unit.name,u.action,u.bonus,u.movement].filter(Boolean).join(' · ')
 if(r.end)delete b.mode
 else if(!unit.hero){if(r.done)nextCombat(b);else u.parts=(u.parts??0)+1}
 return b
}
function spendTurn(b,r,dbState,speed){
 const u=b.used,unit=b.tokens[b.active]
 for(const k of ['action','bonus'])if(r[k]&&u[k])throw Error('Recurso já usado neste turno.')
 spendMovement(b,r,dbState,speed)
 if(r.cell!=null){
  if(b.mode!=='grid'||!Number.isInteger(r.cell)||r.cell<0||r.cell>=96||b.tokens.some(x=>x!==unit&&x.cell===r.cell))
   throw Error('Destino inválido. O turno foi mantido.')
  unit.cell=r.cell
 }
 for(const k of ['action','bonus','movement'])if(r[k])u[k]=[u[k],r[k]].filter(Boolean).join(' · ')
}
function spendMovement(b,proposal,state,npcSpeed){
 const unit=b.tokens[b.active],speed=state?.system==='dnd'&&(participantSheet(state.people,unit)?.dnd?.speed??npcSpeed)
 if(speed===false||speed==null||!/^\d+(?:\.\d+)?$/.test(String(speed)))return
 const distance=String(proposal.movement||'').trim().match(/^(\d+(?:[.,]\d+)?)\s*(?:pés|pes|ft|feet)$/i)
 let feet=distance?Number(distance[1].replace(',','.')):0
 if(b.mode==='grid'&&proposal.cell!=null){
  const dx=Math.abs(proposal.cell%12-unit.cell%12),dy=Math.abs(Math.floor(proposal.cell/12)-Math.floor(unit.cell/12))
  feet=Math.max(feet,5*Math.max(dx,dy))
 }else if(proposal.movement&&!distance)throw Error('Informe em pés o movimento da ficha D&D.')
 if(!feet)return
 const spent=(b.used.feet??0)+feet
 const dash=label=>/^(?:Dash|Disparada)$/iu.test(String(label??'').trim())?1:0
 const budget=Number(speed)*(1+dash(proposal.action||b.used.action)+dash(proposal.bonus||b.used.bonus))
 if(spent>budget)throw Error('Movimento excede o deslocamento disponível neste turno.')
 b.used.feet=spent
}
if(typeof module!=='undefined')module.exports={participantSheet,spendTurn,cannotAct,nextCombat,resolveCombat,spendMovement}
