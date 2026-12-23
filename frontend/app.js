// ClearArtham interface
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

  function brand() { return h('a', { class: 'brand', href: S.token ? '#/dashboard' : '#/home' }, [h('img', { class: 'brand-mark', src: '/favicon.svg', alt: '', width: '32', height: '32' }), 'ClearArtham']); }
  function loading() { return h('p', { class: 'working', role: 'status', text: t('working') }); }
  function errorBox(e, retry) {
    return h('div', { class: 'msg err', role: 'alert' }, [h('span', { text: e.message }), retry ? h('button', { class: 'btn secondary small', type: 'button', text: t('retry'), onclick: retry }) : null]);
  }
  function emptyState(msg, actionText, actionHref) {
    return h('div', { class: 'empty' }, [h('p', { text: msg }), actionText ? h('a', { class: 'btn', href: actionHref, text: actionText }) : null]);
  }

  // ---- public pages ----------------------------------------------------
  var REPO = 'https://github.com/Dhanush0720/nyaya-rag';
  function link(href, text, cls) {
    var out = href.charAt(0) !== '#';
    return h('a', { href: href, class: cls, text: text, target: out ? '_blank' : false, rel: out ? 'noopener' : false });
  }
  function docLine(no, text) {
    return h('div', { class: 'line' }, [h('span', { class: 'margin' }, [h('span', { class: 'no', text: no })]), h('span', { class: 'clause', text: text })]);
  }

  function siteHeader() {
    return h('header', { class: 'site-top' }, [
      brand(),
      h('nav', { 'aria-label': 'Main' }, [link('#/home/how', t('nHow')), link('#/home/languages', t('langCount')), link('#/home/tested', t('nTested'))]),
      h('div', { class: 'account' }, [
        langSelect('lang-select'),
        S.token ? link('#/dashboard', t('dashboard'), 'btn small') : link('#/signin', t('signin'), 'btn small')
      ])
    ]);
  }

  function siteFooter() {
    function col(title, items) { return h('div', null, [h('h2', { text: title }), h('ul', null, items.map(function (x) { return h('li', null, [x]); }))]); }
    return h('footer', { class: 'site-foot' }, [
      h('div', { class: 'foot-cols' }, [
        h('div', { class: 'foot-about' }, [
          brand(),
          h('p', { text: t('by') }),
          h('p', { text: 'Ramachandra College of Engineering' })
        ]),
        col(t('cApp'), [link('#/home/how', t('nHow')), link('#/home/tested', t('nTested'))].concat(S.token
          ? [link('#/dashboard', t('dashboard')), link('#/documents', t('documents'))]
          : [link('#/signin', t('signin')), link('#/register', t('register'))])),
        col(t('cProj'), [link(REPO, t('code_')), link(REPO + '/blob/main/docs/Nyaya_RAG_Project_Report.pdf', t('report')), link(REPO + '/blob/main/docs/Nyaya_RAG_Presentation.pptx', t('slides')), link(REPO + '/issues', t('problem'))]),
        h('div', { class: 'foot-langs' }, [h('h2', { text: t('langCount') }), h('ul', null, window.LANGS.map(function (l) {
          return h('li', null, [h('button', { type: 'button', lang: l[0], 'aria-pressed': String(l[0] === S.lang), text: l[1], onclick: function () { setLang(l[0]); } })]);
        }))])
      ]),
      h('div', { class: 'foot-base' }, [
        h('span', { text: '© 2026 Sudarshanam Dhanush' }),
        h('span', { text: t('legal') }),
        link('#/privacy', t('privacy'))
      ])
    ]);
  }

  // A contract in another language, and real questions from the test set. Choosing one marks its clause.
  function sampleDesk() {
    var mine = window.SAMPLE[S.lang], docLang = S.lang === 'te' ? 'en' : 'te', doc = window.SAMPLE[docLang];
    var lines = doc.clauses.map(function (c, i) { return docLine(String(i + 1), c); });
    var sheet = h('div', { class: 'sheet', lang: docLang, tabindex: '0', role: 'region', 'aria-label': doc.title }, [docLine('', doc.title), docLine('', doc.open)].concat(lines));
    var out = h('div', { class: 'sample-answer', 'aria-live': 'polite' });
    var asks = mine.ask.map(function (q) {
      return h('button', { type: 'button', text: q[0], onclick: function () { choose(q); } });
    });
    function choose(q) {
      asks.forEach(function (b, i) { b.setAttribute('aria-pressed', String(mine.ask[i] === q)); });
      lines.forEach(function (l, i) { l.classList.toggle('used', i === q[1]); l.classList.toggle('now', i === q[1]); });
      if (q[1] == null) { out.replaceChildren(h('p', { class: 'msg info', text: t('notFound') })); return; }
      var line = lines[q[1]];
      function toLine() { sheet.scrollTo({ top: line.offsetTop - sheet.clientHeight / 2 + line.clientHeight / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
      out.replaceChildren(h('p', { class: 'answer' }, [mine.clauses[q[1]] + ' ', h('button', { class: 'cite', type: 'button', text: String(q[1] + 1), 'aria-label': t('sources') + ' ' + (q[1] + 1), onclick: toLine })]));
      if (sheet.isConnected) toLine();
    }
    choose(mine.ask[0]);
    return h('div', { class: 'sample' }, [
      h('div', { class: 'sample-side' }, [h('h2', { text: t('pickQ') }), h('div', { class: 'sample-asks' }, asks), out]),
      h('div', { class: 'sample-doc' }, [h('p', { class: 'muted', text: t('sample') + ', ' + LABEL[docLang] }), sheet])
    ]);
  }

  function homeView() {
    document.title = 'ClearArtham | ' + t('headline');
    function step(title, text) { return h('li', null, [h('h3', { text: title }), h('p', { text: text })]); }
    function does(title, text) { return h('div', null, [h('dt', { text: title }), h('dd', { text: text })]); }
    function result(text, value) { return h('tr', null, [h('th', { scope: 'row', text: text }), h('td', { text: value })]); }
    return sitePage('home', [
      h('section', { class: 'hero' }, [
        h('div', null, [h('h1', { text: t('headline') }), h('p', { class: 'lede', text: t('sub') })]),
        h('div', { class: 'hero-do' }, [S.token ? link('#/dashboard', t('dashboard'), 'btn') : link('#/register', t('register'), 'btn'), link('#/home/how', t('nHow'), 'btn secondary')])
      ]),
      sampleDesk(),
      h('section', { class: 'band', id: 'how' }, [h('h2', { text: t('nHow') }), h('ol', { class: 'steps' }, [
        step(t('upload'), t('s1')), step(t('question'), t('s2')), step(t('s3t'), t('s3'))
      ])]),
      h('section', { class: 'band', id: 'does' }, [h('h2', { text: t('also') }), h('dl', { class: 'does' }, [
        does(t('summary'), t('fSum')), does(t('review'), t('fRev')), does(t('numT'), t('fNum')), does(t('audit'), t('auditSub'))
      ])]),
      // The same clause in every interface language. Choosing a line switches the site to it.
      h('section', { class: 'band', id: 'languages' }, [h('h2', { text: t('langCount') }), h('div', { class: 'sheet pick', role: 'radiogroup', 'aria-label': t('uiLang') }, window.LANGS.map(function (l) {
        return h('button', { class: 'line', type: 'button', role: 'radio', 'aria-checked': String(l[0] === S.lang), lang: l[0], onclick: function () { setLang(l[0]); } }, [
          h('span', { class: 'margin', text: l[1] }), h('span', { class: 'clause', text: window.SAMPLE[l[0]].clauses[1] })
        ]);
      }))]),
      h('section', { class: 'band', id: 'tested' }, [h('h2', { text: t('nTested') }), h('div', null, [
        h('table', { class: 'results' }, [h('caption', { text: t('rT') }), h('tbody', null, [result(t('r1'), '96.6%'), result(t('r2'), '97.9%'), result(t('r3'), '80 / 80'), result(t('r4'), '40 / 40')])]),
        h('p', { class: 'muted', text: t('rN') }),
        link(REPO + '/blob/main/docs/Nyaya_RAG_Project_Report.pdf', t('report'))
      ])])
    ]);
  }

  function privacyView() {
    document.title = t('privacy') + ' | ClearArtham';
    var kids = [h('h1', { text: t('privacy') }), h('p', { class: 'msg info', text: t('p0') })];
    ['p1', 'p2', 'p3', 'p4'].forEach(function (k) { kids.push(h('h2', { text: t(k + 't') }), h('p', { text: t(k) })); });
    return sitePage('prose', kids);
  }
  function sitePage(cls, kids) {
    return h('div', { class: 'site' }, [siteHeader(), h('main', { class: cls, id: 'main-content' }, kids), siteFooter()]);
  }

  // ---- auth ----------------------------------------------------------
  function setAuthMode(mode) {
    S.authMode = mode; S.notice = '';
    var at = mode === 'register' ? '#/register' : '#/signin';
    if (location.hash === at) render(); else location.hash = at;
  }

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
    document.title = 'ClearArtham';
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
      h('div', { class: 'field' }, [h('label', { for: 'f-pass', text: reg ? t('newPassword') : t('password') }), pass]),
      reg ? null : h('button', { class: 'link-btn', type: 'button', text: t('forgot'), onclick: function () { S.resetEmail = email.value.trim(); setAuthMode('forgot'); } }),
      S.notice ? h('div', { class: 'msg good', role: 'status', text: S.notice }) : null,
      err, btn
    ]);
    if (resetting) form = resetForm();

    var toggleBtn = h('button', { class: 'link-btn', type: 'button',
      text: resetting ? t('backSignin') : reg ? t('toSignin') : t('toRegister'),
      onclick: function () { setAuthMode(reg || resetting ? 'signin' : 'register'); }
    });

    return sitePage('form-side', [
      h('h1', { text: resetting ? t('resetPw') : reg ? t('register') : t('signin') }),
      resetting ? h('p', { class: 'muted', text: S.authMode === 'reset' ? S.resetEmail : t('forgotSub') }) : null,
      form,
      toggleBtn,
      reg ? h('p', { class: 'muted small-text' }, [t('p0') + ' ', link('#/privacy', t('privacy'))]) : null
    ]);
  }

  // ---- shell ---------------------------------------------------------
  var ROUTES = [['dashboard', 'dashboard', 'home'], ['documents', 'documents', 'doc'], ['ask', 'workspace', 'ask'], ['audit', 'audit', 'scale']];
  function shell(active, content) {
    // Update page title
    var titles = { dashboard: t('dashboard'), documents: t('documents'), ask: t('workspace'), audit: t('audit') };
    document.title = titles[active] + ' | ClearArtham';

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
      h('main', { class: 'page', id: 'main-content' }, content),
      siteFooter()
    ]);
  }

  function pct(v) { return v == null ? '–' : Math.round(v * 100); }
  function bar(v) {
    return h('div', { class: 'bar-row', role: 'progressbar', 'aria-valuenow': String(pct(v)), 'aria-valuemin': '0', 'aria-valuemax': '100' }, [
      h('div', { class: 'bar' }, [h('i', { style: 'width:' + Math.max(0, Math.min(100, (v || 0) * 100)) + '%' })]),
      h('span', { class: 'bar-label', text: v == null ? '–' : pct(v) + '%' })
    ]);
  }
  function modeNote() {
    return S.config && S.config.mode !== 'gemini' ? h('div', { class: 'msg note', text: t('offlineNote') }) : null;
  }

  // ---- document pages on the desk ------------------------------------
  // "3. The tenant shall..." : the clause number goes in the margin, as on court paper.
  var CLAUSE_NO = /^(\d{1,3})[.)]\s+([\s\S]*)$/;

  // Each document lies on the desk as its own first page, in its own script.
  function pageOf(d) {
    var paper = h('span', { class: 'paper', lang: d.lang, 'aria-hidden': 'true' });
    api('GET', '/api/documents/' + d.id + '/passages').then(function (ps) {
      fill(paper, ps.slice(0, 5).map(function (p) {
        var m = CLAUSE_NO.exec(p.text);
        return h('span', { class: 'line' }, [h('span', { class: 'margin', text: m ? m[1] : '' }), h('span', { class: 'clause', text: (m ? m[2] : p.text).slice(0, 180) })]);
      }));
    }).catch(function () {});
    return h('li', null, [h('a', { class: 'doc-page', href: '#/ask/' + d.id }, [
      paper, h('span', { class: 'doc-title', lang: d.lang, text: d.title }),
      h('span', { class: 'muted small-text', text: LABEL[d.lang] || d.lang })
    ])]);
  }
  function blankPage() {
    return h('li', null, [h('a', { class: 'doc-page blank', href: '#/documents' }, [
      h('span', { class: 'paper', 'aria-hidden': 'true' }, [h('span', { class: 'line' }, [h('span', { class: 'margin', text: '1' }), h('span', { class: 'clause' })])]),
      h('span', { class: 'doc-title', text: t('upload') })
    ])]);
  }
  function deskOf(docs) { return h('ul', { class: 'pages' }, [blankPage()].concat(docs.map(pageOf))); }

  // ---- dashboard -----------------------------------------------------
  function dashboardView() {
    var box = h('div', { class: 'stack', 'aria-live': 'polite' }, [loading()]);
    api('GET', '/api/stats').then(function (s) {
      function fact(n, label) { return h('div', null, [h('dt', { text: label }), h('dd', { text: String(n) })]); }
      fill(box, [
        modeNote(),
        deskOf(s.recent || []),
        s.documents ? h('dl', { class: 'facts' }, [
          fact(s.documents, t('docsCount')), fact(s.languages, t('langCount')), fact(s.summaries, t('sumCount')),
          s.grounded_pct == null ? null : fact(s.grounded_pct + '%', t('grounded'))
        ]) : null
      ]);
    }).catch(function (e) { box.replaceChildren(errorBox(e, render)); });
    return [h('h1', { text: t('recent') }), box];
  }

  // ---- documents -----------------------------------------------------
  function documentsView() {
    var msg = h('div', { class: 'msg err hidden', role: 'alert', 'aria-live': 'assertive' });
    var title = h('input', { class: 'input', id: 'd-title', maxlength: '200', placeholder: t('titleHint') });
    var type = h('input', { class: 'input', id: 'd-type', maxlength: '60', placeholder: t('typeHint') });
    var lang = h('select', { class: 'input', id: 'd-lang' }, [h('option', { value: '', text: t('auto') })].concat(DOC_LANGS.map(function (c) { return h('option', { value: c, text: LABEL[c] || c }); })));
    var file = h('input', { class: 'input', id: 'd-file', type: 'file', accept: '.txt,.pdf,.docx' });
    var text = h('textarea', { id: 'd-text', rows: '9' });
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
      h('div', { class: 'field' }, [h('label', { for: 'd-file', text: t('chooseFile') }), file]),
      h('div', { class: 'field' }, [h('label', { for: 'd-text', text: t('orPaste') }), h('div', { class: 'sheet write' }, [h('span', { class: 'margin', 'aria-hidden': 'true', text: '1' }), text])]),
      h('div', { class: 'field' }, [h('label', { for: 'd-title', text: t('docTitle') }), title]),
      h('div', { class: 'pair' }, [
        h('div', { class: 'field' }, [h('label', { for: 'd-type', text: t('type') }), type]),
        h('div', { class: 'field' }, [h('label', { for: 'd-lang', text: t('docLang') }), lang])
      ]),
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

    function lineFor(p, i, all) {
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
          h('div', { class: 'finding-head' }, [h('strong', { text: it.title }), it.clause ? citeButton(it.clause) : null, h('span', { class: 'risk', text: t('risk_' + it.risk) })]),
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
      desk.replaceChildren(h('div', { class: 'sheet-head' }, [h('h1', { text: doc.title, lang: doc.lang }), h('span', { class: 'muted', text: LABEL[doc.lang] || doc.lang })]), h('div', { class: 'split workspace' }, [
        h('section', null, [sheet]),
        h('div', { class: 'stack' }, [
          form,
          h('div', { class: 'tools' }, [sumBtn, revBtn, h('div', { class: 'field' }, [h('label', { for: 'ans-lang', text: t('answerLang') }), pick])]),
          out
        ])
      ]));
    }

    api('GET', '/api/documents').then(function (docs) {
      if (!docId) {
        desk.replaceChildren(h('h1', { text: t('selectDoc') }), deskOf(docs));
        return;
      }
      var doc = docs.filter(function (d) { return d.id === docId; })[0];
      if (!doc) throw new Error(t('loadFail'));
      return api('GET', '/api/documents/' + docId + '/passages').then(function (ps) { build(doc, ps); });
    }).catch(function (e) { desk.replaceChildren(errorBox(e, render)); });

    return [modeNote(), desk];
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
    // The swap only matters if it changes more than the same document run twice, so both sit on one line.
    function swapLine(c) {
      if (c.flip_rate == null) return h('span', { text: '–' });
      var a = Math.round(c.flip_rate * 100), b = c.control_rate == null ? null : Math.round(c.control_rate * 100);
      return h('div', { class: 'swap', role: 'img', 'aria-label': t('flip') + ' ' + a + '%' + (b == null ? '' : ', ' + t('control') + ' ' + b + '%') }, [
        h('span', { class: 'swap-line' }, [
          b == null ? null : h('i', { class: 'span', style: 'left:' + Math.min(a, b) + '%;width:' + Math.abs(a - b) + '%' }),
          b == null ? null : h('i', { class: 'dot hollow', style: 'left:' + b + '%' }),
          h('i', { class: 'dot', style: 'left:' + a + '%' })
        ]),
        h('span', { class: 'swap-text', text: a + '%' + (b == null ? '' : ' / ' + b + '%') })
      ]);
    }
    function show(a) {
      if (!a || !a.quality) return;
      var q = a.quality;
      fill(box, [
        h('section', null, [h('h2', { text: t('cf') }), h('p', { class: 'key' }, [
          h('span', null, [h('i', { class: 'dot' }), t('flip')]), h('span', null, [h('i', { class: 'dot hollow' }), t('control')])
        ]), h('div', { class: 'table-wrap' }, [h('table', null, [
          h('thead', null, [h('tr', null, [h('td')].concat([t('docsCol'), t('changed'), t('facts'), t('status')].map(function (x) { return h('th', { scope: 'col', text: x }); })))]),
          h('tbody', null, (a.counterfactual || []).map(function (c) {
            return h('tr', null, [h('th', { scope: 'row', text: t('a_' + c.attribute) }), h('td', { text: String(c.tested) }), h('td', null, [swapLine(c)]),
              h('td', { text: c.facts_changed == null ? '–' : c.facts_changed + '/' + c.tested }), h('td', null, [status(c.status)])]);
          }))
        ])])]),
        h('section', null, [h('h2', { text: t('quality') }), q.gap ? h('p', { class: 'muted', text: t('gap') + ': ' + q.gap.points + '% (' + (LABEL[q.gap.best] || q.gap.best) + ', ' + (LABEL[q.gap.worst] || q.gap.worst) + ')' }) : null, h('div', { class: 'table-wrap' }, [h('table', null, [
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
    var parts = (location.hash || (S.token ? '#/dashboard' : '#/home')).slice(2).split('/');
    var page = parts[0];
    if (page === 'privacy') { root.replaceChildren(privacyView()); return; }
    if (page === 'home') { root.replaceChildren(homeView()); return; }
    var views = { dashboard: dashboardView, documents: documentsView, ask: function () { return workspaceView(parts[1]); }, audit: auditView };
    if (!S.token) {
      if (page === 'register') S.authMode = 'register';
      else if (S.authMode === 'register') S.authMode = 'signin';
      root.replaceChildren(authView()); return;
    }
    if (!views[page]) page = 'dashboard';
    root.replaceChildren(shell(page, views[page]()));
  }

  // "#/home/tested" opens the home page at that section; every other page opens at the top.
  function go() {
    render();
    var part = /^#\/home\/(\w+)$/.exec(location.hash), el = part && document.getElementById(part[1]);
    if (el) el.scrollIntoView(); else window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', go);
  // Clicking the same section link twice does not change the address, so scroll again here.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#/home/"]');
    if (a && a.getAttribute('href') === location.hash) go();
  });

  // Initial load: parallel fetch config and check auth
  Promise.all([
    api('GET', '/api/config').catch(function () { return null; }),
    S.token ? api('GET', '/api/me').catch(function () { return null; }) : Promise.resolve(null)
  ]).then(function (results) {
    if (results[0]) S.config = results[0];
    if (results[1]) S.user = results[1];
    else if (S.token) { S.token = null; store.del('token'); }
    go();
  });
})();
