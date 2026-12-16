/* Regra única do status da tarefa do ClickUp: vale para a aba Postagens (postagens.js) e para o link do cliente (p/index.html).
   t = { status, tipo (tipo do status no ClickUp: "closed"/"done"/...), prazo (ms), feito (ms) }
   Devolve:
     "postada"    → concluído, postado ou fechada; ou programado/agendado com o prazo já passado
     "programada" → programado/agendado com data futura (ou ainda sem data)
     "pronta"     → pronto para postar
     ""           → em produção, aprovação, revisão etc. (o cliente não vê) */
(function(g){
  var sem=function(x){return String(x||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase()};
  g.cuFase=function(t,agora){
    var s=sem(t&&t.status),quando=+(t&&t.prazo)||0;agora=agora||Date.now();
    if(!t)return"";
    // vale o nome do status primeiro: no ClickUp, "pronto para postar" e "programado" ficam no grupo "done"
    if(/conclu|postad/.test(s))return"postada";
    if(/programad|agendad/.test(s))return quando&&quando<=agora?"postada":"programada";
    if(/pronto/.test(s))return"pronta";
    if(t.tipo==="closed")return"postada";   // fechada no ClickUp
    return"";
  };
})(window);
