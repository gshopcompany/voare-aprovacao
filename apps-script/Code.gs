/**
 * APROVAÇÃO DE GRADE · Google Apps Script
 * Recebe as respostas do site, grava na planilha e manda e-mail.
 *
 * Como usar (resumo; o passo a passo está no README.md):
 * 1. Crie uma Planilha Google > Extensões > Apps Script > cole este arquivo inteiro.
 * 2. Preencha o CONFIG abaixo (e-mail, código do painel, endereço do site).
 * 3. Rode a função configurarPlanilha() uma vez (botão ▶ Executar) e autorize.
 * 4. Implantar > Nova implantação > App da Web > Executar como: eu > Quem tem acesso: Qualquer pessoa.
 *
 * ATENÇÃO: o e-mail e o código do painel ficam SÓ aqui no Google, nunca no site público.
 */
var CONFIG = {
  EMAIL_DESTINO: 'COLOQUE_SEU_EMAIL_AQUI',
  CODIGO_PAINEL: 'TROQUE_ESTE_CODIGO',
  SITE_URL: 'https://gshopcompany.github.io/voare-aprovacao', // sem barra no final
  MARCA: 'VOARE',
  MAX_COMENTARIO: 2000,
  MAX_NOME: 60
};

var STATUS = { aprovado: 'Aprovado', ajustes: 'Aprovado com ajustes', alteracao: 'Pedir alteração' };
var MUDAR = ['Arte', 'Legenda', 'Roteiro', 'Capa', 'Data', 'Outro'];
var ABAS = {
  respostas: { nome: 'Respostas', cab: ['Data/hora', 'Mês', 'Nº', 'Item', 'Formato', 'Status', 'O que mudar', 'Comentário', 'Quem respondeu', 'ID'] },
  status: { nome: 'Status atual', cab: ['Mês', 'ID', 'Nº', 'Item', 'Formato', 'Status', 'O que mudar', 'Comentário', 'Quem respondeu', 'Atualizado em'] },
  geral: { nome: 'Comentários gerais', cab: ['Data/hora', 'Mês', 'Comentário', 'Quem respondeu'] }
};

/* ============ Rode uma vez para criar as abas ============ */
function configurarPlanilha() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(ABAS).forEach(function (k) {
    var a = ABAS[k], sh = ss.getSheetByName(a.nome) || ss.insertSheet(a.nome);
    sh.getRange(1, 1, 1, a.cab.length).setValues([a.cab]).setFontWeight('bold').setBackground('#1C1613').setFontColor('#F3EADD');
    sh.setFrozenRows(1);
    var colStatus = a.cab.indexOf('Status') + 1;
    if (colStatus > 0) {
      var r = sh.getRange(2, colStatus, sh.getMaxRows() - 1, 1);
      sh.setConditionalFormatRules([
        SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(STATUS.aprovado).setBackground('#D9EDDF').setFontColor('#2F6B43').setRanges([r]).build(),
        SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(STATUS.ajustes).setBackground('#FCEBC4').setFontColor('#7A4B0F').setRanges([r]).build(),
        SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(STATUS.alteracao).setBackground('#F6D5CB').setFontColor('#9A3B22').setRanges([r]).build()
      ]);
    }
    sh.getRange('A:Z').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    var colCom = a.cab.indexOf('Comentário') + 1;
    if (colCom > 0) sh.setColumnWidth(colCom, 380);
  });
  var padrao = ss.getSheetByName('Página1') || ss.getSheetByName('Sheet1');
  if (padrao && ss.getSheets().length > 3 && padrao.getLastRow() === 0) ss.deleteSheet(padrao);
  return 'Planilha configurada.';
}

/* ============ Leitura (site e painel) ============ */
function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    var mes = String(p.mes || '');
    if (!/^\d{4}-\d{2}$/.test(mes)) return json({ ok: false, erro: 'mês inválido' });
    if (p.acao === 'painel') {
      if (String(p.codigo || '') !== CONFIG.CODIGO_PAINEL) return json({ ok: false, erro: 'código incorreto' });
      return json({ ok: true, status: lerStatus(mes, true), geral: lerGeral(mes) });
    }
    return json({ ok: true, status: lerStatus(mes, false) });
  } catch (err) {
    return json({ ok: false, temporario: true, erro: 'erro ao ler a planilha' });
  }
}

