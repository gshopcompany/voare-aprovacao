/* Site de aprovação da grade editorial.
   Lê dados/AAAA-MM.json, mostra os itens e envia cada resposta na hora para o Google Apps Script. */
(function () {
  'use strict';
  var CFG = window.APROV_CONFIG || {};
  var MES = document.body.dataset.mes;
  var API = (CFG.API_URL || '').trim();
  var TESTE = !API;
  var K = { nome: 'aprov:nome', fila: 'aprov:' + MES + ':fila', cache: 'aprov:' + MES + ':status', teste: 'aprov:' + MES + ':teste' };
  var STATUS = {
    aprovado: { l: 'Aprovado', e: '✅', b: 'Aprovar' },
    ajustes: { l: 'Aprovado com ajustes', e: '✏️', b: 'Aprovar com pequenos ajustes' },
    alteracao: { l: 'Pedir alteração', e: '🔁', b: 'Pedir alteração' }
  };
  var MUDAR = ['Arte', 'Legenda', 'Roteiro', 'Capa', 'Data', 'Outro'];
  var RESP = CFG.RESPONSAVEL || 'Débora';

  var D = null, ITENS = {}, estado = {}, editando = {}, fila = [], nome = '';
  var fStatus = '', fFmt = '', processando = false, retry = null;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var ls = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function dataCurta(iso) { var p = iso.split('-'); return p[2] + '/' + p[1]; }
  function quando(t) {
    var d = new Date(t); if (isNaN(d)) return '';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  function rotulo(it) {
    if (it.tipo === 'post') return 'Post ' + pad(it.numero);
    if (it.tipo === 'campanha') return 'Campanha especial';
    return 'Stories';
  }
  var toastT;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 3800);
  }
  function aviso(tipo, msg) {
    var a = $('aviso');
    if (!msg) { a.className = 'aviso'; a.textContent = ''; if (TESTE) aviso('teste', 'Modo de teste: o site ainda não está ligado à planilha, então as respostas ficam só neste aparelho.'); return; }
    a.className = 'aviso on ' + tipo; a.textContent = msg;
  }

  /* ---------------- Quem responde ---------------- */
  function montarQuem() {
    var pessoas = CFG.PESSOAS || [];
    nome = ls.get(K.nome, '') || '';
    var outra = nome && pessoas.indexOf(nome) < 0;
    $('chips').innerHTML = pessoas.concat(['Outra pessoa']).map(function (p) {
      var on = p === 'Outra pessoa' ? outra : p === nome;
      return '<button type="button" class="chip" data-p="' + esc(p) + '" aria-pressed="' + on + '">' + esc(p) + '</button>';
    }).join('');
    $('outro').classList.toggle('on', !!outra);
    if (outra) $('outroNome').value = nome;
    mostrarQuem();
    $('chips').addEventListener('click', function (ev) {
      var b = ev.target.closest('.chip'); if (!b) return;
      $('chips').querySelectorAll('.chip').forEach(function (c) { c.setAttribute('aria-pressed', c === b); });
      if (b.dataset.p === 'Outra pessoa') {
        $('outro').classList.add('on'); nome = $('outroNome').value.trim(); $('outroNome').focus();
      } else { $('outro').classList.remove('on'); nome = b.dataset.p; }
      ls.set(K.nome, nome); mostrarQuem();
    });
    $('outroNome').addEventListener('input', function () { nome = this.value.trim().slice(0, 60); ls.set(K.nome, nome); mostrarQuem(); });
  }
  function mostrarQuem() {
    var ok = $('quemOk');
    if (nome) { ok.hidden = false; ok.textContent = 'Respondendo como ' + nome + '. Fica salvo neste aparelho.'; }
    else ok.hidden = true;
  }
  function pedirNome() {
    toast('Antes, toca no seu nome lá em cima 👆');
    $('quem').scrollIntoView({ behavior: 'smooth', block: 'center' });
    $('quem').animate && $('quem').animate([{ boxShadow: '0 0 0 0 #E2A04A' }, { boxShadow: '0 0 0 6px #E2A04A' }, { boxShadow: '0 0 0 0 #E2A04A' }], { duration: 1200, iterations: 2 });
  }

  /* ---------------- Cards ---------------- */
  function linhaQuando(it) {
    if (it.tipo === 'post') {
      if (it.data) return esc(it.dia_semana + ', ' + dataCurta(it.data) + (it.horario ? ' · ' + it.horario : ''));
      return esc(it.horario || it.data_texto);
    }
    return esc(it.data_texto || '');
  }
  function metaGrid(it) {
    var campos = [['Modalidade', it.modalidade], ['Objetivo', it.objetivo], ['Etapa da jornada', it.etapa_jornada], ['Responsável', it.responsavel]];
    var h = campos.filter(function (c) { return c[1]; }).map(function (c) { return '<div><dt>' + c[0] + '</dt><dd>' + esc(c[1]) + '</dd></div>'; }).join('');
    return h ? '<dl class="meta">' + h + '</dl>' : '';
  }
  function slides(lista, comoImg) {
    var h = '<div class="slides" tabindex="0">' + lista.map(function (x, i) {
      if (comoImg) return '<div class="slide img"><img src="../' + esc(x) + '" alt="Arte ' + (i + 1) + '" loading="lazy"></div>';
      var m = /^([A-ZÇÃÉÍÓÚÂÊÔ ]{3,}) — ([\s\S]*)$/.exec(x);
      var sn = m ? m[1] : 'CARD ' + (i + 1);
      var tx = m ? m[2] : x;
      if (!m && i === 0) sn = 'CARD 1';
      return '<div class="slide"><span class="sn">' + esc(sn) + (lista.length > 1 ? ' · ' + (i + 1) + '/' + lista.length : '') + '</span><p>' + esc(tx) + '</p></div>';
    }).join('') + '</div>';
    if (lista.length > 1) h += '<div class="dots" aria-hidden="true">' + lista.map(function (_, i) { return '<i' + (i ? '' : ' class="on"') + '></i>'; }).join('') + '</div>';
    return h;
  }
  function roteiro(lista) {
    return '<ol class="roteiro">' + lista.map(function (x) {
      var i = x.indexOf(' | ');
      if (i > 0 && i < 40) return '<li><span class="t">' + esc(x.slice(0, i)) + '</span><br>' + esc(x.slice(i + 3)) + '</li>';
      return '<li>' + esc(x) + '</li>';
    }).join('') + '</ol>';
  }
  function legenda(it) {
    if (!it.legenda) return '';
    var longa = it.legenda.length > 380;
    return '<div class="bloco"><h4>Legenda</h4><div class="legenda' + (longa ? ' curta' : '') + '">' + esc(it.legenda) + '</div>' +
      (longa ? '<button type="button" class="mais" data-acao="mais" aria-expanded="false">Ver legenda completa</button>' : '') + '</div>';
  }
  function detalhes(it) {
    var c = [['Função estratégica', it.funcao], ['Direção para arte e gravação', it.direcao_visual],
      ['Ganchos alternativos', (it.ganchos_alternativos || []).length ? it.ganchos_alternativos : ''],
      ['SEO local', it.seo], ['Resposta sugerida para direct/WhatsApp', it.resposta_dm],
      ['Pilar, funil e público', it.meta], ['Observações', it.observacoes]].filter(function (x) { return x[1]; });
    if (!c.length) return '';
    return '<details class="det"><summary>Mais detalhes da pauta</summary><dl>' + c.map(function (x) {
      var v = Array.isArray(x[1]) ? '<ul>' + x[1].map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + '</ul>' : esc(x[1]);
      return '<dt>' + x[0] + '</dt><dd>' + v + '</dd>';
    }).join('') + '</dl></details>';
  }
  function corpo(it) {
    var h = '';
    if (it.tipo === 'post') {
      h += metaGrid(it);
      if (it.imagens && it.imagens.length) h += '<div class="bloco"><h4>Arte</h4>' + slides(it.imagens, true) + '</div>';
      if (it.video_url) h += '<p><a class="mais" href="' + esc(it.video_url) + '" target="_blank" rel="noopener">Assistir ao vídeo ↗</a></p>';
      if (it.texto_arte && it.texto_arte.length) {
        var car = it.texto_arte.length > 1;
        h += '<div class="bloco"><h4>' + (car ? 'Texto da arte, card a card' : 'Texto da arte') + '</h4>' +
          (car ? '<p class="dica">Deslize para o lado para ver todos os cards 👉</p>' : '') + slides(it.texto_arte) + '</div>';
      }
      if (it.roteiro && it.roteiro.length) h += '<div class="bloco"><h4>Roteiro</h4>' + roteiro(it.roteiro) + '</div>';
      h += legenda(it);
      if (it.cta) h += '<div class="bloco"><h4>CTA</h4><span class="cta">' + esc(it.cta) + '</span></div>';
      h += detalhes(it);
    } else if (it.tipo === 'campanha') {
      if (it.resumo) h += '<p>' + esc(it.resumo) + '</p>';
      h += (it.blocos || []).map(function (b) {
        return '<div class="camp-b"><b>' + esc(b.titulo) + '</b>' + b.linhas.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div>';
      }).join('');
    } else if (it.tipo === 'stories') {
      h += '<p class="dica" style="font-size:14px;color:var(--suave)">Toque em cada dia para ver as telas.</p>';
      h += (it.dias || []).map(function (d) {
        return '<details class="dia"><summary><span class="d">' + esc(d.dia_semana) + '<br>' + dataCurta(d.data) + '</span><span>' + esc(d.titulo) + '</span></summary><div class="corpo">' +
          (d.funcao ? '<p class="func">' + esc(d.funcao) + '</p>' : '') +
          d.telas.map(function (t, i) {
            return '<div class="tela"><b>Tela ' + (i + 1) + ' · ' + esc(t.tipo) + '</b>' + esc(t.texto) + (t.sticker ? '<br><span class="st">' + esc(t.sticker) + '</span>' : '') + '</div>';
          }).join('') + '</div></details>';
      }).join('');
    }
    return h;
  }
  function card(it) {
    return '<article class="card" id="c-' + esc(it.id) + '" data-id="' + esc(it.id) + '" data-fmt="' + esc(it.formato) + '">' +
      '<div class="c-topo"><span class="num">' + esc(rotulo(it)) + '</span><span class="tag">' + esc(it.formato) + '</span><span class="pill" data-pill></span></div>' +
      '<p class="quando">' + linhaQuando(it) + '</p><h3>' + esc(it.titulo) + '</h3>' + corpo(it) +
      '<div class="resp" data-resp></div></article>';
  }

  /* ---------------- Área de resposta ---------------- */
  function renderResp(id) {
    var el = document.getElementById('c-' + id); if (!el) return;
    var e = estado[id], ed = editando[id], box = el.querySelector('[data-resp]'), pill = el.querySelector('[data-pill]');
    el.dataset.status = e ? e.status : '';
    pill.className = 'pill' + (e ? ' ' + e.status : '');
    pill.textContent = e ? STATUS[e.status].l : 'Pendente';
    if (e && !ed) {
      box.innerHTML = '<div class="feito ' + e.status + '"><div class="st">' + STATUS[e.status].e + ' ' + STATUS[e.status].l + '</div>' +
        (e.itens && e.itens.length ? '<p><b>O que mudar:</b> ' + esc(e.itens.join(', ')) + '</p>' : '') +
        (e.comentario ? '<p>“' + esc(e.comentario) + '”</p>' : '') +
        '<p class="por">por ' + esc(e.nome || 'sem nome') + (e.em ? ' · ' + quando(e.em) : '') + '</p>' +
        (e.pendente ? '<p class="sync">⏳ Guardada neste aparelho, enviando assim que a internet ajudar…</p>' : '') +
        '<button type="button" class="btn" data-acao="mudar">Mudar minha resposta</button></div>';
      return;
    }
    var st = ed && ed.st;
    var h = '<p class="pergunta">E aí, como fica esse?</p><div class="botoes">' +
      ['aprovado', 'ajustes', 'alteracao'].map(function (k) {
        return '<button type="button" class="bt ' + k + '" data-acao="status" data-st="' + k + '" aria-pressed="' + (st === k) + '">' + STATUS[k].e + ' ' + STATUS[k].b + '</button>';
      }).join('') + '</div>';
    if (st === 'ajustes' || st === 'alteracao') {
      var tx = ed.txt || '', its = ed.itens || [];
      h += '<div class="form"><p class="lb">Conta pra gente o que mudar 👇</p><div class="checks">' +
        MUDAR.map(function (m) { return '<label><input type="checkbox" value="' + m + '"' + (its.indexOf(m) >= 0 ? ' checked' : '') + '> ' + m + '</label>'; }).join('') +
        '</div><label class="sr" for="t-' + esc(id) + '">Comentário</label><textarea id="t-' + esc(id) + '" maxlength="2000" placeholder="' + (st === 'ajustes' ? 'Qual ajuste? Ex.: trocar uma palavra da legenda…' : 'O que precisa mudar? Pode explicar do seu jeito.') + '">' + esc(tx) + '</textarea>' +
        '<p class="cont"><span data-cont>' + tx.length + '</span>/2000</p><p class="erro" data-erro>Escreve rapidinho o que mudar. Esse campo é obrigatório 🙂</p>' +
        '<div class="acoes"><button type="button" class="btn pri" data-acao="enviar">Enviar resposta</button>' +
        (e ? '<button type="button" class="btn sec" data-acao="cancelar">Cancelar</button>' : '') + '</div></div>';
    } else if (e) {
      h += '<div class="acoes" style="margin-top:10px"><button type="button" class="btn sec" data-acao="cancelar">Manter a resposta anterior</button></div>';
    }
    box.innerHTML = h;
  }

  function enviarResposta(id, st, itens, coment) {
    var p = { acao: 'resposta', uid: uid(), mes: MES, id: id, status: st, itens: itens, comentario: coment, nome: nome, em: new Date().toISOString() };
    estado[id] = { status: st, itens: itens, comentario: coment, nome: nome, em: p.em, pendente: true, uid: p.uid };
    delete editando[id];
    fila.push(p); ls.set(K.fila, fila); salvarCache();
    renderResp(id); progresso(); filtrar();
    processar();
  }

  function onClick(ev) {
    var b = ev.target.closest('[data-acao]'); if (!b) return;
    var cardEl = b.closest('.card'); var id = cardEl && cardEl.dataset.id; var acao = b.dataset.acao;
    if (acao === 'mais') {
      var lg = b.previousElementSibling, ab = lg.classList.toggle('curta');
      b.textContent = ab ? 'Ver legenda completa' : 'Ver menos'; b.setAttribute('aria-expanded', String(!ab)); return;
    }
    if (acao === 'status') {
      if (!nome) { pedirNome(); return; }
      var st = b.dataset.st;
      if (st === 'aprovado') { enviarResposta(id, 'aprovado', [], ''); return; }
      var prev = editando[id] || {}, e = estado[id] || {};
      editando[id] = { st: st, itens: prev.itens || e.itens || [], txt: prev.txt != null ? prev.txt : (e.comentario || '') };
      renderResp(id);
      var ta = cardEl.querySelector('textarea'); if (ta) ta.focus({ preventScroll: true });
      cardEl.querySelector('.form').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    if (acao === 'enviar') {
      if (!nome) { pedirNome(); return; }
      var ed = editando[id]; var txt = (ed.txt || '').trim();
      if (txt.length < 3) { var er = cardEl.querySelector('[data-erro]'); er.classList.add('on'); cardEl.querySelector('textarea').focus(); return; }
      enviarResposta(id, ed.st, ed.itens.slice(), txt.slice(0, 2000)); return;
    }
    if (acao === 'cancelar') { delete editando[id]; renderResp(id); return; }
    if (acao === 'mudar') { var e2 = estado[id]; editando[id] = { st: null, itens: (e2.itens || []).slice(), txt: e2.comentario || '' }; renderResp(id); return; }
  }
  function onInput(ev) {
    var cardEl = ev.target.closest('.card'); if (!cardEl) return;
    var id = cardEl.dataset.id, ed = editando[id]; if (!ed) return;
    if (ev.target.tagName === 'TEXTAREA') {
      ed.txt = ev.target.value; cardEl.querySelector('[data-cont]').textContent = ed.txt.length;
      if (ed.txt.trim().length >= 3) cardEl.querySelector('[data-erro]').classList.remove('on');
    } else if (ev.target.type === 'checkbox') {
      ed.itens = Array.prototype.map.call(cardEl.querySelectorAll('.checks input:checked'), function (c) { return c.value; });
    }
  }

  /* ---------------- Comunicação com a planilha ---------------- */
  function comTempo(promise, ms) {
    return new Promise(function (ok, nao) { var t = setTimeout(function () { nao(new Error('tempo')); }, ms); promise.then(function (v) { clearTimeout(t); ok(v); }, function (e) { clearTimeout(t); nao(e); }); });
  }
  function apiPost(p) {
    if (TESTE) {
      var db = ls.get(K.teste, { status: {}, geral: [] });
      if (p.acao === 'resposta') db.status[p.id] = { status: p.status, itens: p.itens, comentario: p.comentario, nome: p.nome, em: p.em };
      else db.geral.push(p);
      ls.set(K.teste, db);
      return new Promise(function (ok) { setTimeout(function () { ok({ ok: true }); }, 250); });
    }
    return comTempo(fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(p) }).then(function (r) { return r.json(); }), 25000);
  }
  function apiStatus() {
    if (TESTE) return Promise.resolve({ ok: true, status: ls.get(K.teste, { status: {} }).status });
    return comTempo(fetch(API + '?acao=status&mes=' + encodeURIComponent(MES)).then(function (r) { return r.json(); }), 20000);
  }
  function agendar() { clearTimeout(retry); retry = setTimeout(processar, 15000); }
  function processar() {
    if (processando || !fila.length) return;
    processando = true;
    var p = fila[0];
    apiPost(p).then(function (r) {
      if (r && r.ok) {
        fila.shift(); ls.set(K.fila, fila);
        if (p.acao === 'resposta') {
          if (estado[p.id] && estado[p.id].uid === p.uid) { estado[p.id].pendente = false; salvarCache(); renderResp(p.id); }
          toast(TESTE ? 'Resposta salva (modo de teste).' : 'Prontinho, resposta salva! A ' + RESP + ' já foi avisada.');
        } else { $('geralOk').classList.add('on'); toast('Comentário enviado. Valeu!'); }
        aviso('', '');
      } else if (r && r.temporario) {
        aviso('off', 'A planilha não respondeu agora. Suas respostas estão guardadas neste aparelho e vão ser enviadas sozinhas em instantes.');
        agendar();
      } else {
        fila.shift(); ls.set(K.fila, fila);
        var it = ITENS[p.id];
        aviso('erro', 'Não consegui salvar ' + (it ? rotulo(it) : 'o comentário') + ': ' + ((r && r.erro) || 'erro desconhecido') + '. Tenta de novo, por favor. Se continuar, avisa a ' + RESP + ' pelo WhatsApp.');
        if (p.acao === 'resposta' && estado[p.id] && estado[p.id].uid === p.uid) { delete estado[p.id]; salvarCache(); renderResp(p.id); progresso(); carregarStatus(); }
      }
    }, function () {
      aviso('off', 'Parece que a internet caiu. Fica tranquila: suas respostas ficaram guardadas neste aparelho e vão ser enviadas sozinhas quando a conexão voltar. Só não limpe os dados do navegador.');
      agendar();
    }).then(function () {
      processando = false;
      if (fila.length && !retry_pendente()) processar();
    });
  }
  function retry_pendente() { return $('aviso').classList.contains('off'); }
  function salvarCache() {
    var c = {}; Object.keys(estado).forEach(function (k) { c[k] = estado[k]; }); ls.set(K.cache, c);
  }
  function aplicarFila() {
    fila.forEach(function (p) {
      if (p.acao === 'resposta') estado[p.id] = { status: p.status, itens: p.itens, comentario: p.comentario, nome: p.nome, em: p.em, pendente: true, uid: p.uid };
    });
  }
  function carregarStatus() {
    return apiStatus().then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erro) || 'falha');
      estado = {};
      Object.keys(r.status || {}).forEach(function (k) { if (ITENS[k] && STATUS[r.status[k].status]) estado[k] = r.status[k]; });
      aplicarFila(); salvarCache();
    }).catch(function () {
      estado = ls.get(K.cache, {}) || {}; aplicarFila();
      aviso('off', 'Não consegui buscar as respostas salvas agora. Estou mostrando o que ficou guardado neste aparelho.');
    }).then(function () {
      Object.keys(ITENS).forEach(function (id) { if (!editando[id]) renderResp(id); });
      progresso(); filtrar();
    });
  }

  /* ---------------- Progresso e filtros ---------------- */
  function progresso() {
    var total = D.itens.length, n = D.itens.filter(function (it) { return estado[it.id]; }).length;
    $('progTxt').innerHTML = '<b>' + n + ' de ' + total + '</b> itens revisados';
    $('progPct').textContent = Math.round(n / total * 100) + '%';
    $('progFill').style.width = (n / total * 100) + '%';
    $('progBar').setAttribute('aria-valuenow', n); $('progBar').setAttribute('aria-valuemax', total);
    $('fim').classList.toggle('on', n === total);
  }
  function montarFiltros() {
    var fmts = [];
    D.itens.forEach(function (it) { if (fmts.indexOf(it.formato) < 0) fmts.push(it.formato); });
    var ordem = ['Reels', 'Carrossel', 'Post estático', 'Stories', 'Campanha'];
    fmts.sort(function (a, b) { return ordem.indexOf(a) - ordem.indexOf(b); });
    var S = [['', 'Todos'], ['pend', 'Pendentes'], ['aprovado', 'Aprovados'], ['mudar', 'Com alteração']];
    $('filtros').innerHTML = S.map(function (s) { return '<button type="button" data-fs="' + s[0] + '" aria-pressed="' + (s[0] === '') + '">' + s[1] + '</button>'; }).join('') +
      '<span class="sep"></span><button type="button" data-ff="" aria-pressed="true">Todos os formatos</button>' +
      fmts.map(function (f) { return '<button type="button" data-ff="' + esc(f) + '" aria-pressed="false">' + esc(f) + '</button>'; }).join('');
    $('filtros').addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      if ('fs' in b.dataset) { fStatus = b.dataset.fs; $('filtros').querySelectorAll('[data-fs]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }
      else { fFmt = b.dataset.ff; $('filtros').querySelectorAll('[data-ff]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }
      filtrar();
      var y = $('lista').getBoundingClientRect().top + scrollY - 150; if (scrollY > y) scrollTo({ top: y });
    });
  }
  function filtrar() {
    var vis = 0;
    document.querySelectorAll('.card').forEach(function (c) {
      var e = estado[c.dataset.id], s = e ? e.status : '';
      var ok = (!fFmt || c.dataset.fmt === fFmt) &&
        (!fStatus || (fStatus === 'pend' && !s) || (fStatus === 'aprovado' && s === 'aprovado') || (fStatus === 'mudar' && (s === 'ajustes' || s === 'alteracao')));
      c.hidden = !ok; if (ok) vis++;
    });
    document.querySelectorAll('.secao').forEach(function (s) { s.hidden = !s.querySelector('.card:not([hidden])'); });
    $('vazio').classList.toggle('on', !vis);
  }

  /* ---------------- Comentário geral ---------------- */
  function montarGeral() {
    $('geralBtn').addEventListener('click', function () {
      if (!nome) { pedirNome(); return; }
      var t = $('geralTxt').value.trim();
      if (t.length < 2) { $('geralTxt').focus(); toast('Escreve seu comentário antes de enviar 🙂'); return; }
      fila.push({ acao: 'geral', uid: uid(), mes: MES, comentario: t.slice(0, 2000), nome: nome, em: new Date().toISOString() });
      ls.set(K.fila, fila); $('geralTxt').value = ''; $('geralOk').classList.remove('on');
      processar();
    });
  }

  /* ---------------- Início ---------------- */
  function marca() {
    $('marca').innerHTML = CFG.LOGO ? '<img src="../' + esc(CFG.LOGO) + '" alt="' + esc(CFG.MARCA) + '">' :
      '<span class="wm">' + esc(CFG.MARCA || '') + '</span><small>' + esc(CFG.MARCA_SUB || '') + '</small>';
    document.querySelectorAll('.resp-nome').forEach(function (s) { s.textContent = RESP; });
  }
  function iniciar() {
    marca(); montarQuem(); montarGeral();
    fila = ls.get(K.fila, []) || [];
    fetch('../dados/' + MES + '.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
      D = d; d.itens.forEach(function (it) { ITENS[it.id] = it; });
      document.title = (CFG.MARCA || '') + ' · ' + d.titulo;
      var m = /^(.*? de )(.*)$/.exec(d.titulo);
      $('titulo').innerHTML = m ? esc(m[1]) + '<em>' + esc(m[2]) + '</em>' : esc(d.titulo);
      if (d.prazo) { $('prazo').hidden = false; $('prazo').innerHTML = '⏳ Prazo para aprovar: <b>' + esc(d.prazo) + '</b>'; }
      var grupos = [['post', 'Feed', 'Pautas em ordem de publicação.'], ['campanha', 'Campanha especial', 'A sequência completa da campanha, para aprovar de uma vez.'], ['stories', 'Stories', 'Roteiro diário, separado por semana.']];
      $('lista').innerHTML = grupos.map(function (g) {
        var its = d.itens.filter(function (it) { return it.tipo === g[0]; });
        if (!its.length) return '';
        return '<section class="secao"><h2>' + g[1] + '</h2><p class="sub">' + its.length + (its.length > 1 ? ' itens · ' : ' item · ') + g[2] + '</p>' + its.map(card).join('') + '</section>';
      }).join('');
      $('lista').addEventListener('click', onClick);
      $('lista').addEventListener('input', onInput);
      $('lista').addEventListener('change', onInput);
      document.querySelectorAll('.slides').forEach(function (s) {
        var dots = s.nextElementSibling; if (!dots || !dots.classList.contains('dots')) return;
        s.addEventListener('scroll', function () {
          var w = s.firstElementChild.getBoundingClientRect().width + 10, i = Math.round(s.scrollLeft / w);
          Array.prototype.forEach.call(dots.children, function (d, k) { d.classList.toggle('on', k === i); });
        }, { passive: true });
      });
      montarFiltros(); aviso('', '');
      Object.keys(ITENS).forEach(renderResp); progresso();
      return carregarStatus();
    }).then(function () { processar(); }).catch(function () {
      $('titulo').textContent = 'Não consegui abrir a grade';
      aviso('erro', 'Recarregue a página. Se continuar, avise a ' + RESP + '.');
    });
    window.addEventListener('online', function () { aviso('', ''); processar(); });
  }
  iniciar();
})();
