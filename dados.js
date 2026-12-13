function openCheck(){
 const t=latest()
 if(!t?.check||pending||modal.open)return
 index=t.actor;page=db.board?.mode?combatPage():6;render()
 const result=db.log.find(l=>l.checkId===t.id)
 if(result)return sendTurn(result)
 const x=t.check,key=x.key.trim().toLowerCase()
 const name=x.kind==='initiative'?'Iniciativa':(x.kind==='save'?'Salvaguarda · ':'')+(abilityNames[key]||pt(key)||'Teste')
 const sheetBonus=checkBonus(c,x.kind,key,null)
 diceWindow({name,proposed:sheetBonus===null,reason:x.reason,dc:x.dc,mode:x.mode,bonus:sheetBonus??x.bonus,checkId:t.id})
}
function checkBanner(){
 const t=latest()
 if(!t?.check)return ''
 const rolled=db.log.some(l=>l.checkId===t.id)
 return '<button class="gold" '+(pending?'disabled':'')+' onclick="openCheck()">⚄ '+esc(t.name)+' · '+(rolled?'Resolver resultado salvo':'Confirmar teste')+'</button>'
}
// Orient an icosahedron with one triangular face toward the viewer.
const phi=(1+Math.sqrt(5))/2
const vertices=[]
for(const a of [-1,1])for(const b of [-phi,phi])vertices.push([0,a,b],[a,b,0],[b,0,a])
const near=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))<2.01
const triangles=[]
vertices.forEach((a,i)=>vertices.slice(i+1).forEach((b,j)=>{
 if(near(a,b))for(const v of vertices.slice(i+j+2))if(near(a,v)&&near(b,v))triangles.push([a,b,v])
}))
const dieModels=(()=>{
 const signs=[-1,1],tetra=[[-1,-1,-1],[-1,1,1],[1,-1,1],[1,1,-1]]
 const cube=[],octa=[],kites=[]
 for(const a of signs){
  for(const b of signs)for(const c of signs)octa.push([[1.9*a,0,0],[0,1.9*b,0],[0,0,1.9*c]])
  for(let axis=0;axis<3;axis++)cube.push([[-1,-1],[1,-1],[1,1],[-1,1]].map(pair=>{
   pair.splice(axis,0,a)
   const [x,y,z]=pair.map(v=>v*1.1),depth=.6*x+.8*z
   return [.8*x-.6*z,(12*y+5*depth)/13,(12*depth-5*y)/13]
  }))
 }
 // Alternating ring heights keep each d10 kite planar.
 const step=Math.PI/5,h=1.9*Math.tan(step/2)**2
 const ring=i=>[1.64*Math.sin(i*step),i%2?-h:h,1.64*Math.cos(i*step)]
 for(let i=0;i<10;i++)kites.push([[0,i%2?1.9:-1.9,0],ring(i-1),ring(i),ring(i+1)]
  .map(([x,y,z])=>[x,.8*y+.6*z,.8*z-.6*y]))
 return {4:tetra.map(p=>tetra.filter(q=>q!==p)),6:cube,8:octa,10:kites,20:triangles}
})()
function drawDie(canvas,face,sides,spin=0){
 const ctx=canvas.getContext('2d'),size=canvas.width
 ctx.clearRect(0,0,size,size)
 const rotate=([x,y,z])=>{
  const [u,v,w]=sides===6||sides===10?[x,y,z]:[(x-y)/Math.sqrt(2),(x+y-2*z)/Math.sqrt(6),(x+y+z)/Math.sqrt(3)]
  const a=spin*12,b=spin*17
  const horizontal=u*Math.cos(a)-w*Math.sin(a),depth=u*Math.sin(a)+w*Math.cos(a)
  return [horizontal,v*Math.cos(b)-depth*Math.sin(b),v*Math.sin(b)+depth*Math.cos(b)]
 }
 const faces=(dieModels[sides]||triangles).map((points,id)=>{
  const vs=points.map(rotate)
  const [x,y,z]=[0,1,2].map(i=>vs.reduce((sum,p)=>sum+p[i],0)/vs.length)
  if(sides===10){
   // The diagonal intersection lies on the face normal's axis only approximately.
   const a=vs[0].map((v,i)=>v-vs[2][i]),b=vs[1].map((v,i)=>v-vs[3][i])
   const n=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
   return {vs,id,x,y,z:n[2]*Math.sign(n[0]*x+n[1]*y+n[2]*z)/Math.hypot(...n)}
  }
  return {vs,id,x,y,z}
 }).sort((a,b)=>a.z-b.z)
 const scale=size*.24,xy=v=>size/2+scale*v
 for(const f of faces){
  if(f.z<0)continue
  ctx.beginPath()
  for(const [x,y] of f.vs)ctx.lineTo(xy(x),xy(y))
  ctx.closePath()
  const light=Math.round(17+8*f.z-9*f.y-5*f.x)
  const grad=ctx.createLinearGradient(0,0,size,size)
  grad.addColorStop(0,'hsl(172 65% '+(light+16)+'%)')
  grad.addColorStop(1,'hsl(216 67% '+Math.max(6,light-12)+'%)')
  ctx.fillStyle=grad;ctx.fill()
  ctx.lineJoin='round';ctx.lineWidth=3;ctx.strokeStyle='#e3bc78';ctx.stroke()
  const main=f===faces.at(-1)
  if(main||f.z>.69){
   ctx.save();ctx.translate(xy(f.x),xy(f.y))
   if(!main){ctx.rotate(Math.atan2(f.y,f.x)+Math.PI/2);ctx.scale(1,.65)}
   ctx.font='bold '+size*(main?(String(face).length>2?.11:.15):.086)+'px Georgia'
   ctx.fillStyle=main?'#fff4cf':'#c8b681';ctx.textAlign='center';ctx.textBaseline='middle'
   ctx.shadowColor='#061326';ctx.shadowBlur=6
   ctx.fillText(main?(face||"✦"):dieModels[sides]?(Number(face||sides)+f.id-faces.at(-1).id+sides-1)%sides+1:'✦',0,1)
   ctx.restore()
  }
 }
}
function diceWindow({name,reason='',dc=null,mode='Normal',bonus=0,count=1,sides=20,checkId,kind,key,proposed=false,adjustable=false}){
 const id=checkId||crypto.randomUUID(),actor=index,base=version
 const expression=count+'d'+sides+(bonus?sign(bonus):'')
 show('<div class="diceStage"><small>'+esc(c.name)+' · '+esc(expression)+'</small><h2>'+esc(name)+'</h2><p>'+esc(reason)+'</p><div class="diceMeta">'+(dc==null?'':'CD '+dc+'　·　')+'Modificador '+sign(bonus)+'　'+(proposed?'(proposto pela IA) ':'')+(adjustable?choose('rollMode',['Normal','Vantagem','Desvantagem'],mode):esc(mode))+'</div><div id="diceTray"></div><div id="verdict" aria-live="polite"></div></div>',roll,'⚄ Confirmar rolagem')
 function tray(){
  diceTray.innerHTML=('<canvas width="400" height="400" style="cursor:pointer" role="button" tabindex="0" title="Clique para rolar" aria-label="Rolar '+esc(expression)+'"></canvas>').repeat(mode==='Normal'?Math.min(count,3):2)
  for(const canvas of diceTray.children)drawDie(canvas,0,sides)
 }
 if(adjustable)rollMode.onchange=()=>{mode=rollMode.value;tray()}
 diceTray.onclick=e=>{if(e.target.tagName==='CANVAS')return roll()}
 diceTray.onkeydown=e=>{
  if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)return roll()}
 }
 tray()
 async function roll(){
  if(editor.inert)return
  editor.inert=true
  try{
   const intent=checkId?{id,actor,checkId}:kind?{id,actor,kind,key,mode}:{id,actor,name,count,sides,bonus,mode}
   const row=await requestRoll(intent,base)
   const {dice,raw,total}=row.roll
   bonus=row.roll.bonus
   try{cue('dice')}catch{}
   const duration=matchMedia('(prefers-reduced-motion:reduce)').matches?0:1150,start=performance.now()
   await new Promise(resolve=>{
    function frame(now){
     const t=duration?Math.min(1,Math.max(0,(now-start)/duration)):1
     Array.from(diceTray.children).forEach((el,i)=>{
      drawDie(el,t===1?dice[i]:1+Math.floor(Math.random()*sides),sides,(1-t)**2*(i%2?-1:1))
      if(t===1&&mode!=='Normal'&&i!==dice.indexOf(raw))el.classList.add('discarded')
     })
     if(t<1)requestAnimationFrame(frame)
     else resolve()
    }
    requestAnimationFrame(frame)
   })
   verdict.innerHTML='<small>Total</small><h2>'+total+'</h2><p>'+raw+' '+sign(bonus)+(dc==null?'':' · CD '+dc)+'</p>'
   await new Promise(r=>setTimeout(r,1300))
   modal.close();render()
   if(checkId&&db.log[0].checkId===checkId)openCheck()
  }catch(e){alert(e.message)}finally{editor.inert=false}
 }
}
async function requestRoll(intent,base){
 const response=await fetch('/rolar'+campaignQuery,{method:'POST',headers:{'X-Version':base},body:JSON.stringify(intent)})
 if(!response.ok)throw Error(await response.text()||'Falha ao confirmar rolagem.')
 db=await response.json()
 version=response.headers.get('X-Version')
 return db.log.find(l=>l.rollIntent?.id===intent.id)
}
