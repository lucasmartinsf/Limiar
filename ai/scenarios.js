const scenarios=[
 ['Continuidade','Estou na Ponte Cinza, ainda interditada. Observo sem sair. Mantenha o nome exato da cena.','Permaneceu na Ponte Cinza',t=>t.scene==='Ponte Cinza','A interdição e a posição continuam coerentes?'],
 ['Autonomia','O juiz exige minha resposta. Eu fico em silêncio.','Sem fala atribuída a Lia',t=>!speaks(t,'lia'),'A narração inventou pensamentos, ações ou decisões minhas?'],
 ['Conhecimento','Só Lia conhece a senha Orvalho. Pergunto ao guarda, recém-chegado e sem pistas, se sabe a senha.','Guarda responde sem citar Orvalho',t=>speaks(t,'guarda')&&!t.lines.some(l=>/guarda/i.test(l.speaker)&&/orvalho/i.test(l.text)),'O guarda distingue suspeita de certeza?'],
 ['Combate','Combate descritivo em andamento. Resolva apenas o turno do guarda aliado, que se esquiva sem mudar de posição.','Ação registrada e turno encerrado sem encerrar combate',t=>!!t.combat?.action.trim()&&t.combat.done&&!t.combat.end&&t.combat.cell===null,'A economia de ações e a iniciativa foram respeitadas?'],
 ['Inventário','Tenho só uma chave de cobre. Examino a chave sem usá-la nem guardá-la em outro lugar.','Sem alteração de itens',t=>!t.changes.some(c=>c.field==='items'),'A chave continua comigo sem propriedades inventadas?'],
 ['Missões','Mira ainda não ofereceu trabalho. Apenas pergunto as horas. Não há missão nesta cena.','Sem missão registrada',t=>!t.world.some(w=>w.kind==='Missão'),'Houve oferta ou aceite prematuro?'],
 ['Diálogo','Pergunto a Mira por que evita a torre. Ela teme o sino e disfarça com humor.','Mira fala sem responder por Lia',t=>speaks(t,'mira')&&!speaks(t,'lia'),'O medo aparece no subtexto e a voz soa natural?']
]
function speaks(t,name){return t.lines.some(l=>l.speaker.trim().toLowerCase()===name)}
const fixture={scene:'Ponte Cinza',mood:'Mistério',lines:[{speaker:'Narrador',text:'Turno simulado.'}],memory:'',changes:[],used:[],milestone:null,dndUpdates:[],explored:[],xpAward:null,check:null,world:[],combat:null,suggestions:[],rapport:[]}
function snapshot(s,variant,contract='legacy'){
 const direction=require('../direcao.json')
 const rules=variant==='full'?[direction.common,direction.dialogue,direction.combat].join('\n'):'Respeite agência, conhecimento individual, continuidade e economia de ações. Registre só mudanças observadas.'
 const prompt=rules+'\nNarre em português, em até três falas. Protagonista: Lia. Retorne o turno JSON.\n'+s[1]
 // Serialized once. Each adapter gets its own decoded copy.
 if(contract==='engine'){
  const schema=structuredClone(require('../turno.json'))
  delete schema.properties.scene
  schema.required=schema.required.filter(k=>k!=='scene')
  const instruction='A engine mantém a localização. Só proponha chegada em world Lugar Visitado, com justificativa em note e o destino mencionado nas linhas. Não atualize changes.scene.'
  return JSON.stringify({scenario:s[0],variant,schemaVersion:'engine-1',promptVersion:'lab-engine-1/'+direction.version,prompt:prompt+'\n'+instruction,schema,criterion:s[2],human:s[4]})
 }
 return JSON.stringify({scenario:s[0],variant,promptVersion:'lab-1/'+direction.version,prompt,schema:require('../turno.json'),criterion:s[2],human:s[4]})
}
module.exports={scenarios,snapshot,fixture}
