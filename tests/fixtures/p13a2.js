const {campaign}=require('./p01')
const {entityId}=require('../../mundo')
const {randomUUID}=require('node:crypto')

// Public spatial evidence only. Keep the compound action, generic target, status
// and intervening directions turn from the two 12 Dec traces.
module.exports=function routeFixture(back=false,system='dnd',target='Taverna do Dragão Bêbado',noun='taverna'){
 const db=campaign(system),gate='Portão Exterior'
 const id=name=>entityId('Lugar',name)
 const fact=(name,status='Visitado')=>({kind:'Lugar',name,entityId:id(name),status,note:''})
 const go={text:'Eu atravesso o portão e sigo pelas ruas principais até a '+noun+'.',check:null}
 const ask={text:'Eu pergunto à guarda como chegar à '+noun+'.',check:null}
 const leave='Saio e retorno pelo caminho por onde vim.'
 function add(scene,action,text,world,suggestions=[],speaker='Narrador'){
  const origin=db.people[0].scene
  const authority={intentId:randomUUID(),origin,destination:scene,locationId:id(scene),movement:origin===scene?'stay':'arrived',contract:'spatial-1'}
  db.log.unshift({i:0,message:text,previous:{...db.people[0]},turn:{id:randomUUID(),name:db.people[0].name,actor:0,action,scene,authority,lines:[{speaker,text}],world,suggestions,changes:[],used:[],rapport:[]}})
  db.people[0].scene=scene
 }
 for(const name of ['Estrada da Fortaleza','Salão do Conselho',gate])add(name,'Vou até '+name+'.','Você chega ao local.',[fact(name)])
 add(gate,ask.text,'A '+target+' fica dentro da fortaleza, na área civil. Atravesse o portão e siga pelas ruas principais.',[fact(target,'Lugar Conhecido')],[go,ask,{text:'Eu permaneço no portão.',check:null}],'Guarda')
 const inbound='Você atravessa o portão e segue pelas ruas principais até a '+target+'. O aroma de pão fresco escapa pela entrada.'
 if(back){
  add(target,go.text,inbound,[fact(target)])
  add(target,'Pergunto como retornar ao portão.','Refaça o caminho pelas ruas principais até o Portão Exterior.',[],[],'Atendente')
 }
 const name=back?gate:target
 const text=back?'Você deixa a '+noun+' e refaz o caminho pelas ruas principais até o Portão Exterior. A carroça continua estacionada junto à muralha.':inbound
 const movement={type:'arrive',destinationId:id(name),name,discover:false,blocked:false,arrivalLine:0,reason:'Percurso concluído.'}
 return {db,action:back?leave:go.text,lines:[{speaker:'Narrador',text}],movement}
}
