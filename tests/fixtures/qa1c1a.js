const {randomUUID}=require('node:crypto')
const service='Confirmo a marcação da bota por 1 GP.'
const receive='Confirmo e recebo o pagamento combinado.'
const line=(text,npc=false)=>npc?{speaker:'Rui',entityId:'seller',text}:{speaker:'Narrador',text}
const suggestion=text=>({text,check:null})
const paid={lines:[line('Rui recolhe a moeda e marca o couro da bota.')],dndUpdates:[{key:'payment',value:'1 GP',recipientId:'seller',item:''}]}
const received={lines:[line('Combinado. Rui entrega as 6 peças de ouro e volta ao balcão.',true),line('O trabalho terminou, e o pagamento combinado agora é seu.')],dndUpdates:[{key:'receipt',value:'6 GP',payerId:'seller'}]}
function history(db,kind){
 const scene=db.people[0].scene
 const row=(lines,choices=[],action='Observo.')=>({i:0,message:'Lia · '+scene,turn:{
  id:randomUUID(),actor:0,name:'Lia',scene,action,lines,world:[],changes:[],updates:[],used:[],rapport:[],
  suggestions:choices.map(suggestion),authority:{intentId:randomUUID(),destination:scene,locationId:require('../../mundo').entityId('Lugar',scene),movement:'stay'}
 }})
 if(kind==='service'){
  db.log.unshift(row([line('Se a bota for de couro posso marcar. Traga a peça e faço o serviço por 1 GP.',true),line('Rui não cobra nem começa a marcação.')],['Vou buscar minha bota.']))
  db.log.unshift(row([line('Ao voltar, Rui confere o couro. “É couro. Uma peça, por 1 GP. Confirma o serviço?”')],[service,'Pergunto se posso observar.','Desisto da marcação.'],'Vou buscar minha bota.'))
 }else{
  const price=kind==='conflict'?5:6
  db.log.unshift(row([line('Seis peças, então, responde Rui. Ajude na oficina. Se concluirmos, pago '+price+' GP por pessoa.')],['Aceito por 6 GP e começo a ajudar Rui.']))
  db.log.unshift(row([line('A hora de trabalho termina com um lingote pronto. Rui separa o pagamento combinado.',true)],['Peço a Rui os '+price+' GP prometidos.'],'Aceito por 6 GP e começo a ajudar Rui.'))
  db.log.unshift(row([line('O lingote ficou bem-feito. Seu pagamento está pronto.',true),line('O trabalho terminou sem incidentes. Rui aguarda sua confirmação antes de entregar o pagamento.')],[receive],'O que acha?'))
 }
}
module.exports={history,service,receive,paid,received,line}
