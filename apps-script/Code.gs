/**
 * APROVAÇÃO DE GRADE · Google Apps Script
 * Recebe os pareceres do site, grava na planilha e manda e-mail.
 *
 * 1. Planilha Google > Extensões > Apps Script > cole este arquivo inteiro.
 * 2. Preencha o CONFIG abaixo (e-mail e endereço do site).
 * 3. Rode a função configurarPlanilha() uma vez (▶ Executar) e autorize.
 * 4. Implantar > Nova implantação > App da Web > Executar como: eu > Quem pode acessar: Qualquer pessoa.
 *
 * O e-mail fica SÓ aqui no Google, nunca no site público.
 */
var CONFIG = {
  EMAIL_DESTINO: 'COLOQUE_SEU_EMAIL_AQUI',
  SITE_URL: 'https://gshopcompany.github.io/voare-aprovacao', // sem barra no final
  MARCA: 'VOARE',
  MAX_TEXTO: 2000,
  MAX_NOME: 60
};

var STATUS = { aprovada: 'Aprovada', ajuste: 'Pedir ajuste', trocar: 'Trocar pauta' };
var COLECOES = { pareceres: 'itens', respostas2: 'perguntas' };
var ABAS = {
  respostas: { nome: 'Respostas', cab: ['Data/hora', 'Mês', 'Item', 'Título', 'Status', 'Comentário', 'Quem respondeu', 'ID', 'Código do envio'] },
  status: { nome: 'Status atual', cab: ['Mês', 'ID', 'Item', 'Título', 'Status', 'Comentário', 'Quem respondeu', 'Atualizado em', 'Tipo'] }
};