function lerStatus(mes, completo) {
  var sh = aba('status'), n = sh.getLastRow(), out = {};
  if (n < 2) return out;
  sh.getRange(2, 1, n - 1, 10).getValues().forEach(function (r) {
    if (String(r[0]) !== mes) return;
    var st = chaveStatus(r[5]); if (!st) return;
    out[String(r[1])] = {
      status: st,
      itens: r[6] ? String(r[6]).split(', ') : [],
      comentario: desfazer(r[7]),
      nome: desfazer(r[8]),
      em: r[9] instanceof Date ? r[9].toISOString() : String(r[9])
    };
    if (completo) { out[String(r[1])].item = desfazer(r[3]); out[String(r[1])].numero = String(r[2]); }
  });
  return out;
}
function lerGeral(mes) {
  var sh = aba('geral'), n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, 4).getValues().filter(function (r) { return String(r[1]) === mes; }).map(function (r) {
    return { em: r[0] instanceof Date ? r[0].toISOString() : String(r[0]), comentario: desfazer(r[2]), nome: desfazer(r[3]) };
  });
}

/* ============ Gravação ============ */
function doPost(e) {
  var d;
  try { d = JSON.parse((e && e.postData && e.postData.contents) || ''); } catch (err) { return json({ ok: false, erro: 'dados inválidos' }); }
  if (!d || typeof d !== 'object') return json({ ok: false, erro: 'dados inválidos' });

  var mes = String(d.mes || '');
  if (!/^\d{4}-\d{2}$/.test(mes)) return json({ ok: false, erro: 'mês inválido' });
  var nome = limpar(d.nome, CONFIG.MAX_NOME);
  if (!nome) return json({ ok: false, erro: 'falta o nome de quem respondeu' });
  var uid = String(d.uid || '').replace(/[^a-z0-9]/gi, '').slice(0, 40);
  var cache = CacheService.getScriptCache();
  if (uid && cache.get('uid_' + uid)) return json({ ok: true, repetido: true });

  var grade;
  try { grade = lerGrade(mes); } catch (err) { return json({ ok: false, temporario: true, erro: 'não consegui ler a grade do mês' }); }
  if (!grade) return json({ ok: false, erro: 'mês não encontrado' });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json({ ok: false, temporario: true, erro: 'planilha ocupada' });
  try {
    var agora = new Date(), info;
    if (d.acao === 'geral') {
      var c = limpar(d.comentario, CONFIG.MAX_COMENTARIO);
      if (c.length < 2) return json({ ok: false, erro: 'comentário vazio' });
      aba('geral').appendRow([agora, mes, seguro(c), seguro(nome)]);
      info = { tipo: 'geral', comentario: c };
    } else if (d.acao === 'resposta') {
      var item = grade.itens[String(d.id || '')];
      if (!item) return json({ ok: false, erro: 'item não existe nesta grade' });
      var st = String(d.status || '');
      if (!STATUS[st]) return json({ ok: false, erro: 'status inválido' });
      var itens = (Array.isArray(d.itens) ? d.itens : []).map(String).filter(function (x, i, a) { return MUDAR.indexOf(x) >= 0 && a.indexOf(x) === i; });
      var com = limpar(d.comentario, CONFIG.MAX_COMENTARIO);
      if (st !== 'aprovado' && com.length < 3) return json({ ok: false, erro: 'o comentário é obrigatório' });
      if (st === 'aprovado') { itens = []; }
      var linha = [agora, mes, item.rotulo, seguro(item.titulo), item.formato, STATUS[st], itens.join(', '), seguro(com), seguro(nome), String(d.id)];
      aba('respostas').appendRow(linha);
      atualizarStatus(mes, String(d.id), item, STATUS[st], itens.join(', '), com, nome, agora);
      info = { tipo: 'resposta', item: item, status: STATUS[st], itens: itens, comentario: com };
    } else {
      return json({ ok: false, erro: 'ação inválida' });
    }
    SpreadsheetApp.flush();
    if (uid) cache.put('uid_' + uid, '1', 21600);
    try { avisar(mes, grade, nome, info, agora); } catch (err) { console.error('E-mail não enviado: ' + err); }
    return json({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

function atualizarStatus(mes, id, item, status, itens, com, nome, agora) {
  var sh = aba('status'), n = sh.getLastRow(), linha = -1;
  if (n >= 2) {
    var chaves = sh.getRange(2, 1, n - 1, 2).getValues();
    for (var i = 0; i < chaves.length; i++) if (String(chaves[i][0]) === mes && String(chaves[i][1]) === id) { linha = i + 2; break; }
  }
  var v = [[mes, id, item.rotulo, seguro(item.titulo), item.formato, status, itens, seguro(com), seguro(nome), agora]];
  if (linha > 0) sh.getRange(linha, 1, 1, 10).setValues(v); else sh.appendRow(v[0]);
}

/* ============ E-mail ============ */
function avisar(mes, grade, nome, info, agora) {
  if (!CONFIG.EMAIL_DESTINO || CONFIG.EMAIL_DESTINO.indexOf('@') < 0) return;
  var tag = '[' + CONFIG.MARCA + ' · ' + grade.mesCurto + ']';
  var url = SpreadsheetApp.getActiveSpreadsheet().getUrl();
  var hora = Utilities.formatDate(agora, 'America/Sao_Paulo', "dd/MM/yyyy 'às' HH:mm");
  var assunto, linhas;
  if (info.tipo === 'geral') {
    assunto = tag + ' Comentário geral (' + nome + ')';
    linhas = [['Tipo', 'Comentário geral do mês'], ['Comentário', info.comentario]];
  } else {
    assunto = tag + ' ' + info.item.rotulo + ' — ' + info.status + ' (' + nome + ')';
    linhas = [['Item', info.item.rotulo + ' · ' + info.item.titulo], ['Formato', info.item.formato], ['Status', info.status]];
    if (info.itens.length) linhas.push(['O que mudar', info.itens.join(', ')]);
    if (info.comentario) linhas.push(['Comentário', info.comentario]);
  }
  linhas.push(['Quem respondeu', nome], ['Data/hora', hora]);
  var html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1C1613">' +
    '<p style="font-size:18px;margin:0 0 12px"><b>' + esc(assunto) + '</b></p><table cellpadding="6" style="border-collapse:collapse">' +
    linhas.map(function (l) { return '<tr><td style="color:#6F5E4E;vertical-align:top;white-space:nowrap">' + esc(l[0]) + '</td><td style="white-space:pre-wrap">' + esc(l[1]) + '</td></tr>'; }).join('') +
    '</table><p style="margin-top:16px"><a href="' + url + '">Abrir a planilha</a></p></div>';
  var texto = linhas.map(function (l) { return l[0] + ': ' + l[1]; }).join('\n') + '\n\nPlanilha: ' + url;
  MailApp.sendEmail({ to: CONFIG.EMAIL_DESTINO, subject: assunto, body: texto, htmlBody: html, name: 'Aprovação ' + CONFIG.MARCA });
}

/* ============ Grade do mês (lida do próprio site, guardada por 10 min) ============ */
function lerGrade(mes) {
  var cache = CacheService.getScriptCache(), k = 'grade_' + mes, c = cache.get(k);
  if (c) return JSON.parse(c);
  var r = UrlFetchApp.fetch(CONFIG.SITE_URL + '/dados/' + mes + '.json?t=' + Date.now(), { muteHttpExceptions: true });
  if (r.getResponseCode() === 404) return null;
  if (r.getResponseCode() !== 200) throw new Error('HTTP ' + r.getResponseCode());
  var d = JSON.parse(r.getContentText()), g = { mesCurto: d.mes_curto || mes, itens: {} };
  d.itens.forEach(function (it) {
    var rot = it.tipo === 'post' ? 'Post ' + ('0' + it.numero).slice(-2) : it.tipo === 'campanha' ? 'Campanha' : 'Stories ' + (it.data_texto || it.numero);
    g.itens[it.id] = { rotulo: rot, titulo: String(it.titulo || '').slice(0, 200), formato: it.formato };
  });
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
/* Evita que um texto começando com = + - @ vire fórmula na planilha */
function seguro(s) { s = String(s); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; }
function desfazer(s) { s = String(s == null ? '' : s); return s; }
function chaveStatus(l) { for (var k in STATUS) if (STATUS[k] === l) return k; return ''; }
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

/* ============ Teste manual (rode no editor para checar e-mail e planilha) ============ */
function testeEnvio() {
  var r = doPost({ postData: { contents: JSON.stringify({ acao: 'resposta', uid: 'teste' + Date.now(), mes: '2026-12', id: '2026-12-p04', status: 'alteracao', itens: ['Legenda'], comentario: 'TESTE — pode apagar', nome: 'Teste Débora' }) } });
  Logger.log(r.getContent());
}
