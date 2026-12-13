function recordMilestone(p,m){
 if(!m?.title?.trim())return false
 const key=s=>s.trim().toLocaleLowerCase('pt-BR')
 const records=p.milestones??=[]
 const i=records.findIndex(r=>key(r.title)===key(m.title))
 if(i>=0&&records[i].status==='Concluído')return false
 if(i<0)records.unshift(m)
 else records[i]=m
 if(m.status==='Concluído'){
  if(m.specialization)p.specialization=m.specialization
  if(m.skill&&m.effect&&!p.skills.some(([name])=>key(name)===key(m.skill))){
   p.skills.push([m.skill,m.effect,'',0,'','Classe'])
  }
 }
 return true
}
if(typeof module!=='undefined')module.exports={recordMilestone}
