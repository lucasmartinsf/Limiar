// Reconstrução sintética. Os diagnósticos preservaram a proposta de chegada,
// mas não a redação das respostas rejeitadas. A origem vem sempre da criação.
const keep='Keep on the Borderlands',gate='Portão exterior da fortaleza'
const line=(speaker,text)=>({speaker,text})
const guard=(name,place='')=>({kind:'Pessoa',name,status:'Presente',place,note:'Na guarda do portão.',map:'',giver:'',reward:'',monster:''})
const opening={
 lines:[line('Narrador','Do lado de fora, a ponte está erguida.'),line('Nara','Seu nome?'),line('Ivo','E o motivo da visita?')],
 world:[guard('Nara'),guard('Ivo')],
 milestone:{title:'Chegar à fronteira',status:'Em andamento',goal:'Apresentar-se',stakes:'',result:'',specialization:'',skill:'',effect:'',pending:''},
 suggestions:[{text:'Pergunto como obter autorização.',check:null}]
}
const permission={lines:[line('Ivo','Pode passar.'),line('Narrador','A ponte baixa diante de você.')],suggestions:[{text:'Entro na fortaleza.',check:null}]}
const entry={
 lines:[line('Narrador','A ponte está livre.'),line('Narrador','As tábuas rangem.'),line('Narrador','Você entra na fortaleza. O pátio se abre além da muralha.')],
 movement:{type:'arrive',destinationId:'Lugar|keep on the borderlands',name:keep,discover:false,blocked:false,reason:'Passagem liberada pelos guardas.',arrivalLine:2}
}
module.exports={keep,gate,line,guard,opening,permission,entry}
