const fs = require('fs')
const host = '127.0.0.1:47831'
const url = 'http://' + host
const systemVersion='2.5.0'
process.chdir(__dirname)
fs.mkdirSync('campanhas',{recursive:true})
const hash = data => require('crypto').createHash('sha256').update(data).digest('hex')
const open = () => require('child_process').exec('start "" ' + url)
const server = require('http').createServer(async (req,res)=>{
  const fail = code => res.writeHead(code).end()
  if(req.headers.host !== host) return fail(403)
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Frame-Options','DENY')
  try {
    const request=new URL(req.url,url),params=request.searchParams
    req.url=request.pathname
    const id=params.get('c')||'original'
    if(!/^(original|[a-f0-9-]{36})$/.test(id))return fail(400)
    const filename=k=>k==='original'?'campanha.json':'campanhas/'+k+'.json'
    const file=filename(id)
    const json=x=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(x))}
    if(req.url==='/campanhas'){
      const ids=['original',...fs.readdirSync('campanhas').filter(n=>n.endsWith('.json')).map(n=>n.slice(0,-5))]
      return json({systemVersion,direction:JSON.parse(fs.readFileSync('direcao.json')),campaigns:ids.map(id=>{
        const d=JSON.parse(fs.readFileSync(filename(id)))
        const p=d.people.find(x=>x.name==='Wyrdal')||d.people[0]
        const turns=d.log.filter(l=>l.turn)
        return {id,title:d.title||'Limiar · Wyrdal',system:d.system,name:p.name,scene:turns[0]?.turn.scene||p.scene,corrections:d.log.filter(l=>l.correction).length,pendingRewards:require('./mundo')(d).records.filter(r=>r.status==='Consequência pendente').length,tests:turns.filter(l=>l.turn.metrics).map(l=>l.turn.metrics)}
      })})
    }
    if(req.url==='/opcoes')return json(require('./livros').options)
    if(req.url==='/livros'){
      const q=(params.get('q')||'').toLowerCase(),source=params.get('source')||'XPHB'
      const hits=require('./livros').records.filter(r=>r.source===source&&(r.name+' '+r.kind).toLowerCase().includes(q))
      const offset=Number(params.get('offset'))||0
      return json({total:hits.length,hits:hits.slice(offset,offset+25)})
    }
    if(req.url.startsWith('/mapas/')&&fs.readdirSync('mapas').includes(req.url.slice(7))){
      res.setHeader('Content-Type','image/webp')
      return res.end(fs.readFileSync(req.url.slice(1)))
    }
    if(req.url==='/jogar'){
      req.systemVersion=systemVersion

      if(req.method!=='POST'||req.headers.origin!==url)return fail(403)
      return await require('./narrador')(req,res,fs.readFileSync(file,'utf8'),hash)
    }
    if(['/jogo.js','/ponte.png','/arena.png','/painel.js','/tema.css','/portal.js','/criacao.js','/classe.js','/dados.js','/atlas.js','/mundo.js','/evolucao.js','/viajante.png'].includes(req.url)){
      res.setHeader('Content-Type',req.url.endsWith('.css')?'text/css; charset=utf-8':req.url.endsWith('.js')?'text/javascript; charset=utf-8':'image/png')
      return res.end(fs.readFileSync(req.url.slice(1)))
    }
    if(req.url === '/dados'){
      let body = ''
      if(req.method === 'POST'){
        if(req.headers.origin !== url) return fail(403)
        req.setEncoding('utf8')
        for await(const chunk of req){
          body += chunk
          if(body.length > 100000000) return fail(413)
        }
      }
      let data = fs.existsSync(file) ? fs.readFileSync(file,'utf8') : 'null'
      if(req.method === 'POST'){
        if(hash(data)!==req.headers['x-version']) return fail(409)
        data = JSON.stringify(JSON.parse(body),null,2)
        fs.writeFileSync(file+'.tmp',data)
        fs.renameSync(file+'.tmp',file)
      }
      res.setHeader('X-Version',hash(data))
      res.setHeader('Content-Type','application/json')
      return res.end(body?'true':data)
    }
    if(!['/','/lia.png'].includes(req.url)) return fail(404)
    res.setHeader('Content-Type',req.url==='/'?'text/html; charset=utf-8':'image/png')
    res.end(fs.readFileSync(req.url==='/'?'index.html':'lia.png'))
  } catch { fail(500) }
})
server.on('error',e=>{if(e.code==='EADDRINUSE') open(); else throw e})
server.listen(47831,'127.0.0.1',()=>{console.log('Limiar '+url); if(!process.argv.includes('--test')) open()})
