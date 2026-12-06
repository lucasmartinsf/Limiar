const aliases={fortaleza:'keep',portao:'gatehouse',taverna:'tavern',estalagem:'inn',ferreiro:'smithy',caverna:'caves',cavernas:'caves',ermos:'wilderness',trilha:'trail',bosque:'woods',floresta:'woods',pantano:'fens',templo:'temple',loja:'shop',mercador:'trader'}
function terms(value){
 const words=String(value||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[a-z0-9]+/g)||[]
 return new Set(words.filter(w=>w.length>=3).map(w=>aliases[w]||w))
}
function indexAdventure(adventure,clean){
 const chunks=[]
 function visit(node,path){
  const title=[path,node.name].filter(Boolean).join(' / ')
  const content=clean(node)
  if(content.length>5500&&node.entries?.some(x=>x?.name)){
   const intro=node.entries.filter(x=>!x?.name)
   if(intro.length)visit({entries:intro},title)
   for(const child of node.entries.filter(x=>x?.name))visit(child,title)
   return
  }
  for(let i=0;i<content.length;i+=5000){
   const text=title+'\n'+content.slice(i,i+5300)
   chunks.push({text,title:terms(title),body:terms(text),label:title})
  }
 }
 adventure.slice(1,8).forEach(ch=>visit(ch,''))
 return chunks
}
function retrieve(chunks,action,scene,limit){
 const a=terms(action),b=terms(scene||'Keep Gatehouse')
 const cave=(action+' '+scene).match(/(?:cave|caverna)\s*([a-k])\b/i)?.[1]
 const match=(set,query)=>[...query].filter(w=>set.has(w)).length
 const ranked=chunks.map(x=>({x,score:8*match(x.title,a)+5*match(x.title,b)+match(x.body,a)+.4*match(x.body,b)+(cave&&x.label.includes('/ '+cave.toUpperCase()+':')?30:0)}))
 return ranked.sort((x,y)=>y.score-x.score).map(r=>r.x.text).join('\n').slice(0,limit)
}
module.exports={indexAdventure,retrieve}
