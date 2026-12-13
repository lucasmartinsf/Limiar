function campaign(system){
 const hero={name:'Lia',level:'1',scene:'Ponte Cinza',role:'Guia',skills:[],items:'Corda',hp:9,conditions:'',...(system==='dnd'?{}:{reserve:'8 pts'}),stats:[['Destreza',14]]}
 if(system==='dnd')hero.dnd={temp:4,max:12}
 return {title:'Travessia sintética',system,people:[hero],notes:'Anotação inicial',board:{title:'Ponte Cinza',tokens:[]},log:[]}
}
function reply(req,phase,system){
 const turn=structuredClone(req.fixture)
 if(phase==='invalid')return {output:{lines:'resposta incompleta'}}
 if(phase==='conflict'){
  turn.scene='Outra margem'
  turn.lines=[{speaker:'Narrador',text:'Você chega à outra margem.'}]
 }
 if(phase==='check'){
  turn.scene='PONTE CINZA — Anoitecer'
  turn.lines=[{speaker:'Narrador',text:'O piso cede. Faça um teste.'}]
  turn.check={kind:'ability',key:'dex',reason:'Equilíbrio',bonus:5,dc:12,mode:'Normal'}
 }
 if(phase==='resolve'){
  turn.lines=[{speaker:'Narrador',text:'A passagem cobra seu preço.'}]
  turn.changes=[{field:system==='dnd'?'hp':'reserve',value:system==='dnd'?'2':'6 pts',region:'',grade:0}]
 }
 if(phase==='damage'){
  turn.lines=[{speaker:'Narrador',text:'Uma pedra solta atinge seu ombro.'}]
  turn.changes=[{field:'damage',value:'7',region:'',grade:0}]
 }
 return {output:turn}
}
module.exports={campaign,reply}
