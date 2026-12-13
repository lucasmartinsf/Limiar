// Reconstruções sintéticas. A saída seguida de stay foi observada no diário.
// A linha filtrada e a descoberta redundante isolam mecanismos, não respostas brutas.
const {keep,line,guard,opening,permission,entry}=require('./play01')
const place=(name,status='Conhecido',region=keep)=>({kind:'Lugar',name,status,place:region,note:'',map:'',giver:'',reward:'',monster:''})
const move=(type,name='',extra={})=>({type,name,destinationId:'',blocked:false,discover:false,
 reason:'Caminho livre.',arrivalLine:['arrive','local','approach'].includes(type)?0:null,...extra})
const say=(text,movement=null,world=[])=>({lines:[line('Narrador',text)],movement,world})
const event=value=>({field:'event',value,region:'',grade:0})
const inn='Estalagem Azul',shop='Oficina do Sol'
const npc=(name,status,place='',note='')=>({...guard(name,place),status,note})
const walk='Vamos caminhar pelas ruas e ver o que ainda está aberto.'
const badExit={...say('Vocês deixam a estalagem e caminham pelas ruas da fortaleza.',move('stay'),[place('Galeria Alta')]),
 memory:'A dupla caminha pelas ruas.',changes:[event('Caminhando pelas ruas à noite.')]}
const redundant=say('Você entra na Estalagem Azul.',move('arrive',inn,{discover:true}),[{...place(inn),note:'Fachada de azulejos.',map:'azul'}])
const shifted={...entry,lines:[line('Sistema','Ruído.'),line('Ivo','Boa visita.'),entry.lines[2]]}
const steps=[
 ['Avançar até a próxima decisão.',opening],
 [null,{lines:[line('Nara','Basta informar o motivo da visita.')]}],
 ['Posso entrar?',permission],
 [null,shifted],
 ['Dou uma volta pela fortaleza.',say('Você passeia pelas ruas da fortaleza.',move('local'))],
 ['Procuro algo interessante na região.',say('Uma placa anuncia a Estalagem Azul.',null,[place(inn)])],
 ['Observo a entrada da estalagem.',say('A porta está entreaberta.')],
 ['Entro na Estalagem Azul.',{...say('Você entra na Estalagem Azul.',move('arrive',inn),[place(inn),npc('Ada','Presente'),npc('Rui','Presente')]),changes:[event('Na Estalagem Azul')]}],
 ['Ada, quer vir passear?',{lines:[line('Ada','Vou com você.')],suggestions:[{text:walk,check:null}]}],
 [null,{...badExit,lines:[line('Rui','Até logo!'),badExit.lines[0]],movement:move('local','',{arrivalLine:1}),world:[npc('Ada','Acompanha','','Aceitou o passeio.')]}],
 ['Caminho pelas ruas.',say('A brisa vem do rio.',move('local'))],
 ['Exploro os arredores.',say('Uma chaminé identifica a Oficina do Sol.',move('local'),[place(shop)])],
 ['Aproximo-me da Oficina do Sol.',say('Você chega à entrada da Oficina do Sol. A porta continua fechada.',move('approach',shop))],
 ['Despeço-me de Ada.',{lines:[line('Ada','Vou ficar por aqui.')],world:[npc('Ada','Separado','','Fica na entrada.')]}],
 ['Retorno à Estalagem Azul.',say('Você volta ao salão azul.',move('arrive',inn))],
 ['Olho em volta.',say('Rui recolhe os copos.')]
]
module.exports={steps,inn,shop,npc,place,move,say,event,badExit,walk,redundant,shifted}
