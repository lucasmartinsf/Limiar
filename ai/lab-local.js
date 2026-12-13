const http=require('node:http')
const {randomBytes}=require('node:crypto')
const host='127.0.0.1:47832'
function createLab(token){
 return http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('Referrer-Policy','no-referrer')
  if(req.headers.host!==host||req.url.includes('?')||!req.url.startsWith('/ai-lab')||
     req.method==='POST'&&req.headers.origin!=='http://'+host)return res.writeHead(403).end()
  if(!(req.method==='GET'&&req.url==='/ai-lab')&&req.headers.authorization!=='Bearer '+token)return res.writeHead(403).end()
  return require('./lab').handle(req,res)
 })
}
module.exports={createLab,host}
if(require.main===module){
 process.chdir(require('node:path').resolve(__dirname,'..'))
 const token=randomBytes(32).toString('hex')
 createLab(token).listen(47832,'127.0.0.1',()=>console.log('AI Lab local: http://'+host+'/ai-lab#'+token))
}
