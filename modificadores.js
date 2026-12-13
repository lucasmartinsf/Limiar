const abilityNames={str:'Força',dex:'Destreza',con:'Constituição',int:'Inteligência',wis:'Sabedoria',cha:'Carisma'}
const proficiency={athletics:'str',acrobatics:'dex','sleight of hand':'dex',stealth:'dex',arcana:'int',history:'int',investigation:'int',nature:'int',religion:'int','animal handling':'wis',insight:'wis',medicine:'wis',perception:'wis',survival:'wis',deception:'cha',intimidation:'cha',performance:'cha',persuasion:'cha'}
const mod=n=>Math.floor((Number(n)-10)/2)
function orderBonus(p,k,wis){
 const order=p.creation?.features?.order?.[0]
 const extra=order==='Magician'?['arcana','nature']:order==='Thaumaturge'?['arcana','religion']:[]
 return extra.includes(k)?Math.max(1,wis):0
}
function alertBonus(p){return /\balert\b/i.test(p.dnd.feat)?profBonus(p):0}
const profBonus=p=>2+Math.floor((Number(p.level??1)-1)/4)
function checkBonus(p,kind,key,fallback=0){
 if(!p.dnd)return fallback
 const prof=profBonus(p)
 const value=k=>mod(p.stats?.find(x=>x[0]===abilityNames[k])?.[1]??10)
 const has=field=>String(p.dnd[field]).toLowerCase().split(/[,;\n]/).some(x=>x.trim()===key)
 const jack=p.role==='Bard'&&+p.level>=2?Math.floor(prof/2):0
 if(kind==='skill'&&Object.hasOwn(proficiency,key))
  return value(proficiency[key])+orderBonus(p,key,value('wis'))+(has('expert')?2*prof:has('trained')?prof:jack)
 if(kind==='initiative')return value('dex')+alertBonus(p)
 if(['ability','save'].includes(kind)&&Object.hasOwn(abilityNames,key))
  return value(key)+(kind==='save'&&has('saves')?prof:0)
 if(kind==='spell'&&key===p.dnd.magic&&Object.hasOwn(abilityNames,key))return value(key)+prof
 return fallback
}
if(typeof module!=='undefined')module.exports={checkBonus,profBonus,abilityNames}
