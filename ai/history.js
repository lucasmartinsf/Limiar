const fs=require('node:fs')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
function base(){return path.resolve(process.env.LIMIAR_LAB_DATA||'data/ai_lab')}
function folder(kind,key){
 if(!/^\d{4}\/(0[1-9]|1[0-2])\/[\da-f-]+$/.test(key)||!uuid.test(key.split('/')[2]))throw Error('ID')
 return path.join(base(),kind,key)
}
function write(file,value,original){
 fs.mkdirSync(path.dirname(file),{recursive:true})
 const tmp=file+'.'+randomUUID()+'.tmp'
 fs.writeFileSync(tmp,JSON.stringify(value),{mode:0o600,flag:'wx'})
 try{if(original)fs.linkSync(tmp,file);else fs.renameSync(tmp,file)}
 finally{fs.rmSync(tmp,{force:true})}
}
function save(row){
 const key=row.started.slice(0,7).replace('-','/')+'/'+row.experimentId
 row.historyKey=key
 write(path.join(folder('raw',key),row.runId+'.json'),row,true)
}
function read(key){
 const dir=folder('raw',key)
 return fs.readdirSync(dir).filter(f=>f.endsWith('.json')).map(f=>{
  const row=JSON.parse(fs.readFileSync(path.join(dir,f)))
  const rating=path.join(folder('evaluations',key),f)
  if(fs.existsSync(rating))row.evaluation=JSON.parse(fs.readFileSync(rating))
  return row
 }).sort((a,b)=>a.date.localeCompare(b.date))
}
function rate({key,runId,score,notes}){
 if(!uuid.test(runId)||!(score===null||Number.isInteger(score)&&score>=1&&score<=5)||typeof notes!=='string'||notes.length>8000)throw Error('Avaliação inválida')
 const file=runId+'.json'
 fs.accessSync(path.join(folder('raw',key),file))
 write(path.join(folder('evaluations',key),file),{runId,score,notes,updated:new Date().toISOString()},false)
}
function keys(){
 const root=path.join(base(),'raw')
 if(!fs.existsSync(root))return []
 const dirs=p=>fs.readdirSync(p,{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name)
 return dirs(root).filter(y=>/^\d{4}$/.test(y)).flatMap(y=>dirs(path.join(root,y)).filter(m=>/^\d{2}$/.test(m)).flatMap(m=>dirs(path.join(root,y,m)).filter(id=>uuid.test(id)).map(id=>[y,m,id].join('/')))).reverse()
}
module.exports={save,read,rate,keys}
