const {resolveDice}=require('./rolagens')
const {abilityNames,checkBonus,profBonus}=require('./modificadores')
const {gearCounts}=require('./aventura')
const {absorbDamage}=require('./dano')
const {nextCombat}=require('./combate')
const types={S:'slashing',P:'piercing',B:'bludgeoning'}
function reject(message){throw Object.assign(Error(message),{code:'COMBAT',status:422})}
function unknown(message){reject('Ataque indeterminado · '+message)}
function number(value){
 if(typeof value==='string'&&/^\d+$/.test(value))value=Number(value)
 if(!Number.isSafeInteger(value)||value<0)unknown('Valor ausente ou inválido na ficha.')
 return value
}
function participant(db,token,books){
 const {ref,sheet}=require('./npc').sheetFor(db,token)
 if(sheet)return {sheet,i:db.people.indexOf(sheet)}
 const monster=ref&&books.monsters.get(ref.toLowerCase())
 if(!monster)unknown('Participante sem ficha de bestiário vinculada.')
 return {monster}
}
function profile(attacker,weapon,books){
 if(attacker.monster){
  const action=attacker.monster.action?.find(a=>a.name.toLowerCase()===weapon.toLowerCase())
  // Accept only a complete, single physical hit with no riders or additional targets.
  const hit=action?.entries?.length===1&&String(action.entries[0]).match(/^\{@atkr m(?:,r)?\} \{@hit ([+-]?\d+)\}, reach (\d+) ft\.(?: or range \d+\/\d+ ft\.)? \{@h\}\d+ \(\{@damage (\d+)d(\d+)(?: ([+-]) (\d+))?\}\) (Slashing|Piercing|Bludgeoning) damage\.$/i)
  if(!hit)unknown('Ação do bestiário ausente ou com efeitos especiais.')
  return {bonus:+hit[1],reach:+hit[2],count:+hit[3],sides:+hit[4],modifier:(hit[5]==='-'?-1:1)*Number(hit[6]||0),type:hit[7].toLowerCase()}
 }
 const p=attacker.sheet
 if(!p.dnd)unknown('Ficha D&D ausente.')
 const bag=gearCounts(p)
 if(!(bag.get(weapon)>0))reject('Arma ausente da mochila.')
 const w=books.weapons.find(w=>w.name.toLowerCase()===weapon.toLowerCase()&&['M','R'].includes(w.type?.split('|')[0]))
 const dice=w?.dmg1?.match(/^(\d+)d(\d+)$/)
 if(!dice||!types[w.dmgType])unknown('Arma sem perfil básico.')
 const ranged=w.type.split('|')[0]==='R'
 if(p.equipment?.[ranged?'À distância':'Mão principal']!==weapon)reject('Arma não equipada no slot adequado.')
 const props=(w.property||[]).map(x=>String(x.property||x).split('|')[0])
 if(props.includes('2H')&&p.equipment['Mão secundária'])reject('A arma exige as duas mãos.')
 let ammo,range
 if(ranged){
  range=String(w.range).match(/^(\d+)\/(\d+)$/)
  if(!range||!w.ammoType)unknown('Ataque à distância sem alcance ou munição definidos.')
  ammo=p.equipment['Munição']
  if(!ammo||ammo.toLowerCase()!==w.ammoType.split('|')[0].toLowerCase()||!(bag.get(ammo)>0))reject('Munição compatível precisa estar equipada e disponível.')
 }
 const keys=ranged?['dex']:props.includes('F')?['str','dex']:['str']
 const mods=keys.map(k=>{
  const stat=p.stats?.find(x=>x[0]===abilityNames[k])?.[1]
  number(stat)
  return checkBonus(p,'ability',k)
 })
 const modifier=Math.max(...mods)
 const training=books.classes.find(c=>c.name===p.role)?.startingProficiencies?.weapons
 if(!Array.isArray(training)||number(p.level)<1)unknown('Proficiência de classe desconhecida.')
 const proficient=training.includes(w.weaponCategory)||training.some(s=>typeof s==='string'&&s.toLowerCase()===w.name.toLowerCase())||
  training.some(s=>typeof s==='string'&&s.includes('property=')&&((s.includes('light')&&props.includes('L'))||(s.includes('finesse')&&props.includes('F'))))
 if(!proficient&&training.some(s=>typeof s!=='string'))unknown('Proficiência condicional.')
 return {ammo,normalRange:range?+range[1]:null,heavyPenalty:props.includes('H')&&number(p.stats.find(x=>x[0]===abilityNames[ranged?'dex':'str'])?.[1])<13,bonus:modifier+(proficient?profBonus(p):0),reach:range?+range[2]:props.includes('R')?10:5,count:+dice[1],sides:+dice[2],modifier,type:types[w.dmgType]}
}
function consumeAmmo(sheet,item){
 if(typeof sheet.items!=='string')unknown('Consumo de munição exige inventário textual.')
 const parts=sheet.items.split(/(,|\n)/)
 for(let i=0;i<parts.length;i+=2){
  const match=parts[i].trim().match(/^(?:(\d+)\s*[×x]\s*)?(.+)$/i)
  if(!match||match[2]!==item||Number(match[1]??1)<1)continue
  if(Number(match[1])>1)parts[i]=parts[i].replace(/\d+/,String(Number(match[1])-1))
  else if(i>0)parts.splice(i-1,2)
  else parts.splice(0,2)
  sheet.items=parts.join('')
  if(!gearCounts(sheet).get(item))delete sheet.equipment['Munição']
  return
 }
 reject('Munição indisponível.')
}
function defenses(target,type){
 const data=target.monster||target.sheet.dnd
 const flags={}
 for(const key of ['immune','resist','vulnerable']){
  const list=data[key]??[]
  if(!Array.isArray(list)||list.some(v=>typeof v!=='string'))unknown('Defesa condicional exige adjudicação.')
  flags[key]=list.some(v=>v.toLowerCase()===type)
 }
 return flags
}
function attack(db,b,c,books,face){
 if(db.system!=='dnd')unknown('O Limiar não define este ataque por d20 e CA.')
 if(b.setup||b.used?.action)reject('Ação indisponível neste turno.')
 const source=b.tokens[b.active],target=b.tokens[c.target]
 if(!Number.isInteger(c.target)||!target||target===source)reject('Alvo inválido.')
 if(typeof c.weapon!=='string'||!c.weapon.trim()||c.weapon.length>100)reject('Informe a arma ou ação básica.')
 const attacker=participant(db,source,books),defender=participant(db,target,books)
 const attackerHP=attacker.sheet?.hp??source.hp??attacker.monster?.hp?.average
 if(number(attackerHP)===0)unknown('Atacante com zero PV.')
 const conditions=[attacker.sheet?.conditions,defender.sheet?.conditions,source.conditions,target.conditions].join(' ')
 if(/\b(?:prone|caído|inconsciente|unconscious|cego|blinded|invisible|invisível|paralyzed|paralisado|restrained|contido|envenenado|poisoned)\b/iu.test(conditions))
  unknown('Condição com possível efeito sobre o ataque.')
 const p=profile(attacker,c.weapon,books)
 let distance=c.distance
 if(b.mode==='grid'){
  if(distance!==null||![source.cell,target.cell].every(i=>Number.isInteger(i)&&i>=0&&i<96))unknown('Posição de grid inválida.')
  distance=5*Math.max(Math.abs(source.cell%12-target.cell%12),Math.abs(Math.floor(source.cell/12)-Math.floor(target.cell/12)))
 }
 if(!Number.isFinite(distance)||distance<0)unknown('Informe a distância estabelecida em pés.')
 if(distance>p.reach)reject('Alvo fora de alcance.')
 const m=defender.monster
 if(!m&&!defender.sheet.dnd)unknown('Alvo sem ficha D&D.')
 if(m&&m.ac?.length!==1)unknown('CA do alvo ambígua.')
 const armor=m?m.ac[0]:defender.sheet.dnd.ac
 const ac=number(armor&&typeof armor==='object'&&!armor.condition?armor.ac:armor)
 const hp=number(m?(target.hp??m.hp?.average):defender.sheet.hp)
 if(hp===0)unknown('Ataques contra alvos com zero PV exigem resolução específica.')
 const temp=number(m?(target.temp??0):(defender.sheet.dnd.temp??0))
 const protection=defenses(defender,p.type)
 const adjacent=p.ammo&&(distance<=5||b.mode==='grid'&&b.tokens.some(t=>t!==source&&Boolean(t.enemy)!==Boolean(source.enemy)&&t.hp!==0&&Math.max(Math.abs(t.cell%12-source.cell%12),Math.abs(Math.floor(t.cell/12)-Math.floor(source.cell/12)))<=1))
 const mode=p.heavyPenalty||p.ammo&&(distance>p.normalRange||adjacent)?'Desvantagem':'Normal'
 const roll=resolveDice(1,20,mode,p.bonus,'ficha',face)
 const critical=roll.raw===20,hit=critical||(roll.raw!==1&&roll.total>=ac)
 const receipt={attacker:source.name,target:target.name,weapon:c.weapon,distance,ac,roll,outcome:critical?'crítico':hit?'acerto':'erro'}
 if(hit){
  const damage=resolveDice(p.count*(critical?2:1),p.sides,'Normal',p.modifier,'ficha',face)
  let amount=Math.max(0,damage.total)
  if(protection.immune)amount=0
  if(protection.resist)amount=Math.floor(amount/2)
  if(protection.vulnerable)amount*=2
  const result=absorbDamage(hp,temp,amount)
  receipt.damage={roll:damage,type:p.type,protection,amount,before:{hp,temp},...result}
  if(m)Object.assign(target,{hp:result.hp,temp:result.temp})
  else{
   const sheet=structuredClone(defender.sheet)
   sheet.hp=result.hp;sheet.dnd.temp=result.temp
   db.people[defender.i]=sheet
  }
 }
 const previous=defender.sheet??db.people[c.actor]
 let second
 if(p.ammo){
  const sheet=structuredClone(attacker.sheet),bag=gearCounts(sheet),remaining=bag.get(p.ammo)-1
  consumeAmmo(sheet,p.ammo)
  receipt.ammunition={item:p.ammo,remaining}
  if(attacker.i!==(defender.i??c.actor))second={i:attacker.i,previous:attacker.sheet}
  db.people[attacker.i]=sheet
 }
 b.used.action='Ataque · '+c.weapon
 receipt.economy={...b.used}
 if(!source.hero)nextCombat(b)
 return {receipt,i:defender.i??c.actor,previous,second}
}
module.exports={attack}
