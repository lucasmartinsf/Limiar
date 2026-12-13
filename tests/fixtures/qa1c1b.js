const {campaign}=require('./p01')
function seed(){
 const db=campaign('dnd'),p=db.people[0]
 db.photos={}
 p.entityId='hero';p.resources=[]
 Object.assign(p.dnd,{money:'18 GP',species:'Humana',ac:14,resources:'2/2'})
 db.log=[{i:0,message:p.scene,turn:{id:'base',name:p.name,actor:0,changes:[],used:[],rapport:[],suggestions:[],scene:p.scene,lines:[{speaker:'Narrador',text:'A oficina está aberta.'}],world:[
  {kind:'Lugar',name:p.scene,status:'Visitado'},...['Rui','Iara'].map(name=>({kind:'Pessoa',name,entityId:name.toLowerCase(),place:p.scene,status:'Presente'}))]}}]
 return db
}
const quest=(status='Oferecida',reward='5 GP',name='Metal antigo')=>({kind:'Missão',status,reward,name,giver:'Rui',note:'Ajudar a fundir metal antigo na oficina.',monster:'',place:'',map:''})
const tell=(text,agreement=null,world=[],speaker='Rui',suggestions=[])=>({lines:[{speaker,text}],agreement,world,suggestions:suggestions.map(text=>({text,check:null}))})
const initial=(kind='quest',subject='Fundir metal',value='5 GP',advance=false,npcId='rui')=>({op:'offer',kind,subject,value,advance,npcId,condition:subject})
const step=(a,op,value)=>({op,id:a.id,revision:a.revision,...(value?{value}:{})})
const offer=()=>tell('Se quer aprender fazendo, tenho um trabalho. Ajude-me a fundir metal antigo. Se concluirmos, pago 5 GP por pessoa.',initial(),[quest('Oferecida','5 GP por pessoa se concluído.','Old Metal')])
const settle=(a,amount=a.value)=>({...tell(a.direction==='credit'?'Rui entrega '+amount+' a você.':'Rui recolhe '+amount+'.',step(a,'settle')),dndUpdates:[a.direction==='credit'?{key:'receipt',value:amount,payerId:a.npcId}:{key:a.kind==='transfer'?'transfer':'payment',value:amount,recipientId:a.npcId,item:a.kind==='purchase'?a.subject:''}]})
const latest=db=>db.log.find(r=>r.turn?.authority?.resourcePlan?.agreement)?.turn.authority.resourcePlan.agreement
function story(action,a){
 switch(action){
 case 'Tem trabalho?':return offer()
 case 'Consegue fazer por seis?':return tell('Posso oferecer 6 GP para fundir o metal.',step(a,'revise','6 GP'),[],'Rui',['Fechado.'])
 case 'Fechado.':return tell('Combinado. São 6 GP ao terminar.',step(a,'accept'),[quest('Aceita','6 GP','Ajudar na fundição')])
 case 'Termino o trabalho.':return tell('O metal está pronto. O trabalho terminou, falta receber.',step(a,'complete'),[quest('Consequência pendente','6 GP','Fundir o metal antigo')])
 case 'Recebo o combinado.':return settle(a)
 case 'Quanto custa o reparo?':return tell('Reparo a bota por 2 GP adiantados.',initial('service','Reparo da bota','2 GP',true))
 case 'Por 1 GP?':return tell('Faço o reparo por 1 GP antes do serviço.',step(a,'revise','1 GP'))
 case 'Pode fazer.':return tell('Fechado. Aguardo o pagamento.',step(a,'accept'))
 case 'Aqui está o pagamento.':return settle(a)
 default:return tell('O sino toca ao longe.',null,[],'Narrador')
 }
}
module.exports={seed,quest,tell,initial,step,offer,settle,latest,story}
