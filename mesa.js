const fs = require('fs')
const host = '127.0.0.1:47831'
const url = 'http://' + host
const systemVersion='2.30.0'
const resources=require('./recursos')
const damage=require('./dano')
const rolls=require('./rolagens')
const privacy=require('./publico')
function persist(file,state){
 const data=JSON.stringify(state,null,2)
 fs.writeFileSync(file+'.tmp',data)
 fs.renameSync(file+'.tmp',file)
 const row=state.log?.[0]
 require('./ai/gameplay').committed(row?.turn?.authority?.intentId??row?.encounter?.id)
 require('./publico').applied(row?.turn?.authority?.privateRef)
 return data
}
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
    if(req.url.startsWith('/ai-lab')){
      return fail(403)
    }
    const id=params.get('c')||'original'
    if(!/^(original|[a-f0-9-]{36})$/.test(id))return fail(400)
    const filename=k=>k==='original'?'campanha.json':'campanhas/'+k+'.json'
    const file=filename(id)
    const json=x=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(x))}
    if(req.url==='/campanhas'){
      const ids=['original',...fs.readdirSync('campanhas').filter(n=>n.endsWith('.json')).map(n=>n.slice(0,-5))]
      return json({systemVersion,direction:(({version,history})=>({version,history}))(JSON.parse(fs.readFileSync('direcao.json'))),campaigns:ids.map(id=>{
        const d=privacy.publicValue(JSON.parse(fs.readFileSync(filename(id))),'campaign')
        const p=d.people[0]
        const turns=d.log.filter(l=>l.turn)
        return {id,title:d.title||'Campanha local',system:d.system,name:p.name,scene:turns[0]?.turn.scene||p.scene,corrections:d.log.filter(l=>l.correction).length,pendingRewards:require('./mundo')(d).records.filter(r=>r.status==='Consequência pendente').length,tests:turns.filter(l=>l.turn.metrics).map(l=>l.turn.metrics)}
      })})
    }
    if(req.url==='/narrador/opcoes'&&req.method==='GET')return json(require('./ai/preferencia').options())
    if(req.url==='/narrador/modelos'&&req.method==='GET'){
     try{return json((await require('./ai/openrouter').models(AbortSignal.timeout(15000))).filter(m=>m.structured).map(({id,reasoning})=>({id,reasoning})))}
     catch{return res.writeHead(503).end('Catálogo OpenRouter indisponível.')}
    }
    if(req.url==='/opcoes'){
      const options=require('./livros').options
      return json({...options,maps:options.maps.filter(name=>name.endsWith('-player.webp'))})
    }
    if(req.url==='/livros'){
      const q=(params.get('q')||'').toLowerCase(),source=params.get('source')||'XPHB'
      if(source!=='XPHB')return fail(403)
      const hits=require('./livros').records.filter(r=>r.source===source&&(r.name+' '+r.kind).toLowerCase().includes(q))
      const offset=Number(params.get('offset'))||0
      return json({total:hits.length,hits:hits.slice(offset,offset+25)})
    }
    if(req.url.startsWith('/mapas/')&&(req.url.endsWith('-player.webp')||req.url==='/mapas/000-01-001.adventure-cover.webp')&&fs.readdirSync('mapas').includes(req.url.slice(7))){
      res.setHeader('Content-Type','image/webp')
      return res.end(fs.readFileSync(req.url.slice(1)))
    }
    if(req.url==='/voz'){
      if(req.method!=='POST'||req.headers.origin!==url)return fail(403)
      let body=''
      req.setEncoding('utf8')
      for await(const part of req){body+=part;if(body.length>18000)return fail(413)}
      const {input,voice}=JSON.parse(body)
      if(typeof input!=='string'||!input.trim()||input.length>2500||!['coral','onyx','nova','sage'].includes(voice))return fail(400)
      const stop=new AbortController()
      res.on('close',()=>stop.abort())
      try{
        const {output,metrics}=await require('./ai/providers').generate({task:'speech',preset:'speech',promptVersion:'speech-1',signal:stop.signal,
          prepare:()=>({audio:true,prompt:input,voice,system:'Narre em português brasileiro, com pausas naturais.'})})
        if(!res.destroyed)res.writeHead(200,{'Content-Type':'audio/mpeg','X-Request-ID':metrics.requestId}).end(output)
      }catch(e){
        if(!res.destroyed)res.writeHead(e.message==='AUTH'?503:502).end('Confira LIMIAR_TTS_KEY, configuração e saldo da API de voz.')
      }
      return
    }
    if(req.url==='/jogar'){
      req.systemVersion=systemVersion
      req.campaignId=id

      if(req.method!=='POST'||req.headers.origin!==url)return fail(403)
      return await require('./narrador')(req,res,()=>fs.readFileSync(file,'utf8'),hash)
    }
    if(['/marcos.js','/combate.js','/modificadores.js','/jogo.js','/ponte.png','/arena.png','/painel.js','/tema.css','/portal.js','/criacao.js','/classe.js','/dados.js','/aventura.js','/atlas.js','/mundo.js','/evolucao.js','/viajante.png'].includes(req.url)){
      res.setHeader('Content-Type',req.url.endsWith('.css')?'text/css; charset=utf-8':req.url.endsWith('.js')?'text/javascript; charset=utf-8':'image/png')
      return res.end(fs.readFileSync(req.url.slice(1)))
    }
    const rewardRoute=req.url==='/recompensa'
    const encounterRoute=req.url==='/encontro'
    const damageRoute=req.url==='/dano'||req.url==='/dano/desfazer'
    if(req.url === '/dados'||rewardRoute||encounterRoute||damageRoute||req.url==='/rolar'){
      if((rewardRoute||encounterRoute||damageRoute||req.url==='/rolar')&&req.method!=='POST')return fail(405)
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
        let next
        try{next=JSON.parse(body)}catch{return fail(400)}
        const old=JSON.parse(data),version=hash(data),expected=req.headers['x-version']
        if(rewardRoute||encounterRoute||damageRoute||req.url==='/rolar'){
          if(!old)return fail(404)
          if(!expected)return fail(409)
          let changed=true
          let agreement
          if(rewardRoute){
           const a=next?.kind==='quest'&&require('./acordos').byQuest(old.log,next.source)
           if(a)agreement={id:a.id,questId:a.questId,actorId:a.actorId,npcId:a.npcId,revision:a.revision,
            proposed:'settle',basis:'reward',value:a.value}
           try{changed=require('./recompensas').apply(old,next,version,expected)}
           catch(e){
            if(agreement&&typeof next.id==='string'&&/^[a-f0-9-]{36}$/i.test(next.id))require('./ai/gameplay').locationEvent({intentId:next.id,system:old.system,agreement},'reward-rejected','rejected',e.message)
            throw e
           }
           if(agreement)Object.assign(agreement,{authorized:'settle',settlement:next.id})
          }
          else if(encounterRoute)changed=require('./encontro').apply(old,next,version,expected)
          else if(req.url==='/rolar')changed=rolls.applyRoll(old,next,version,expected)
          else if(req.url==='/dano'){
            if(next.turn){privacy.assertPublic(next.turn,'turn');privacy.assertPublic(next.person,'person',resources.system(old));privacy.assertPublic(next.board,'board',resources.system(old))}
            changed=damage.apply(old,next,version,expected,id)
            if(changed&&next.turn){
              const row=old.log[0]
              row.turn=privacy.restoreTurn(next.turn,id,version)
              old.people[row.i]=privacy.merge(row.previous,old.people[row.i],'person',resources.system(old))
              if(row.previousBoard)old.board=privacy.merge(row.previousBoard,old.board,'board',resources.system(old))
            }
          }
          else damage.undo(old,next?.id,version,expected)
          if(changed){
            const before=rewardRoute&&old.log[0].previous.dnd?.money
            const after=rewardRoute&&old.people[next.actor].dnd?.money
            const receipt=rewardRoute&&before!==after?{intentId:next.id,system:old.system,agreement,
              resources:[{type:'reward',direction:'credit',requested:next.kind,authorized:'dnd.money',before,after}]}:null
            const report=(code,outcome)=>{if(receipt)require('./ai/gameplay').locationEvent(receipt,code,outcome)}
            report('validated','proposed')
            data=persist(file,old)
            report('persisted','applied')
          }
          res.setHeader('X-Version',hash(data))
          return json(privacy.publicValue(old,'campaign'))
        }
        if(version!==expected) return fail(409)
        if(Object.hasOwn(next??{},'narratorPreference'))require('./ai/preferencia').validate(next.narratorPreference)
        privacy.assertPublic(next,'campaign')
        // O portal só escolhe a abertura na criação. Um save ou Desfazer não pode trocá-la.
        if(old){
          if(next.opening!==old.opening)return fail(422)
        }else if(next.opening!==undefined){
          const start=require('./mundo').borderStart
          if(next.opening!==start.id||next.system!=='dnd'||next.log?.length!==0||next.people?.[0]?.scene!==start.gate)return fail(422)
        }
        const visible=privacy.publicValue(old,'campaign')
        resources.guard(visible,next)
        require('./recompensas').guard(visible,next)
        damage.guardSave(visible,next)
        rolls.guardRolls(visible,next)
        require('./encontro').guardSave(visible,next,id)
        const entry=next?.log?.[0]
        require('./missoes').guardHistory(visible,next)
        require('./autoridade').guardHistory(visible,next)
        if(old&&entry?.turn&&next.log.length>visible.log.length){
          if(next.log.length!==visible.log.length+1||entry.turn.authority?.damage||
             next.people.some((p,i)=>p.hp!==old.people[i]?.hp)||
             !require('./autoridade').validCommit(entry.turn,old,next,version))
            return res.writeHead(422).end('Turno incompatível com a decisão da mesa.')
        }
        require('./testes-mesa').keepSecrets(old,next,id)
        const restored=privacy.restoreSave(old,next,id,version)
        if(restored.board?.setup&&next.log.length>visible.log.length&&entry.previousBoard!==undefined&&!entry.turn)
          require('./npc').validateBoard(old,structuredClone(restored.board))
        if(old?.log[0]?.reward&&next.log.length===visible.log.length-1)(restored._undoneReward??=[]).push(old.log[0].reward.id)
        data=persist(file,restored)
      }
      res.setHeader('X-Version',hash(data))
      res.setHeader('Content-Type','application/json')
      if(body)return res.end('true')
      const stored=JSON.parse(data)
      return json(privacy.publicValue(stored,'campaign'))
    }
    if(!['/','/lia.png'].includes(req.url)) return fail(404)
    res.setHeader('Content-Type',req.url==='/'?'text/html; charset=utf-8':'image/png')
    res.end(fs.readFileSync(req.url==='/'?'index.html':'lia.png'))
  } catch(e){
    if(e.code==='COMBAT'||e.code==='NPC'||e.code==='RESOURCE')return res.writeHead(e.status).end(privacy.scrub(e.message))
    if(e.code==='CHECK')return res.writeHead(422).end(privacy.scrub(e.message))
    if(e instanceof damage.DamageError||e instanceof rolls.RollError)return res.writeHead(e.status,{'Content-Type':'text/plain; charset=utf-8'}).end(privacy.scrub(e.message))
    fail(500)
  }
})
server.on('error',e=>{if(e.code==='EADDRINUSE') open(); else throw e})
module.exports=server
if(require.main===module)server.listen(47831,'127.0.0.1',()=>{console.log('Limiar '+url); if(!process.argv.includes('--test')) open()})
