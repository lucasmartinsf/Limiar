function checkBonus(p,kind,key,fallback=0){
 if(!p.dnd)return fallback
 const prof=2+Math.floor((Number(p.level)-1)/4)
 const value=k=>mod(p.stats.find(x=>x[0]===abilityNames[k])?.[1]??10)
 const has=field=>String(p.dnd[field]).toLowerCase().split(/[,;\n]/).some(x=>x.trim()===key)
 const jack=p.role==='Bard'&&+p.level>=2?Math.floor(prof/2):0
 if(kind==='skill'&&Object.hasOwn(proficiency,key))
  return value(proficiency[key])+orderBonus(p,key,value('wis'))+(has('expert')?2*prof:has('trained')?prof:jack)
 if(kind==='initiative')return value('dex')+alertBonus(p)
 if(['ability','save'].includes(kind)&&keys.includes(key))
  return value(key)+(kind==='save'&&has('saves')?prof:0)
 return fallback
}
function openCheck(){
 const t=latest()
 if(!t?.check||pending||modal.open)return
 index=t.actor;page=6;render()
 const result=db.log.find(l=>l.checkId===t.id)
 if(result)return sendTurn(result)
 const x=t.check,key=x.key.trim().toLowerCase()
 const name=x.kind==='initiative'?'Iniciativa':(x.kind==='save'?'Salvaguarda · ':'')+(abilityNames[key]||pt(key)||'Teste')
 diceWindow({name,reason:x.reason,dc:x.dc,mode:x.mode,bonus:checkBonus(c,x.kind,key,x.bonus),checkId:t.id})
}
function checkBanner(){
 const t=latest()
 if(!t?.check)return ''
 const rolled=db.log.some(l=>l.checkId===t.id)
 return '<button class="gold" '+(pending?'disabled':'')+' onclick="openCheck()">⚄ '+esc(t.name)+' · '+(rolled?'Resolver resultado salvo':'Confirmar teste')+'</button>'
}
function randomFace(sides){
 const max=2**32,buffer=new Uint32Array(1)
 do{crypto.getRandomValues(buffer)}while(buffer[0]>=max-max%sides)
 return buffer[0]%sides+1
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
function drawDie(canvas,face,sides,spin=0){
 const ctx=canvas.getContext('2d'),size=canvas.width
 ctx.clearRect(0,0,size,size)
 const rotate=([x,y,z])=>{
  const u=(x-y)/Math.sqrt(2),v=(x+y-2*z)/Math.sqrt(6),w=(x+y+z)/Math.sqrt(3)
  const a=spin*12,b=spin*17
  const horizontal=u*Math.cos(a)-w*Math.sin(a),depth=u*Math.sin(a)+w*Math.cos(a)
  return [horizontal,v*Math.cos(b)-depth*Math.sin(b),v*Math.sin(b)+depth*Math.cos(b)]
 }
 const faces=triangles.map((points,id)=>{
  const vs=points.map(rotate)
  const [x,y,z]=[0,1,2].map(i=>vs.reduce((sum,p)=>sum+p[i],0)/3)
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
   ctx.fillText(main?(face||"✦"):sides===20?(Number(face||20)+f.id-faces.at(-1).id+19)%20+1:'✦',0,1)
   ctx.restore()
  }
 }
}
function diceWindow({name,reason='',dc=null,mode='Normal',bonus=0,count=1,sides=20,checkId,adjustable=false}){
 const expression=count+'d'+sides+(bonus?sign(bonus):'')
 show('<div class="diceStage"><small>'+esc(c.name)+' · '+esc(expression)+'</small><h2>'+esc(name)+'</h2><p>'+esc(reason)+'</p><div class="diceMeta">'+(dc==null?'':'CD '+dc+'　·　')+'Modificador '+sign(bonus)+'　'+(adjustable?choose('rollMode',['Normal','Vantagem','Desvantagem'],mode):esc(mode))+'</div><div id="diceTray"></div><div id="verdict" aria-live="polite"></div></div>',roll,'⚄ Confirmar rolagem')
 function tray(){
  diceTray.innerHTML='<canvas width="400" height="400"></canvas>'.repeat(mode==='Normal'?Math.min(count,3):2)
  for(const canvas of diceTray.children)drawDie(canvas,0,sides)
 }
 if(adjustable)rollMode.onchange=()=>{mode=rollMode.value;tray()}
 tray()
 async function roll(){
  if(editor.inert)return
  editor.inert=true
  const dice=Array.from({length:mode==='Normal'?count:2},()=>randomFace(sides))
  const raw=mode==='Vantagem'?Math.max(...dice):mode==='Desvantagem'?Math.min(...dice):dice.reduce((a,b)=>a+b,0)
  const total=raw+bonus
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
  const message=c.name+' · '+name+' · '+expression+' · '+mode+' ['+dice.join(', ')+'] → '+total+(dc==null?'':' · CD '+dc)
  verdict.innerHTML='<small>Total</small><h2>'+total+'</h2><p>'+raw+' '+sign(bonus)+(dc==null?'':' · CD '+dc)+'</p>'
  await new Promise(r=>setTimeout(r,1300))
  await change(message,c,index,db.notes,{dice:true,checkId,roll:{dice,total,raw,bonus,mode,sides}})
  if(checkId&&db.log[0].checkId===checkId)openCheck()
 }
}