/* ============ Rode uma vez para criar as abas ============ */
function configurarPlanilha() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(ABAS).forEach(function (k) {
    var a = ABAS[k], sh = ss.getSheetByName(a.nome) || ss.insertSheet(a.nome);
    sh.getRange(1, 1, 1, a.cab.length).setValues([a.cab]).setFontWeight('bold').setBackground('#1C1613').setFontColor('#F3EADD');
    sh.setFrozenRows(1);
    sh.getRange(1, a.cab.indexOf('Mês') + 1, sh.getMaxRows(), 1).setNumberFormat('@');
    var r = sh.getRange(2, a.cab.indexOf('Status') + 1, sh.getMaxRows() - 1, 1);
    sh.setConditionalFormatRules([
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(STATUS.aprovada).setBackground('#D9EDDF').setFontColor('#2F6B43').setRanges([r]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(STATUS.ajuste).setBackground('#FCEBC4').setFontColor('#7A4B0F').setRanges([r]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(STATUS.trocar).setBackground('#F6D5CB').setFontColor('#9A3B22').setRanges([r]).build()
    ]);
    sh.setColumnWidth(a.cab.indexOf('Título') + 1, 280);
    sh.setColumnWidth(a.cab.indexOf('Comentário') + 1, 380);
  });
  var padrao = ss.getSheetByName('Página1') || ss.getSheetByName('Sheet1');
  if (padrao && padrao.getLastRow() === 0) ss.deleteSheet(padrao);
  return 'Planilha configurada.';
}

/* ============ Leitura: o site busca o status atual ============ */
function doGet(e) {
  var p = (e && e.parameter) || {};
  var cb = /^[A-Za-z_$][\w$]{0,60}$/.test(p.callback || '') ? p.callback : '';
  return responder(lerGet(p), cb);
}
function responder(o, cb) {
  if (!cb) return json(o);
  return ContentService.createTextOutput(cb + '(' + JSON.stringify(o) + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
}
function lerGet(p) {
  try {
    if (p.acao === 'set') return processar(String(p.payload || '').slice(0, 20000));
    if (p.acao === 'uids') return conferirUids(String(p.lista || '').split(',').slice(0, 30));
    var mes = String(p.mes || ''), col = String(p.colecao || '');
    if (!/^\d{4}-\d{2}$/.test(mes) || !COLECOES[col]) return { ok: false, erro: 'pedido inválido' };
    var sh = aba('status'), n = sh.getLastRow(), docs = {};
    if (n >= 2) sh.getRange(2, 1, n - 1, 9).getValues().forEach(function (r) {
      if (textoMes(r[0]) !== mes || String(r[8]) !== col) return;
      var em = r[7] instanceof Date ? r[7].getTime() : 0;
      if (col === 'pareceres') docs[String(r[1])] = { status: chaveStatus(r[4]), comentario: String(r[5]), por: String(r[6]), em: em };
      else docs[String(r[1])] = { texto: String(r[5]), por: String(r[6]), em: em };
    });
    return { ok: true, docs: docs };
  } catch (err) {
    return { ok: false, temporario: true, erro: 'erro ao ler a planilha' };
  }
}

/* O site pergunta: "o envio X chegou?" Responde pelo cache e, se preciso, pela aba Respostas. */
function conferirUids(lista) {
  lista = lista.map(limparUid).filter(String);
  var cache = CacheService.getScriptCache(), feitos = [], erros = {}, faltam = [];
  var c = lista.length ? cache.getAll(lista.map(function (u) { return 'uid_' + u; }).concat(lista.map(function (u) { return 'erro_' + u; }))) : {};
  lista.forEach(function (u) {
    if (c['uid_' + u]) feitos.push(u); else if (c['erro_' + u]) erros[u] = c['erro_' + u]; else faltam.push(u);
  });
  if (faltam.length) {
    var vistos = uidsGravados();
    faltam.forEach(function (u) { if (vistos[u]) feitos.push(u); });
  }
  return { ok: true, feitos: feitos, erros: erros };
}
function uidsGravados() {
  var sh = aba('respostas'), n = sh.getLastRow(), out = {};
  if (n < 2) return out;
  var ini = Math.max(2, n - 1500);
  sh.getRange(ini, 9, n - ini + 1, 1).getValues().forEach(function (r) { if (r[0]) out[String(r[0])] = true; });
  return out;
}
function limparUid(u) { return String(u || '').replace(/[^a-z0-9]/gi, '').slice(0, 40); }

/* ============ Gravação: cada parecer salvo no site ============ */
function doPost(e) { return json(processar((e && e.postData && e.postData.contents) || '')); }
/* Grava uma resposta. Chamado pelo envio normal (doPost) ou pelo caminho de leitura (doGet ?acao=set),
   que funciona até em navegadores que barram envios. */
function processar(conteudo) {
  var d = null, r;
  try { d = JSON.parse(conteudo); } catch (err) {}
  try { r = gravar({ postData: { contents: conteudo } }); } catch (err) { console.error(err); r = { ok: false, temporario: true, erro: 'erro inesperado' }; }
  var u = d && limparUid(d.uid);
  if (u && !r.ok && !r.temporario) CacheService.getScriptCache().put('erro_' + u, String(r.erro || 'erro'), 21600);
  return r;
}
function gravar(e) {
  var d;
  try { d = JSON.parse((e && e.postData && e.postData.contents) || ''); } catch (err) { return { ok: false, erro: 'dados inválidos' }; }
  if (!d || d.acao !== 'set' || typeof d.dados !== 'object' || !d.dados) return { ok: false, erro: 'dados inválidos' };
  var mes = String(d.mes || ''), col = String(d.colecao || ''), id = String(d.id || '');
  if (!/^\d{4}-\d{2}$/.test(mes) || !COLECOES[col]) return { ok: false, erro: 'pedido inválido' };

  var uid = limparUid(d.uid);
  var cache = CacheService.getScriptCache();

  var grade;
  try { grade = lerGrade(mes); } catch (err) { return { ok: false, temporario: true, erro: 'não consegui ler a grade do mês' }; }
  if (!grade) return { ok: false, erro: 'mês não encontrado' };
  var item = grade[COLECOES[col]][id];
  if (!item) return { ok: false, erro: 'item não existe nesta grade' };

  var nome = limpar(d.dados.por, CONFIG.MAX_NOME) || 'Sem nome', st = '', statusTxt, texto;
  if (col === 'pareceres') {
    st = String(d.dados.status || '');
    if (st && !STATUS[st]) return { ok: false, erro: 'status inválido' };
    texto = limpar(d.dados.comentario, CONFIG.MAX_TEXTO);
    statusTxt = st ? STATUS[st] : (texto ? 'Comentário' : 'Resposta retirada');
  } else {
    texto = limpar(d.dados.texto, CONFIG.MAX_TEXTO);
    statusTxt = 'Resposta';
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, temporario: true, erro: 'planilha ocupada' };
  try {
    if (uid && (cache.get('uid_' + uid) || uidsGravados()[uid])) return { ok: true, repetido: true };
    var agora = new Date();
    aba('respostas').appendRow([agora, "'" + mes, item.rotulo, seguro(item.titulo), statusTxt, seguro(texto), seguro(nome), id, uid ? "'" + uid : '']);
    atualizarStatus([mes, id, item.rotulo, seguro(item.titulo), st ? STATUS[st] : (col === 'pareceres' ? '' : statusTxt), seguro(texto), seguro(nome), agora, col]);
    SpreadsheetApp.flush();
    if (uid) cache.put('uid_' + uid, '1', 21600);
  } finally {
    lock.releaseLock();
  }
  try { avisar(grade, item, statusTxt, texto, nome, agora); } catch (err) { console.error('E-mail não enviado: ' + err); }
  return { ok: true };
}

function atualizarStatus(v) {
  var sh = aba('status'), n = sh.getLastRow(), linha = -1;
  if (n >= 2) {
    var k = sh.getRange(2, 1, n - 1, 9).getValues();
    for (var i = 0; i < k.length; i++) if (textoMes(k[i][0]) === v[0] && String(k[i][1]) === v[1] && String(k[i][8]) === v[8]) { linha = i + 2; break; }
  }
  var g = v.slice(); g[0] = "'" + v[0]; // mês como texto, para o Planilhas não transformar em data
  if (linha > 0) sh.getRange(linha, 1, 1, 9).setValues([g]); else sh.appendRow(g);
}

/* ============ E-mail ============ */
function avisar(grade, item, statusTxt, texto, nome, agora) {
  if (!CONFIG.EMAIL_DESTINO || CONFIG.EMAIL_DESTINO.indexOf('@') < 0) return;
  var assunto = '[' + CONFIG.MARCA + ' · ' + grade.mesCurto + '] ' + item.rotulo + ' — ' + statusTxt + ' (' + nome + ')';
  var url = SpreadsheetApp.getActiveSpreadsheet().getUrl();
  var hora = Utilities.formatDate(agora, 'America/Sao_Paulo', "dd/MM/yyyy 'às' HH:mm");
  var linhas = [['Item', item.rotulo + (item.titulo !== item.rotulo ? ' · ' + item.titulo : '')], ['Status', statusTxt]];
  if (item.formato) linhas.splice(1, 0, ['Formato', item.formato]);
  if (texto) linhas.push(['Comentário', texto]);
  linhas.push(['Quem respondeu', nome], ['Data/hora', hora]);
  var html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1C1613"><p style="font-size:18px;margin:0 0 12px"><b>' + esc(assunto) + '</b></p>' +
    '<table cellpadding="6" style="border-collapse:collapse">' + linhas.map(function (l) {
      return '<tr><td style="color:#6F5E4E;vertical-align:top;white-space:nowrap">' + esc(l[0]) + '</td><td style="white-space:pre-wrap">' + esc(l[1]) + '</td></tr>';
    }).join('') + '</table><p style="margin-top:16px"><a href="' + url + '">Abrir a planilha</a></p></div>';
  var corpo = linhas.map(function (l) { return l[0] + ': ' + l[1]; }).join('\n') + '\n\nPlanilha: ' + url;
  MailApp.sendEmail({ to: CONFIG.EMAIL_DESTINO, subject: assunto, body: corpo, htmlBody: html, name: 'Aprovação ' + CONFIG.MARCA });
}

/* ============ Lista de itens do mês (lida do site, guardada por 10 min) ============ */
function lerGrade(mes) {
  var cache = CacheService.getScriptCache(), k = 'grade_' + mes, c = cache.get(k);
  if (c) return JSON.parse(c);
  var r = UrlFetchApp.fetch(CONFIG.SITE_URL + '/dados/' + mes + '.json?t=' + Date.now(), { muteHttpExceptions: true });
  if (r.getResponseCode() === 404) return null;
  if (r.getResponseCode() !== 200) throw new Error('HTTP ' + r.getResponseCode());
  var d = JSON.parse(r.getContentText()), g = { mesCurto: d.mes_curto || mes, itens: {}, perguntas: {} };
  (d.itens || []).forEach(function (it) { g.itens[it.id] = { rotulo: it.rotulo, titulo: String(it.titulo || '').slice(0, 200), formato: it.formato || '' }; });
  (d.perguntas || []).forEach(function (it) { g.perguntas[it.id] = { rotulo: it.rotulo, titulo: String(it.titulo || '').slice(0, 200), formato: '' }; });
  cache.put(k, JSON.stringify(g), 600);
  return g;
}

/* ============ Utilidades ============ */
function aba(k) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(ABAS[k].nome);
  if (!sh) { configurarPlanilha(); sh = ss.getSheetByName(ABAS[k].nome); }
  return sh;
}
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function limpar(s, max) { return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max); }
/* Impede que um texto começando com = + - @ vire fórmula na planilha */
function seguro(s) { s = String(s); return /^[=+\-@]/.test(s) ? "'" + s : s; }
/* O Planilhas pode ter transformado "2026-12" em data: volta para texto */
function textoMes(v) { return v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM') : String(v).trim(); }
function chaveStatus(l) { for (var k in STATUS) if (STATUS[k] === l) return k; return ''; }
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

/* ============ Teste manual: rode no editor para checar planilha e e-mail ============ */
function testeEnvio() {
  var r = doPost({ postData: { contents: JSON.stringify({ acao: 'set', uid: 'teste' + Date.now(), mes: '2026-12', colecao: 'pareceres', id: 'p04', dados: { status: 'ajuste', comentario: 'TESTE — pode apagar', por: 'Teste Débora', em: Date.now() } }) } });
  Logger.log(r.getContent());
}
