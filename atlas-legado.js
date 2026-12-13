module.exports=function legacyFacts(t,here){
 const facts=[]
 const body=t.lines.map(l=>l.text).join(' ')
 const place=/bloco suspenso/i.test(t.scene)?'Bloco suspenso':/bacias|segundo gume/i.test(t.scene)?'Sala das bacias':/fase III|continuidade|ponte/i.test(t.scene)?'Ponte da prova':''
 if(place)facts.push({kind:'Lugar',name:place,status:'Visitado',note:t.scene})
 if(/Auren/.test(body))facts.push({kind:'Pessoa',name:'Auren',note:'Vínculo de Wyrdal',place:here})
 if(/vaso sem sangue/i.test(body+t.action))facts.push({kind:'Item',name:'Vaso sem Sangue',note:/200/.test(t.action)?'Carga anterior relatada · cerca de 200 pts. Saldo após recarga sem medição.':'Saldo sem medição.',place:here})
 return facts
}
