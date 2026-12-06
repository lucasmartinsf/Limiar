module.exports=function(doc,query){
 const words=s=>s.toLowerCase().match(/[\p{L}]{4,}/gu)||[]
 const keys=new Set(words(query))
 const matches=s=>[...new Set(words(s))].filter(w=>keys.has(w)).length
 return doc.split(/(?=^#{1,4} )/m).map((s,i)=>({s,i,score:matches(s.split('\n')[0])*5+matches(s)/Math.sqrt(1+s.length/800)}))
 .sort((a,b)=>b.score-a.score).slice(0,24).sort((a,b)=>a.i-b.i).map(({s})=>s.slice(0,1800)).join('\n')
}
