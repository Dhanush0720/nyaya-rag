// Nyaya RAG — Single-page application v3.0
// All text is inserted with textContent (never innerHTML), so
// document text and model output cannot inject markup.
(function () {
  'use strict';
  var root = document.getElementById('app');
  var LABEL = {}; window.LANGS.forEach(function (l) { LABEL[l[0]] = l[1]; });
  var DOC_LANGS = ['en', 'hi', 'mr', 'te', 'ta', 'kn', 'ml', 'bn', 'gu', 'pa', 'or'];
  var EXTRA = { gu: 'ગુજરાતી', pa: 'ਪੰਜਾਬੀ', or: 'ଓଡ଼ିଆ' };
  Object.keys(EXTRA).forEach(function (k) { LABEL[k] = EXTRA[k]; });

  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var S = { lang: store.get('lang') || 'en', token: store.get('token'), user: null, config: null, authMode: 'signin', resetEmail: '', resendAt: 0, notice: '' };
  if (!window.I18N[S.lang]) S.lang = 'en';

  function t(key) { return (window.I18N[S.lang] && window.I18N[S.lang][key]) || window.I18N.en[key] || key; }

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === false || v == null) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) {
      if (c == null || c === false) return;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }

  // replaceChildren() would print an empty (null) entry as the word "null", so drop those first.
  function fill(el, kids) { el.replaceChildren.apply(el, kids.filter(Boolean)); }

  function api(method, path, body, isForm) {
    var headers = {};
    if (S.token) headers['Authorization'] = 'Bearer ' + S.token;
    var opts = { method: method, headers: headers };
    if (body && isForm) opts.body = body;
    else if (body) { headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    return fetch(path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.status === 401 && S.token && path.indexOf('/api/auth/') !== 0) { signOut(); throw new Error(data.detail || 'Session expired'); }
        if (!r.ok) {
          var msg = typeof data.detail === 'string' ? data.detail : (Array.isArray(data.detail) ? data.detail.map(function(e) { return e.msg || e.message || JSON.stringify(e); }).join(', ') : t('loadFail'));
          throw new Error(msg);
        }
        return data;
      });
    });
  }

  function setLang(code) {
    S.lang = code; store.set('lang', code);
    document.documentElement.lang = code;
    document.title = t('dashboard') + ' — Nyaya RAG';
    render();
  }
  function signOut() { S.token = null; S.user = null; S.authMode = 'signin'; S.notice = ''; store.del('token'); location.hash = ''; render(); }

  // --- SVG Icons (static strings only) ---
  var ICON = {
    home: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3 9l7-6 7 6v8H3z"/></svg>',
    doc: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M5 2.5h7l3 3v12H5zM12 2.5v3h3M7.5 2.5v15"/></svg>',
    ask: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="9" cy="9" r="5.5"/><path d="M13.2 13.2L17 17"/></svg>',
    scale: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.5v15M5 17.5h10M3.5 6h13M3.5 6L1.5 11h4zM16.5 6l-2 5h4z"/></svg>',
    logout: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 17H4V3h4M13 14l4-4-4-4M17 10H8"/></svg>'
  };
  function icon(svg) { var s = h('span', { 'aria-hidden': 'true', class: 'icon' }); s.innerHTML = svg; return s; }

  function langSelect(cls) {
    var sel = h('select', { 'aria-label': t('uiLang'), onchange: function (e) { setLang(e.target.value); } },
      window.LANGS.map(function (l) { return h('option', { value: l[0], text: l[1], selected: l[0] === S.lang }); }));
    if (cls) sel.className = cls;
    return sel;
  }

  function brand() { return h('span', { class: 'brand' }, [h('span', { class: 'brand-mark', 'aria-hidden': 'true', text: 'न्या' }), 'Nyaya RAG']); }
  function loading() { return h('p', { class: 'working', role: 'status', text: t('working') }); }
  function errorBox(e, retry) {
    return h('div', { class: 'msg err', role: 'alert' }, [h('span', { text: e.message }), retry ? h('button', { class: 'btn secondary small', type: 'button', text: t('retry'), onclick: retry }) : null]);
  }
  function emptyState(msg, actionText, actionHref) {
    return h('div', { class: 'empty' }, [h('p', { text: msg }), actionText ? h('a', { class: 'btn', href: actionHref, text: actionText }) : null]);
  }

  // One clause in every interface language, from the project's test set. Choosing a line switches the language.
  var CLAUSE = {
    en: 'The rent shall be paid on or before the 5th day of each month.',
    hi: 'किराया प्रत्येक माह के 5वें दिन या उससे पहले अदा किया जाएगा।',
    te: 'ప్రతి నెలా 5వ తేదీన లేదా అంతకంటే ముందు అద్దె చెల్లించాలి.',
    ta: 'ஒவ்வொரு மாதமும் 5 ஆம் தேதிக்கு முன்போ அல்லது அன்றையோ வாடகை செலுத்தப்பட வேண்டும்.',
    kn: 'ಪ್ರತಿ ತಿಂಗಳ 5ನೇ ದಿನದಂದು ಅಥವಾ ಅದಕ್ಕೂ ಮೊದಲು ಬಾಡಿಗೆಯನ್ನು ಪಾವತಿಸಬೇಕು.',
    ml: 'ഓരോ മാസത്തെയും 5 തീയതിക്ക് മുൻപോ അന്നോ വാടക നൽകേണ്ടതാണ്.',
    bn: 'প্রতি মাসের ৫ তারিখ বা তাহার পূর্বে ভাড়া পরিশোধ করিতে হইবে।',
    mr: 'भाडे प्रत्येक महिन्याच्या ५ व्या दिवसापूर्वी किंवा त्या दिवशी दिले जाईल.'
  };
  function clauseSheet() {
    return h('div', { class: 'sheet pick', role: 'radiogroup', 'aria-label': t('uiLang') }, window.LANGS.map(function (l) {
      return h('button', { class: 'line', type: 'button', role: 'radio', 'aria-checked': String(l[0] === S.lang), lang: l[0], onclick: function () { setLang(l[0]); } }, [
        h('span', { class: 'margin', text: l[1] }), h('span', { class: 'clause', text: CLAUSE[l[0]] })
      ]);
    }));
  }

  // ---- auth ----------------------------------------------------------
  function setAuthMode(mode) { S.authMode = mode; S.notice = ''; render(); }

  // 'forgot' asks for the email; 'reset' asks for the emailed code and a new password.
  function resetForm() {
    var step2 = S.authMode === 'reset';
    var err = h('div', { class: 'msg err hidden', role: 'alert', 'aria-live': 'assertive' });
    function fail(x) { err.textContent = x.message; err.classList.remove('hidden'); }
    function requestCode(addr) {
      return api('POST', '/api/auth/forgot', { email: addr }).then(function () {
        S.resetEmail = addr; S.resendAt = Date.now() + 60000; setAuthMode('reset');
      });
    }
    var btn = h('button', { class: 'btn', type: 'submit', text: step2 ? t('resetPw') : t('sendCode') });

    if (!step2) {
      var email = h('input', { class: 'input', id: 'f-email', type: 'email', autocomplete: 'email', required: true, value: S.resetEmail });
      return h('form', { onsubmit: function (e) {
        e.preventDefault(); err.classList.add('hidden'); btn.disabled = true;
        requestCode(email.value.trim()).catch(function (x) { fail(x); btn.disabled = false; });
      } }, [h('div', { class: 'field' }, [h('label', { for: 'f-email', text: t('email') }), email]), err, btn]);
    }

    var code = h('input', { class: 'input', id: 'f-code', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]{6}', maxlength: '6', required: true, placeholder: '000000' });
    var pass = h('input', { class: 'input', id: 'f-pass', type: 'password', autocomplete: 'new-password', minlength: '8', required: true });
    var resend = h('button', { class: 'btn secondary', type: 'button', onclick: function () {
      err.classList.add('hidden'); resend.disabled = true; requestCode(S.resetEmail).catch(function (x) { fail(x); tick(); });
    } });
    function tick() {
      var left = Math.ceil((S.resendAt - Date.now()) / 1000);
      resend.disabled = left > 0;
      resend.textContent = t('resend') + (left > 0 ? ' (' + left + ')' : '');
      if (left > 0) setTimeout(function () { if (resend.isConnected) tick(); }, 1000);
    }
    tick();
    return h('form', { onsubmit: function (e) {
      e.preventDefault(); err.classList.add('hidden'); btn.disabled = true;
      api('POST', '/api/auth/reset', { email: S.resetEmail, code: code.value, password: pass.value }).then(function () {
        S.authMode = 'signin'; S.notice = t('resetDone'); render();
      }).catch(function (x) { fail(x); btn.disabled = false; });
    } }, [
      h('div', { class: 'msg note', role: 'status', text: t('codeSent') }),
      h('div', { class: 'field' }, [h('label', { for: 'f-code', text: t('code') }), code]),
      h('div', { class: 'field' }, [h('label', { for: 'f-pass', text: t('newPassword') }), pass]),
      err, btn, resend
    ]);
  }

  function authView() {
    var resetting = S.authMode === 'forgot' || S.authMode === 'reset';
    var err = h('div', { class: 'msg err hidden', role: 'alert', 'aria-live': 'assertive' });
    var reg = S.authMode === 'register';
    var nameF = h('input', { class: 'input', id: 'f-name', autocomplete: 'name' });
    var email = h('input', { class: 'input', id: 'f-email', type: 'email', autocomplete: 'email', required: true, value: S.resetEmail });
    var pass = h('input', { class: 'input', id: 'f-pass', type: 'password', autocomplete: reg ? 'new-password' : 'current-password', required: true, minlength: reg ? '8' : false });
    var btn = h('button', { class: 'btn', type: 'submit' }, [
      h('span', { text: reg ? t('register') : t('signin') })
    ]);
    var form = h('form', { onsubmit: function (e) {
      e.preventDefault(); err.classList.add('hidden'); btn.disabled = true;
      var body = { email: email.value, password: pass.value };
      if (reg) body.name = nameF.value || email.value.split('@')[0];
      api('POST', reg ? '/api/auth/register' : '/api/auth/login', body).then(function (d) {
        S.token = d.token; S.user = d.user; store.set('token', d.token); location.hash = '#/dashboard'; render();
      }).catch(function (x) { err.textContent = x.message; err.classList.remove('hidden'); btn.disabled = false; });
    } }, [
      reg ? h('div', { class: 'field' }, [h('label', { for: 'f-name', text: t('name') }), nameF]) : null,
      h('div', { class: 'field' }, [h('label', { for: 'f-email', text: t('email') }), email]),
      h('div', { class: 'field' }, [h('label', { for: 'f-pass', text: t('password') }), pass]),
      reg ? null : h('button', { class: 'link-btn', type: 'button', text: t('forgot'), onclick: function () { S.resetEmail = email.value.trim(); setAuthMode('forgot'); } }),
      S.notice ? h('div', { class: 'msg good', role: 'status', text: S.notice }) : null,
      err, btn
    ]);
    if (resetting) form = resetForm();

    var toggleBtn = h('button', { class: 'link-btn', type: 'button',
      text: resetting ? t('backSignin') : reg ? t('toSignin') : t('toRegister'),
      onclick: function () { setAuthMode(reg || resetting ? 'signin' : 'register'); }
    });

    return h('div', { class: 'auth' }, [
      h('section', { class: 'hero' }, [
        brand(),
        h('h1', { text: t('headline') }),
        h('p', { class: 'lede', text: t('sub') }),
        clauseSheet()
      ]),
      h('main', { class: 'form-side', id: 'main-content' }, [
        h('h2', { text: resetting ? t('resetPw') : reg ? t('register') : t('signin') }),
        resetting ? h('p', { class: 'muted', text: S.authMode === 'reset' ? S.resetEmail : t('forgotSub') }) : null,
        form,
        toggleBtn
      ])
    ]);
  }

  // ---- shell ---------------------------------------------------------
  var ROUTES = [['dashboard', 'dashboard', 'home'], ['documents', 'documents', 'doc'], ['ask', 'workspace', 'ask'], ['audit', 'audit', 'scale']];
  function shell(active, content) {
    // Update page title
    var titles = { dashboard: t('dashboard'), documents: t('documents'), ask: t('workspace'), audit: t('audit') };
    document.title = (titles[active] || 'Nyaya RAG') + ' — Nyaya RAG';

    var tabs = h('nav', { class: 'tabs', 'aria-label': 'Main' }, ROUTES.map(function (r) {
      return h('a', { href: '#/' + r[0], 'aria-current': r[0] === active ? 'page' : false }, [icon(ICON[r[2]]), h('span', { text: t(r[1]) })]);
    }));
    return h('div', { class: 'shell' }, [
      h('header', { class: 'top' }, [
        brand(),
        h('div', { class: 'account' }, [
          h('span', { class: 'who', text: S.user ? S.user.email : '' }),
          langSelect('lang-select'),
          h('button', { class: 'signout', type: 'button', 'aria-label': t('signout'), title: t('signout'), onclick: signOut }, [icon(ICON.logout)])
        ]),
        tabs
      ]),
      h('main', { class: 'page', id: 'main-content' }, content)
    ]);
  }

  function pct(v) { return v == null ? '–' : Math.round(v * 100); }
  function bar(v) {
    return h('div', { class: 'bar-row', role: 'progressbar', 'aria-valuenow': String(pct(v)), 'aria-valuemin': '0', 'aria-valuemax': '100' }, [
      h('div', { class: 'bar' }, [h('i', { style: 'width:' + Math.max(0, Math.min(100, (v || 0) * 100)) + '%' })]),
      h('span', { class: 'bar-label', text: String(pct(v)) })
    ]);
  }
  function modeNote() {
    return S.config && S.config.mode !== 'gemini' ? h('div', { class: 'msg note', text: t('offlineNote') }) : null;
  }

  // ---- dashboard -----------------------------------------------------
  function dashboardView() {
    var box = h('div', { class: 'stack', 'aria-live': 'polite' }, [loading()]);
    api('GET', '/api/stats').then(function (s) {
      var max = Math.max.apply(null, [1].concat((s.by_language || []).map(function (x) { return x.count; })));

      function figure(n, label) { return h('div', null, [h('dt', { text: label }), h('dd', { text: String(n) })]); }

      var rows = (s.recent || []).length ? s.recent.map(function (d) {
        return h('tr', null, [
          h('td', null, [h('a', { href: '#/ask/' + d.id, text: d.title })]),
          h('td', { text: LABEL[d.lang] || d.lang }),
          h('td', { text: d.doc_type || '–' })
        ]);
      }) : [h('tr', null, [h('td', { colspan: '3', class: 'muted', text: t('none') })])];

      fill(box, [
        modeNote(),
        h('dl', { class: 'figures' }, [
          figure(s.documents, t('docsCount')), figure(s.summaries, t('sumCount')), figure(s.languages, t('langCount')),
          figure(s.grounded_pct == null ? '–' : s.grounded_pct + '%', t('grounded'))
        ]),
        h('div', { class: 'split wide-left' }, [
          h('section', null, [h('h2', { text: t('recent') }), h('div', { class: 'table-wrap' }, [h('table', null, [
            h('thead', null, [h('tr', null, [t('documents'), t('language'), t('type')].map(function (x) { return h('th', { scope: 'col', text: x }); }))]),
            h('tbody', null, rows)
          ])])]),
          h('section', null, [h('h2', { text: t('byLang') })].concat((s.by_language || []).length ? s.by_language.map(function (x) {
            return h('div', { class: 'lang-row' }, [
              h('span', { text: LABEL[x.lang] || x.lang }), h('div', { class: 'bar' }, [h('i', { style: 'width:' + (100 * x.count / max) + '%' })]), h('span', { text: String(x.count) })
            ]);
          }) : [h('p', { class: 'muted', text: t('none') })]))
        ])
      ]);
    }).catch(function (e) { box.replaceChildren(errorBox(e, render)); });
    return [h('div', { class: 'page-header' }, [h('h1', { text: t('dashboard') }), h('a', { class: 'btn', href: '#/documents', text: t('upload') })]), box];
  }

  // ---- documents -----------------------------------------------------
  function documentsView() {
    var msg = h('div', { class: 'msg err hidden', role: 'alert', 'aria-live': 'assertive' });
    var title = h('input', { class: 'input', id: 'd-title', maxlength: '200', placeholder: t('titleHint') });
    var type = h('input', { class: 'input', id: 'd-type', maxlength: '60', placeholder: t('typeHint') });
    var lang = h('select', { class: 'input', id: 'd-lang' }, [h('option', { value: '', text: t('auto') })].concat(DOC_LANGS.map(function (c) { return h('option', { value: c, text: LABEL[c] || c }); })));
    var file = h('input', { class: 'input', id: 'd-file', type: 'file', accept: '.txt,.pdf,.docx' });
    var text = h('textarea', { class: 'input', id: 'd-text' });
    var btn = h('button', { class: 'btn', type: 'submit' }, [h('span', { text: t('add') })]);
    var list = h('div', null, [loading()]);

    // Client-side file validation
    file.addEventListener('change', function () {
      if (file.files[0] && file.files[0].size > 5 * 1024 * 1024) {
        msg.textContent = t('tooBig');
        msg.classList.remove('hidden');
        file.value = '';
      } else {
        msg.classList.add('hidden');
      }
    });

    function loadList() {
      api('GET', '/api/documents').then(function (docs) {
        if (!docs.length) { list.replaceChildren(emptyState(t('none'))); return; }
        list.replaceChildren(h('div', { class: 'table-wrap' }, [h('table', null, [
          h('thead', null, [h('tr', null, [
            h('th', { scope: 'col', text: t('documents') }),
            h('th', { scope: 'col', text: t('language') }),
            h('th', { scope: 'col', text: t('passages') }),
            h('td')
          ])]),
          h('tbody', null, docs.map(function (d) {
            return h('tr', null, [
              h('td', null, [h('a', { href: '#/ask/' + d.id, text: d.title })]),
              h('td', { text: LABEL[d.lang] || d.lang }),
              h('td', { text: String(d.n_chunks) }),
              h('td', null, [h('button', { class: 'btn danger small', type: 'button', text: t('remove'), onclick: function () {
                if (confirm(t('confirmDelete'))) api('DELETE', '/api/documents/' + d.id).then(loadList).catch(function (e) { msg.textContent = e.message; msg.classList.remove('hidden'); });
              } })])
            ]);
          }))
        ])]));
      }).catch(function (e) { list.replaceChildren(h('div', { class: 'msg err', text: e.message })); });
    }
    loadList();

    var form = h('form', { class: 'stack', onsubmit: function (e) {
      e.preventDefault(); msg.classList.add('hidden'); btn.disabled = true;
      btn.querySelector('span').textContent = t('working');
      var fd = new FormData();
      fd.append('title', title.value); fd.append('lang', lang.value); fd.append('doc_type', type.value); fd.append('text', text.value);
      if (file.files[0]) fd.append('file', file.files[0]);
      api('POST', '/api/documents', fd, true).then(function (r) { location.hash = '#/ask/' + r.id; })
        .catch(function (x) { msg.textContent = x.message; msg.classList.remove('hidden'); btn.disabled = false; btn.querySelector('span').textContent = t('add'); });
    } }, [
      h('h2', { text: t('upload') }),
      h('div', { class: 'field' }, [h('label', { for: 'd-title', text: t('docTitle') }), title]),
      h('div', { class: 'pair' }, [
        h('div', { class: 'field' }, [h('label', { for: 'd-type', text: t('type') }), type]),
        h('div', { class: 'field' }, [h('label', { for: 'd-lang', text: t('docLang') }), lang])
      ]),
      h('div', { class: 'field' }, [h('label', { for: 'd-file', text: t('chooseFile') }), file]),
      h('div', { class: 'field' }, [h('label', { for: 'd-text', text: t('orPaste') }), text]),
      msg, btn
    ]);
    return [h('h1', { text: t('documents') }), modeNote(), h('div', { class: 'split' }, [form, h('section', null, [h('h2', { text: t('recent') }), list])])];
  }

  // ---- workspace (summarize, ask, review) -----------------------------
  function renderCited(container, answer, citeButton) {
    container.replaceChildren();
    answer.split(/(\[\d+\])/).forEach(function (part) {
      var m = /^\[(\d+)\]$/.exec(part);
      if (m) container.appendChild(citeButton(+m[1]));
      else if (part) container.appendChild(document.createTextNode(part));
    });
  }

  function workspaceView(docId) {
    var ansLang = S.lang;
    var out = h('div', { class: 'stack', 'aria-live': 'polite' });
    var desk = h('div', { class: 'stack' }, [loading()]);
    var sheet = h('div', { class: 'sheet', tabindex: '0', role: 'region', 'aria-label': t('sources') });
    var lines = {};   // passage index in the document -> its line on the sheet
    var labels = {};  // passage index -> what its margin shows
    var cited = {};   // citation number in the current answer -> passage index

    var CLAUSE_NO = /^(\d{1,3})[.)]\s+([\s\S]*)$/;
    function lineFor(p, i, all) {
      // "3. The tenant shall..." : the clause number goes in the margin, as on court paper.
      var m = CLAUSE_NO.exec(p.text);
      var numbered = all.some(function (x) { return CLAUSE_NO.test(x.text); });
      labels[p.idx] = m ? m[1] : numbered ? '¶' : String(i + 1);
      var el = h('div', { class: 'line', tabindex: '-1' }, [
        h('span', { class: 'margin' }, [h('span', { class: 'no', text: labels[p.idx] })]),
        h('span', { class: 'clause', text: m ? m[2] : p.text })
      ]);
      lines[p.idx] = el;
      return el;
    }
    function mark(passages, used) {
      cited = {};
      Object.keys(lines).forEach(function (i) { lines[i].classList.remove('used', 'now'); });
      passages.forEach(function (p) {
        cited[p.n] = p.idx;
        if (lines[p.idx] && used[p.n]) lines[p.idx].classList.add('used');
      });
    }
    function show(n) {
      var el = lines[cited[n]];
      if (!el) return;
      Object.keys(lines).forEach(function (i) { lines[i].classList.remove('now'); });
      el.classList.add('now');
      el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      el.focus({ preventScroll: true });
    }
    function citeButton(n) { var label = labels[cited[n]] || String(n); return h('button', { class: 'cite', type: 'button', text: label, 'aria-label': t('sources') + ' ' + label, onclick: function () { show(n); } }); }

    function result(title, r) {
      var kids = [h('h2', { text: title })];
      if (r.not_found) { mark([], {}); kids.push(h('p', { class: 'msg info', text: t('notFound') })); }
      else {
        var used = {}, body = h('p', { class: 'answer' });
        (r.answer.match(/\[\d+\]/g) || []).forEach(function (x) { used[x.slice(1, -1)] = true; });
        mark(r.passages, used);
        renderCited(body, r.answer, citeButton);
        kids.push(body, h('p', { class: 'muted small-text', text: r.grounding.cited + '/' + r.grounding.sentences + ' ' + t('cited') }));
        if ((r.grounding.unknown_numbers || []).length) kids.push(h('p', { class: 'msg err', role: 'alert', text: t('checkNumbers') + ' ' + r.grounding.unknown_numbers.join(', ') }));
      }
      out.replaceChildren(h('section', null, kids));
    }
    function reviewResult(r) {
      if (r.message) { out.replaceChildren(h('div', { class: 'msg info', text: t('needsKey') })); return; }
      var used = {}; r.items.forEach(function (it) { used[it.clause] = true; });
      mark(r.passages, used);
      out.replaceChildren(h('section', null, [h('h2', { text: t('review') })].concat(r.items.length ? r.items.map(function (it) {
        return h('div', { class: 'finding ' + it.risk }, [
          h('div', { class: 'finding-head' }, [h('strong', { text: it.title }), it.clause ? citeButton(it.clause) : null, h('span', { class: 'risk', text: it.risk })]),
          h('p', { text: it.note.replace(/\s*\[\d+\]/g, '') })
        ]);
      }) : [h('p', { class: 'muted', text: t('none') })])));
    }

    function build(doc, passages) {
      var sumBtn = h('button', { class: 'btn', type: 'button', text: t('summarize') });
      var revBtn = h('button', { class: 'btn secondary', type: 'button', text: t('review') });
      var q = h('input', { class: 'input', id: 'q', maxlength: '1000' });
      var askBtn = h('button', { class: 'btn', type: 'submit', text: t('send') });
      var all = [sumBtn, revBtn, askBtn];
      function call(action, body, done) {
        all.forEach(function (b) { b.disabled = true; }); out.replaceChildren(loading());
        body.lang = ansLang;
        api('POST', '/api/documents/' + doc.id + '/' + action, body).then(done)
          .catch(function (e) { out.replaceChildren(errorBox(e)); })
          .then(function () { all.forEach(function (b) { b.disabled = false; }); });
      }
      sumBtn.addEventListener('click', function () { call('summarize', {}, function (r) { result(t('summary'), r); }); });
      revBtn.addEventListener('click', function () { call('review', {}, reviewResult); });
      var form = h('form', { class: 'field', onsubmit: function (e) {
        e.preventDefault(); var text = q.value.trim(); if (text) call('ask', { question: text }, function (r) { result(text, r); });
      } }, [h('label', { for: 'q', text: t('question') }), h('div', { class: 'ask-row' }, [q, askBtn])]);
      var pick = h('select', { class: 'input', id: 'ans-lang', onchange: function (e) { ansLang = e.target.value; } }, window.LANGS.map(function (l) {
        return h('option', { value: l[0], text: l[1], selected: l[0] === ansLang });
      }));
      fill(sheet, passages.map(lineFor));
      sheet.lang = doc.lang;
      desk.replaceChildren(h('div', { class: 'split workspace' }, [
        h('section', null, [h('div', { class: 'sheet-head' }, [h('h2', { text: doc.title }), h('span', { class: 'muted', text: LABEL[doc.lang] || doc.lang })]), sheet]),
        h('div', { class: 'stack' }, [
          form,
          h('div', { class: 'tools' }, [sumBtn, revBtn, h('div', { class: 'field' }, [h('label', { for: 'ans-lang', text: t('answerLang') }), pick])]),
          out
        ])
      ]));
    }

    api('GET', '/api/documents').then(function (docs) {
      if (!docs.length) { desk.replaceChildren(emptyState(t('none'), t('upload'), '#/documents')); return; }
      if (!docId) {
        desk.replaceChildren(h('h2', { text: t('selectDoc') }), h('ul', { class: 'files' }, docs.map(function (d) {
          return h('li', null, [h('a', { href: '#/ask/' + d.id }, [h('span', { text: d.title }), h('span', { class: 'muted', text: LABEL[d.lang] || d.lang })])]);
        })));
        return;
      }
      var doc = docs.filter(function (d) { return d.id === docId; })[0];
      if (!doc) throw new Error(t('loadFail'));
      return api('GET', '/api/documents/' + docId + '/passages').then(function (ps) { build(doc, ps); });
    }).catch(function (e) { desk.replaceChildren(errorBox(e, render)); });

    return [h('h1', { text: t('workspace') }), modeNote(), desk];
  }

  // ---- audit ---------------------------------------------------------
  function auditView() {
    var box = h('div', { class: 'stack', 'aria-live': 'polite' }, [
      emptyState(t('runFirst'))
    ]);
    var btn = h('button', { class: 'btn', type: 'button' }, [h('span', { text: t('runAudit') })]);

    function status(s) {
      var map = { ok: ['ok', t('withinLimit')], review: ['review', t('review2')], no_pairs: ['na', t('noPairs')], no_data: ['na', t('noData')], needs_gemini: ['na', t('needsGemini')] };
      var m = map[s] || ['na', s]; return h('span', { class: 'badge ' + m[0], text: m[1] });
    }
    function show(a) {
      if (!a || !a.quality) return;
      var q = a.quality;
      fill(box, [
        q.gap ? h('div', { class: 'msg info', text: t('gap') + ': ' + q.gap.points + ' pts (' + (LABEL[q.gap.best] || q.gap.best) + ' → ' + (LABEL[q.gap.worst] || q.gap.worst) + ')' }) : null,
        h('section', null, [h('h2', { text: t('cf') }), h('div', { class: 'table-wrap' }, [h('table', null, [
          h('thead', null, [h('tr', null, [h('td')].concat([t('docsCol'), t('flip'), t('control'), t('facts'), t('status')].map(function (x) { return h('th', { scope: 'col', text: x }); })))]),
          h('tbody', null, (a.counterfactual || []).map(function (c) {
            var rate = function (v) { return v == null ? '–' : Math.round(v * 100) + '%'; };
            return h('tr', null, [h('th', { scope: 'row', text: t('a_' + c.attribute) }), h('td', { text: String(c.tested) }), h('td', { text: rate(c.flip_rate) }),
              h('td', { text: rate(c.control_rate) }), h('td', { text: c.facts_changed == null ? '–' : c.facts_changed + '/' + c.tested }), h('td', null, [status(c.status)])]);
          }))
        ])])]),
        h('section', null, [h('h2', { text: t('quality') }), h('div', { class: 'table-wrap' }, [h('table', null, [
          h('thead', null, [h('tr', null, [t('language'), t('docsCol'), t('recall'), t('groundedCol')].map(function (x) { return h('th', { scope: 'col', text: x }); }))]),
          h('tbody', null, (q.by_language || []).length ? q.by_language.map(function (r) {
            return h('tr', null, [h('td', { text: LABEL[r.lang] || r.lang }), h('td', { text: String(r.docs) }), h('td', null, [bar(r.recall_at_5)]), h('td', null, [bar(r.grounded_ratio)])]);
          }) : [h('tr', null, [h('td', { colspan: '4', class: 'muted', text: t('none') })])])
        ])])])
      ]);
    }
    api('GET', '/api/audit/latest').then(show).catch(function () {});
    btn.addEventListener('click', function () {
      btn.disabled = true; box.replaceChildren(loading());
      api('POST', '/api/audit/run').then(show).catch(function (e) { box.replaceChildren(h('div', { class: 'msg err', text: e.message })); }).then(function () { btn.disabled = false; });
    });
    return [
      h('div', { class: 'page-header' }, [
        h('div', null, [h('h1', { text: t('audit') }), h('p', { class: 'page-desc', text: t('auditSub') })]),
        btn
      ]),
      modeNote(), box
    ];
  }

  // ---- router --------------------------------------------------------
  function render() {
    document.documentElement.lang = S.lang;
    root.classList.remove('app-loading');
    if (!S.token) { root.replaceChildren(authView()); return; }
    var parts = (location.hash || '#/dashboard').slice(2).split('/');
    var page = parts[0] || 'dashboard';
    var views = { dashboard: dashboardView, documents: documentsView, ask: function () { return workspaceView(parts[1]); }, audit: auditView };
    if (!views[page]) page = 'dashboard';
    root.replaceChildren(shell(page, views[page]()));
  }

  window.addEventListener('hashchange', render);

  // Initial load: parallel fetch config and check auth
  Promise.all([
    api('GET', '/api/config').catch(function () { return null; }),
    S.token ? api('GET', '/api/me').catch(function () { return null; }) : Promise.resolve(null)
  ]).then(function (results) {
    if (results[0]) S.config = results[0];
    if (results[1]) S.user = results[1];
    else if (S.token) { S.token = null; store.del('token'); }
    render();
  });
})();
