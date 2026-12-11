/* CONECTOR DA PLANILHA
   O HTML da grade foi feito para salvar respostas com claude.use('db').
   Este arquivo oferece exatamente essa mesma função, só que gravando na Planilha Google
   (via Apps Script). Assim o HTML do mês entra no site sem nenhuma mudança de visual.

   Uso no HTML, antes do script principal:
   <script src="../assets/config.js"></script>
   <script src="../assets/conector.js" data-mes="2026-12"></script>
*/
(function () {
  'use strict';
  var CFG = window.APROV_CONFIG || {};
  var API = (CFG.API_URL || '').trim();
  var MES = (document.currentScript && document.currentScript.dataset.mes) || '';
  if (!API || !MES) return; // sem planilha configurada: o HTML segue no modo "guardado neste aparelho"

  var KQ = 'aprov:' + MES + ':fila';
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function comTempo(pr, ms) {
    return new Promise(function (ok, nao) {
      var t = setTimeout(function () { nao(new Error('tempo esgotado')); }, ms);
      pr.then(function (v) { clearTimeout(t); ok(v); }, function (e) { clearTimeout(t); nao(e); });
    });
  }

  var fila = lsGet(KQ, []) || [];
  var recusados = {};
  var subs = [];
  var drenando = null, retry = null;

  function aviso() {
    var b = document.getElementById('aprov-fila');
    if (!fila.length) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('div'); b.id = 'aprov-fila'; b.setAttribute('role', 'status');
      b.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:99;max-width:560px;margin:0 auto;background:#1C1613;color:#F3EADD;border:1px solid #E2A04A;border-radius:14px;padding:12px 14px;font:14px/1.45 Inter,Arial,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.3)';
      document.body.appendChild(b);
    }
    b.textContent = 'Enviando para a planilha… ' + (fila.length === 1 ? 'Sua resposta ficou guardada' : 'Suas ' + fila.length + ' respostas ficaram guardadas') +
      ' neste aparelho e vai' + (fila.length === 1 ? '' : 'm') + ' ser enviada' + (fila.length === 1 ? '' : 's') + ' sozinha' + (fila.length === 1 ? '' : 's') + '. Pode continuar respondendo.';
  }
  function msg(p, texto, depois) {
    var el = document.getElementById((p.colecao === 'pareceres' ? 's-' : 'rs-') + p.id);
    if (!el) return;
    if (depois) setTimeout(function () { el.textContent = texto; }, 0); else el.textContent = texto;
  }
  function espera(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function norm(x) { return String(x == null ? '' : x).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, 2000); }

  /* LEITURA: pergunta à planilha por <script> (JSONP), que nenhum bloqueio de navegador impede.
     Se a planilha ainda estiver com o código antigo, usa o modo antigo (fetch). */
  var jsonpOk = null;
  function jsonp(params, ms) {
    return new Promise(function (ok, nao) {
      var cb = '__aprov_' + uid(), sc = document.createElement('script'), t;
      function fim() { clearTimeout(t); try { delete window[cb]; } catch (e) { window[cb] = undefined; } if (sc.parentNode) sc.parentNode.removeChild(sc); }
      t = setTimeout(function () { fim(); nao(new Error('tempo esgotado')); }, ms || 25000);
      window[cb] = function (d) { fim(); ok(d); };
      sc.onerror = function () { fim(); nao(new Error('rede')); };
      var q = Object.keys(params).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); }).join('&');
      sc.src = API + '?' + q + '&callback=' + cb + '&t=' + Date.now();
      document.head.appendChild(sc);
    });
  }
  function getJson(params) {
    var q = Object.keys(params).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); }).join('&');
    return comTempo(fetch(API + '?' + q).then(function (r) { return r.json(); }), 25000);
  }
  function chamar(params) {
    if (jsonpOk === false) return getJson(params);
    return jsonp(params).then(function (d) { jsonpOk = true; return d; }, function (e) {
      if (jsonpOk) throw e;           // a planilha nova já respondeu antes: é problema de rede, não de versão
      return getJson(params).then(function (d) { jsonpOk = false; return d; });
    });
  }

  /* ENVIO: sendBeacon é entregue pelo próprio navegador, mesmo se a página for fechada,
     e não depende de receber resposta (é aí que os navegadores de celular bloqueavam). */
  function enviar(p) {
    var corpo = JSON.stringify(p), foi = false;
    try { if (navigator.sendBeacon) foi = navigator.sendBeacon(API, new Blob([corpo], { type: 'text/plain;charset=utf-8' })); } catch (e) { foi = false; }
    if (!foi) {
      try { fetch(API, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: corpo }).catch(function () {}); } catch (e) {}
    }
  }
  /* CONFIRMAÇÃO: a planilha diz se recebeu aquele envio (pelo código único dele). */
  function confirma(p) {
    return chamar({ acao: 'uids', lista: p.uid }).then(function (r) {
      if (r && r.ok && r.erros && r.erros[p.uid]) return { ok: false, erro: r.erros[p.uid] };
      if (r && r.ok && r.feitos) return r.feitos.indexOf(p.uid) >= 0 ? { ok: true } : null;
      // código antigo na planilha: confere pelo conteúdo
      return ler(p.colecao).then(function (x) {
        var d = x && x.ok && (x.docs || {})[p.id];
        if (!d) return null;
        var igual = p.colecao === 'pareceres' ? (d.status || '') === (p.dados.status || '') && norm(d.comentario) === norm(p.dados.comentario) : norm(d.texto) === norm(p.dados.texto);
        return igual ? { ok: true } : null;
      });
    }).catch(function () { return null; });
  }
  /* Envio pelo mesmo caminho das leituras (<script>), que funciona mesmo quando o navegador barra envios. */
  function enviarPorLeitura(p) {
    return jsonp({ acao: 'set', payload: JSON.stringify(p) }, 40000).then(function (r) {
      // 'pedido inválido' = código do Google desatualizado: não descarta, tenta pelos outros caminhos
      return r && typeof r === 'object' && ('ok' in r) && (r.ok || (!r.temporario && r.erro !== 'pedido inválido')) ? r : null;
    }, function () { return null; });
  }
  async function tentar(p) {
    enviar(p);
    var esperas = [1500, 2500, 3000, 4000, 6000, 8000, 10000, 15000];
    for (var i = 0; i < esperas.length; i++) {
      await espera(esperas[i]);
      var r = await confirma(p);
      if (r) return r;
      if (i === 0 || i === 4) { r = await enviarPorLeitura(p); if (r) return r; }
      if (i === 3) enviar(p); // reenvia (a planilha ignora repetidos)
    }
    throw new Error('sem confirmação');
  }
  function agendar() { clearTimeout(retry); retry = setTimeout(drenar, 20000); }
  function drenar() {
    if (drenando) return drenando;
    drenando = (async function () {
      var enviouAlgo = false;
      while (fila.length) {
        var p = fila[0], r;
        try { r = await tentar(p); } catch (e) { aviso(); agendar(); break; }
        fila.shift(); lsSet(KQ, fila);
        if (r && r.ok) { enviouAlgo = true; if (p.atrasado) msg(p, 'Salvo. A Débora já recebeu.'); }
        else { recusados[p.uid] = (r && r.erro) || 'erro'; console.warn('Resposta recusada pela planilha:', recusados[p.uid]); }
      }
      aviso();
      drenando = null;
      if (enviouAlgo) recarregar();
    })();
    return drenando;
  }

  function ler(colecao) { return chamar({ acao: 'ler', mes: MES, colecao: colecao }); }
  /* Respostas que o HTML guardou no aparelho (quando não salvou online) e que a planilha ainda não tem:
     são reenviadas sozinhas na primeira leitura. */
  var LOCAL = { pareceres: 'voare-A', respostas2: 'voare-R' }, recuperado = {};
  function recuperar(colecao, docs) {
    if (recuperado[colecao] || !LOCAL[colecao]) return;
    recuperado[colecao] = true;
    var loc = lsGet(LOCAL[colecao], {}) || {}, n = 0;
    Object.keys(loc).forEach(function (id) {
      var a = loc[id], d = docs[id];
      if (!a || typeof a !== 'object') return;
      var vazio = colecao === 'pareceres' ? !a.status && !norm(a.comentario) : !norm(a.texto);
      if (vazio && !d) return;
      var igual = d && (colecao === 'pareceres' ? (d.status || '') === (a.status || '') && norm(d.comentario) === norm(a.comentario) : norm(d.texto) === norm(a.texto));
      if (igual || (d && +d.em > +a.em)) return;
      if (fila.some(function (x) { return x.colecao === colecao && x.id === id; })) return;
      fila.push({ acao: 'set', uid: uid(), mes: MES, colecao: colecao, id: id, dados: a, atrasado: true }); n++;
    });
    if (n) { lsSet(KQ, fila); setTimeout(drenar, 300); }
  }
  function entregar(s) {
    return ler(s.colecao).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erro) || 'falha');
      var docs = r.docs || {};
      recuperar(s.colecao, docs);
      // respostas ainda na fila deste aparelho têm prioridade sobre a planilha
      fila.forEach(function (p) { if (p.colecao === s.colecao) docs[p.id] = p.dados; });
      s.cb({ docs: Object.keys(docs).map(function (id) { return { id: id, data: function () { return docs[id]; } }; }) });
    }).catch(function (e) { if (s.err) s.err(e); });
  }
  function recarregar() { subs.forEach(entregar); }

  var db = {
    doc: function (caminho) {
      var partes = String(caminho).split('/');
      return {
        set: function (dados) {
          var p = { acao: 'set', uid: uid(), mes: MES, colecao: partes[0], id: partes[1], dados: dados };
          fila.push(p); lsSet(KQ, fila);
          msg(p, 'Enviando…');
          return drenar().then(function () {
            if (recusados[p.uid]) {
              msg(p, 'Não salvou (' + recusados[p.uid] + '). Toque de novo e, se repetir, avise a Débora pelo WhatsApp.', true);
              throw new Error(recusados[p.uid]);
            }
            var pend = fila.filter(function (x) { return x.uid === p.uid; })[0];
            if (pend) {
              pend.atrasado = true; lsSet(KQ, fila);
              msg(p, 'Sua resposta ficou guardada neste aparelho e está sendo enviada. Pode continuar; não precisa salvar de novo.', true);
              throw new Error('sem conexão');
            }
            msg(p, 'Salvo. A Débora já recebeu.', true);
          });
        }
      };
    },
    collection: function (colecao) {
      return {
        onSnapshot: function (cb, err) {
          var s = { colecao: colecao, cb: cb, err: err }; subs.push(s); entregar(s);
          return function () { subs = subs.filter(function (x) { return x !== s; }); };
        }
      };
    }
  };

  window.claude = window.claude || {};
  window.claude.use = function (nome) { return Promise.resolve(nome === 'db' ? db : null); };

  window.addEventListener('online', drenar);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { drenar(); recarregar(); } });
  setInterval(function () { if (document.visibilityState === 'visible') recarregar(); }, 60000);
  if (fila.length) setTimeout(drenar, 1500);
})();
