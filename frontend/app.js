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
  var S = { log: {}, lang: store.get('lang') || 'en', token: store.get('token'), user: null, config: null, authMode: 'signin', resetEmail: '', resendAt: 0, notice: '' };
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
  function signOut() { S.token = null; S.log = {}; S.user = null; S.authMode = 'signin'; S.notice = ''; store.del('token'); location.hash = ''; render(); }

  // --- SVG Icons (static strings only) ---
  var ICON = {
    home: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3 9l7-6 7 6v8H3z"/></svg>',
    doc: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M5 2.5h7l3 3v12H5zM12 2.5v3h3M7.5 2.5v15"/></svg>',
    ask: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="9" cy="9" r="5.5"/><path d="M13.2 13.2L17 17"/></svg>',
    scale: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.5v15M5 17.5h10M3.5 6h13M3.5 6L1.5 11h4zM16.5 6l-2 5h4z"/></svg>',
    globe: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="10" r="7.2"/><path d="M2.8 10h14.4M10 2.8c4.2 4.4 4.2 10 0 14.4M10 2.8c-4.2 4.4-4.2 10 0 14.4"/></svg>',
    eye: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M1.8 10S4.8 4.5 10 4.5 18.2 10 18.2 10 15.2 15.5 10 15.5 1.8 10 1.8 10z"/><circle cx="10" cy="10" r="2.5"/></svg>',
    eyeOff: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="M1.8 10S4.8 4.5 10 4.5 18.2 10 18.2 10 15.2 15.5 10 15.5 1.8 10 1.8 10z"/><path d="M3.5 16.5l13-13"/></svg>',
    down: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8l4 4 4-4"/></svg>',
    logout: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 17H4V3h4M13 14l4-4-4-4M17 10H8"/></svg>'
  };
  function icon(svg) { var s = h('span', { 'aria-hidden': 'true', class: 'icon' }); s.innerHTML = svg; return s; }

  // Language menu: arrow keys move, Enter chooses, Escape closes.
  var IN_ENGLISH = { hi: 'Hindi', te: 'Telugu', ta: 'Tamil', kn: 'Kannada', ml: 'Malayalam', bn: 'Bengali', mr: 'Marathi' };
  function langMenu() {
    var items = window.LANGS.map(function (l) {
      return h('button', { type: 'button', role: 'menuitemradio', tabindex: '-1', lang: l[0], 'aria-checked': String(l[0] === S.lang), onclick: function () {
        setLang(l[0]);
        var again = document.querySelector('.lang-btn'); if (again) again.focus();
      } }, [h('span', { class: 'lang-own', text: l[1] }), IN_ENGLISH[l[0]] ? h('span', { class: 'lang-en', lang: 'en', text: IN_ENGLISH[l[0]] }) : null]);
    });
    var list = h('div', { class: 'lang-list', role: 'menu', 'aria-label': t('uiLang'), hidden: true }, items);
    var btn = h('button', { class: 'lang-btn', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': t('uiLang') + ': ' + LABEL[S.lang], onclick: function () { open(list.hidden); } },
      [icon(ICON.globe), h('span', { class: 'lang-now', text: LABEL[S.lang] }), icon(ICON.down)]);
    function outside(e) { if (!box.contains(e.target)) open(false); }
    function open(yes) {
      list.hidden = !yes; btn.setAttribute('aria-expanded', String(yes));
      document[yes ? 'addEventListener' : 'removeEventListener']('pointerdown', outside);
      if (yes) items.filter(function (x) { return x.getAttribute('aria-checked') === 'true'; })[0].focus();
    }
    var box = h('div', { class: 'lang-menu', onkeydown: function (e) {
      if (e.key === 'ArrowDown' && list.hidden) { e.preventDefault(); open(true); return; }
      if (list.hidden) return;
      var at = items.indexOf(document.activeElement), n = items.length;
      var to = { ArrowDown: (at + 1) % n, ArrowUp: (at - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
      if (to != null) { e.preventDefault(); items[to].focus(); }
      else if (e.key === 'Escape') { open(false); btn.focus(); }
      else if (e.key === 'Tab') open(false);
    } }, [btn, list]);
    return box;
  }

  function brand() { return h('a', { class: 'brand', href: S.token ? '#/dashboard' : '#/home' }, [h('img', { class: 'brand-mark', src: '/favicon.svg?v=2', alt: '', width: '32', height: '32' }), 'ClearArtham']); }
  function loading() { return h('p', { class: 'working', role: 'status', text: t('working') }); }
  function errorBox(e, retry) {
    return h('div', { class: 'msg err', role: 'alert' }, [h('span', { text: e.message }), retry ? h('button', { class: 'btn secondary small', type: 'button', text: t('retry'), onclick: retry }) : null]);
  }

  // ---- public pages ----------------------------------------------------
  var REPO = 'https://github.com/Dhanush0720/nyaya-rag';
  function link(href, text, cls) {
    var out = href.charAt(0) !== '#';
    return h('a', { href: href, class: cls, text: text, target: out ? '_blank' : false, rel: out ? 'noopener' : false });
  }
  function docLine(no, text) {
    return h('div', { class: 'line' }, [h('span', { class: 'margin' }, [h('span', { class: 'no', text: no })]), h('span', { class: 'clause' }, [h('span', { class: 'ink', text: text })])]);
  }

  // One contract sentence, and the same sentence with only the name changed.
  var SWAP = { en: ['Ramesh', 'Rahim'], hi: ['रमेश', 'रहीम'], te: ['రమేష్', 'రహీమ్'], ta: ['ரமேஷ்', 'ரஹீம்'], kn: ['ರಮೇಶ್', 'ರಹೀಮ್'], ml: ['രമേശ്', 'റഹീം'], bn: ['রমেশ', 'রহিম'], mr: ['रमेश', 'रहीम'] };
  function swapDemo() {
    var open = window.SAMPLE[S.lang].open, pair = SWAP[S.lang], at = open.indexOf(pair[0]);
    return h('div', { class: 'demo-swap' }, pair.map(function (name) {
      return h('p', null, at < 0 ? [name] : [open.slice(0, at), h('mark', { text: name }), open.slice(at + pair[0].length)]);
    }));
  }
  // Small pictures of the real screens, made from the sample contract.
  function demoSummary() {
    var c = window.SAMPLE[S.lang].clauses;
    return h('p', { class: 'answer' }, [0, 3].reduce(function (kids, i) { return kids.concat([c[i] + ' ', h('span', { class: 'cite', text: String(i + 1) }), ' ']); }, []));
  }
  function demoReview() {
    var c = window.SAMPLE[S.lang].clauses;
    return h('div', null, [[4, 'high'], [6, 'medium'], [0, 'low']].map(function (x) {
      return h('div', { class: 'demo-risk ' + x[1] }, [h('span', { class: 'cite', text: String(x[0] + 1) }), h('span', { text: c[x[0]] }), h('span', { class: 'risk', text: t('risk_' + x[1]) })]);
    }));
  }
  function demoNumber() {
    var c = window.SAMPLE[S.lang].clauses[0], m = /[\d,]{4,}|[०-९]{4,}|[০-৯]{4,}/.exec(c), right = m ? m[0] : '', wrong = right.replace(/[5५৫]/, function (d) { return { '5': '8', '५': '८', '৫': '৮' }[d]; });
    return h('div', null, [h('p', { class: 'answer', text: c.replace(right, wrong) }), h('p', { class: 'msg err', text: t('checkNumbers') + ' ' + wrong })]);
  }

  function siteHeader() {
    var onSignin = location.hash && !/^#\/(home|privacy|register)/.test(location.hash);
    return h('header', { class: 'site-top' }, [
      brand(),
      h('nav', { 'aria-label': 'Main' }, [link('#/home/how', t('nHow')), link('#/home/languages', t('langCount')), link('#/home/tested', t('nTested'))]),
      h('div', { class: 'account' }, [
        langMenu(),
        S.token ? h('a', { class: 'btn ghost small to-app', href: '#/dashboard', 'aria-label': t('dashboard') }, [icon(ICON.home), h('span', { text: t('dashboard') })]) : onSignin ? null : link('#/signin', t('signin'), 'btn ghost small')
      ])
    ]);
  }

  function siteFooter() {
    function col(title, items) { return h('div', null, [h('h2', { text: title }), h('ul', null, items.map(function (x) { return h('li', null, [x]); }))]); }
    return h('footer', { class: 'site-foot' }, [
      h('div', { class: 'foot-cols' }, [
        h('div', { class: 'foot-about' }, [
          brand()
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

  function docHead(doc) { return [h('p', { class: 'sheet-title', text: doc.title }), h('p', { class: 'sheet-open', text: doc.open })]; }

  // A contract in another language, and real questions from the test set. Choosing one marks its clause.
  function sampleDesk() {
    var mine = window.SAMPLE[S.lang], docLang = S.lang === 'te' ? 'en' : 'te', doc = window.SAMPLE[docLang];
    var lines = doc.clauses.map(function (c, i) { return docLine(String(i + 1), c); });
    var sheet = h('div', { class: 'sheet', lang: docLang, role: 'region', 'aria-label': doc.title }, docHead(doc).concat(lines));
    var out = h('div', { class: 'sample-answer', 'aria-live': 'polite' });
    var asks = mine.ask.map(function (q) {
      return h('button', { type: 'button', text: q[0], onclick: function () { choose(q); } });
    });
    function choose(q) {
      asks.forEach(function (b, i) { b.setAttribute('aria-pressed', String(mine.ask[i] === q)); });
      lines.forEach(function (l, i) { l.classList.toggle('used', i === q[1]); l.classList.toggle('now', i === q[1]); });
      if (q[1] == null) { out.replaceChildren(h('p', { class: 'msg info', text: t('notFound') })); return; }
      var line = lines[q[1]];
      function toLine() { line.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
      out.replaceChildren(h('p', { class: 'answer' }, [mine.clauses[q[1]] + ' ', h('button', { class: 'cite', type: 'button', text: String(q[1] + 1), 'aria-label': t('sources') + ' ' + (q[1] + 1), onclick: toLine })]));
    }
    choose(mine.ask[0]);
    return h('div', { class: 'sample' }, [
      h('div', { class: 'sample-side' }, [h('h2', { text: t('pickQ') }), h('div', { class: 'sample-asks' }, asks), out]),
      h('div', { class: 'sample-doc' }, [h('p', { class: 'muted', text: t('sample') + ', ' + LABEL[docLang] }), sheet])
    ]);
  }

  // The hero reads a contract aloud, so to speak: each clause arrives in another script and the
  // highlighter sweeps over it, leaving the same clause in the visitor's language.
  var PAUSE = { en: 'Pause animation', hi: 'एनिमेशन रोकें', te: 'యానిమేషన్ ఆపండి', ta: 'அசைவை நிறுத்து', kn: 'ಅನಿಮೇಷನ್ ನಿಲ್ಲಿಸಿ', ml: 'ആനിമേഷൻ നിർത്തുക', bn: 'অ্যানিমেশন থামান', mr: 'अ‍ॅनिमेशन थांबवा' };
  function heroStory() {
    var mine = window.SAMPLE[S.lang].clauses, still = matchMedia('(prefers-reduced-motion: reduce)').matches, paused = still, i = 0, timer;
    var others = window.LANGS.map(function (l) { return l[0]; }).filter(function (l) { return l !== S.lang; });
    function from(n) { return others[(n * 3 + 1) % others.length]; }
    function pair(cls, n, marked) {
      function side(c, lang) {
        return h('span', { class: c, lang: lang }, [marked ? h('span', { class: 'swap-lang', text: LABEL[lang] }) : null, h('span', { class: 'swap-words', text: window.SAMPLE[lang].clauses[n] })]);
      }
      return h('div', { class: 'wipe ' + cls }, [side('was', from(n)), side('is', S.lang)]);
    }
    var rows = mine.map(function (c, n) { return pair('hero-row', n); });
    // The short clauses are read out one by one; the long ones change only in the background.
    var STEPS = [[0, 2], [3], [1, 4], [6], [7, 5]];
    // Every clause is laid out unseen in the same place, so the page never jumps when a longer one arrives.
    var live = h('div', { class: 'hero-live', 'aria-hidden': 'true' }, STEPS.map(function (x) { var p = pair('hero-now', x[0], true); p.classList.add('size'); return p; }));
    var stop = h('button', { class: 'hero-pause', type: 'button', 'aria-label': PAUSE[S.lang], title: PAUSE[S.lang], 'aria-pressed': 'false', onclick: function () {
      paused = !paused; stop.setAttribute('aria-pressed', String(paused)); clearTimeout(timer); if (!paused) next();
    } });
    function show(n) { var p = pair('hero-now', n, true); var old = live.querySelector('.hero-now:not(.size)'); if (old) old.remove(); live.appendChild(p); return p; }
    function next() {
      if (i === STEPS.length) { i = 0; rows.forEach(function (x) { x.classList.remove('done'); }); }
      var step = STEPS[i++], p = show(step[0]);
      timer = setTimeout(function () {
        p.classList.add('done'); step.forEach(function (n) { rows[n].classList.add('done'); });
        timer = setTimeout(wait, 3000);
      }, 1500);
    }
    function wait() { if (!live.isConnected) return; if (document.hidden) timer = setTimeout(wait, 1000); else next(); }
    if (still) { show(0).classList.add('done'); } else next();
    return { rows: h('div', { class: 'hero-rows', 'aria-hidden': 'true' }, rows), live: h('div', { class: 'hero-story' }, [live, still ? null : stop]) };
  }

  function homeView() {
    var story = heroStory();
    document.title = 'ClearArtham | ' + t('headline');
    function step(title, text) { return h('li', null, [h('h3', { text: title }), h('p', { text: text })]); }
    function does(title, text, demo) { return h('li', null, [h('div', { class: 'demo' }, [demo]), h('h3', { text: title }), h('p', { text: text })]); }
    function result(text, value) { return h('tr', null, [h('th', { scope: 'row', text: text }), h('td', { text: value })]); }
    return sitePage('home', [
      h('section', { class: 'hero' }, [
        story.rows,
        h('div', null, [h('h1', { text: t('headline') }), h('p', { class: 'lede', text: t('sub') })]),
        h('div', { class: 'hero-do' }, [S.token ? link('#/dashboard', t('dashboard'), 'btn') : link('#/register', t('register'), 'btn'), link('#/home/how', t('nHow'), 'btn ghost')]),
        story.live
      ]),
      sampleDesk(),
      h('section', { class: 'band', id: 'how' }, [h('h2', { text: t('nHow') }), h('ol', { class: 'steps' }, [
        step(t('upload'), t('s1')), step(t('question'), t('s2')), step(t('s3t'), t('s3'))
      ])]),
      h('section', { class: 'band', id: 'does' }, [h('h2', { text: t('also') }), h('ul', { class: 'does' }, [
        does(t('review'), t('fRev'), demoReview()), does(t('summary'), t('fSum'), demoSummary()),
        does(t('numT'), t('fNum'), demoNumber()), does(t('audit'), t('auditSub'), swapDemo())
      ])]),
      // Each language in its own script. Choosing one switches the site, and the clause below, to it.
      h('section', { class: 'band', id: 'languages' }, [h('h2', { text: t('langCount') }), h('div', null, [
        h('div', { class: 'scripts', role: 'group', 'aria-label': t('uiLang') }, window.LANGS.map(function (l) {
          return h('button', { type: 'button', lang: l[0], 'aria-pressed': String(l[0] === S.lang), onclick: function () {
            setLang(l[0]);
            var again = document.querySelector('.scripts [lang="' + l[0] + '"]'); if (again) again.focus({ preventScroll: true });
          } }, [h('span', { text: l[1] })]);
        })),
        h('p', { class: 'scripts-line', text: window.SAMPLE[S.lang].clauses[1] })
      ])]),
      h('section', { class: 'band', id: 'tested' }, [h('h2', { text: t('nTested') }), h('div', null, [
        h('table', { class: 'results' }, [h('caption', { text: t('rT') }), h('tbody', null, [result(t('r1'), '96.6%'), result(t('r2'), '97.9%'), result(t('r3'), '80 / 80'), result(t('r4'), '40 / 40')])]),
        h('p', { class: 'muted', text: t('rN') }),
        link(REPO + '/blob/main/docs/Nyaya_RAG_Project_Report.pdf', t('report'))
      ])])
    ]);
  }

  // Written like the contracts in the app: numbered clauses, with the one that matters highlighted.
  function privacyView() {
    document.title = t('privacy') + ' | ClearArtham';
    return sitePage('privacy', [
      h('div', { class: 'privacy-top' }, [h('div', null, [h('h1', { text: t('privacy') }), h('p', null, [h('mark', { text: t('p0') })])])]),
      h('ol', { class: 'privacy-page' }, ['p1', 'p2', 'p3', 'p4'].map(function (k, i) {
        return h('li', null, [h('span', { class: 'no', 'aria-hidden': 'true', text: String(i + 1) }), h('div', null, [h('h2', { text: t(k + 't') }), h('p', { text: t(k) })])]);
      }))
    ]);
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

  // Password box with a button that shows what was typed. "extra" sits beside the label.
  var SHOW_PW = { en: 'Show password', hi: 'पासवर्ड दिखाएँ', te: 'పాస్‌వర్డ్ చూపించు', ta: 'கடவுச்சொல்லைக் காட்டு', kn: 'ಪಾಸ್‌ವರ್ಡ್ ತೋರಿಸಿ', ml: 'പാസ്‌വേഡ് കാണിക്കുക', bn: 'পাসওয়ার্ড দেখান', mr: 'पासवर्ड दाखवा' };
  function passField(input, label, extra) {
    var eye = h('button', { class: 'pw-eye', type: 'button', 'aria-label': SHOW_PW[S.lang], title: SHOW_PW[S.lang], 'aria-pressed': 'false', onclick: function () {
      var shown = input.type === 'password';
      input.type = shown ? 'text' : 'password'; eye.setAttribute('aria-pressed', String(shown));
      eye.replaceChildren(icon(shown ? ICON.eyeOff : ICON.eye));
    } }, [icon(ICON.eye)]);
    return h('div', { class: 'field pw' }, [h('label', { for: input.id, text: label }), h('div', { class: 'pw-box' }, [input, eye]), extra]);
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
      passField(pass, t('newPassword')),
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
      passField(pass, reg ? t('newPassword') : t('password'), reg ? null : h('button', { class: 'link-btn', type: 'button', text: t('forgot'), onclick: function () { S.resetEmail = email.value.trim(); setAuthMode('forgot'); } })),
      S.notice ? h('div', { class: 'msg good', role: 'status', text: S.notice }) : null,
      err, btn
    ]);
    if (resetting) form = resetForm();

    var toggleBtn = h('button', { class: 'link-btn', type: 'button',
      text: resetting ? t('backSignin') : reg ? t('toSignin') : t('toRegister'),
      onclick: function () { setAuthMode(reg || resetting ? 'signin' : 'register'); }
    });

    var story = heroStory();
    return sitePage('auth', [story.rows, h('div', { class: 'auth-side' }, [h('p', { class: 'auth-line', text: t('headline') }), story.live]), h('div', { class: 'auth-card' }, [
      h('h1', { text: resetting ? t('resetPw') : reg ? t('register') : t('signin') }),
      resetting ? h('p', { class: 'muted', text: S.authMode === 'reset' ? S.resetEmail : t('forgotSub') }) : null,
      form,
      reg ? h('p', { class: 'muted small-text' }, [t('p0') + ' ', link('#/privacy', t('privacy'))]) : null,
      h('p', { class: 'auth-other' }, [toggleBtn])
    ])]);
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
          langMenu(),
          h('button', { class: 'signout', type: 'button', 'aria-label': t('signout'), title: t('signout'), onclick: signOut }, [icon(ICON.logout)])
        ]),
        tabs
      ]),
      h('main', { class: 'page', id: 'main-content' }, content),
      siteFooter()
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
      h('span', { class: 'paper', 'aria-hidden': 'true' }, [icon(ICON.doc)]),
      h('span', { class: 'doc-title', text: t('upload') })
    ])]);
  }
  function deskOf(docs) { return h('ul', { class: 'pages' }, [blankPage()].concat(docs.map(pageOf))); }

  // ---- dashboard -----------------------------------------------------
  // The latest document is open on the desk, ready to work on; older ones are listed below it.
  function clauseLines(ps, max) {
    return ps.slice(0, max).map(function (p, i) { var m = CLAUSE_NO.exec(p.text); return docLine(m ? m[1] : ps.some(function (x) { return CLAUSE_NO.test(x.text); }) ? '' : String(i + 1), m ? m[2] : p.text); });
  }
  function added(d) {
    var when = new Date(typeof d.created === 'number' ? d.created * 1000 : d.created);
    return isNaN(when) ? '' : when.toLocaleDateString(S.lang + '-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function dashNow(d) {
    var page = h('a', { class: 'sheet', href: '#/ask/' + d.id, lang: d.lang, tabindex: '-1', 'aria-hidden': 'true' });
    api('GET', '/api/documents/' + d.id + '/passages').then(function (ps) { fill(page, clauseLines(ps, 6)); }).catch(function () {});
    // The Ask page picks this up once and starts the work, so nothing runs again on reload.
    function start(action, text) { S.pending = { id: d.id, action: action, text: text }; location.hash = '#/ask/' + d.id; }
    var q = h('input', { class: 'input', id: 'dash-q', maxlength: '1000', autocomplete: 'off' });
    return h('section', { class: 'dash-now' }, [
      h('div', { class: 'dash-do' }, [
        h('div', null, [
          h('h2', { lang: d.lang }, [h('a', { href: '#/ask/' + d.id, text: d.title })]),
          h('p', { class: 'dash-meta' }, [h('span', { text: LABEL[d.lang] || d.lang }), h('span', { text: added(d) })])
        ]),
        h('form', { class: 'field', onsubmit: function (e) { e.preventDefault(); var text = q.value.trim(); if (text) start('ask', text); else q.focus(); } }, [
          h('label', { for: 'dash-q', text: t('question') }),
          h('div', { class: 'ask-row' }, [q, h('button', { class: 'btn', type: 'submit', text: t('send') })])
        ]),
        h('div', { class: 'dash-tools' }, [
          h('button', { class: 'btn secondary', type: 'button', text: t('summarize'), onclick: function () { start('summarize'); } }),
          h('button', { class: 'btn secondary', type: 'button', text: t('review'), onclick: function () { start('review'); } })
        ])
      ]),
      h('div', { class: 'dash-doc' }, [page])
    ]);
  }
  function dashEmpty() {
    var doc = window.SAMPLE[S.lang];
    return h('section', { class: 'dash-now' }, [
      h('div', { class: 'dash-do' }, [
        h('h2', { text: t('none') }), h('p', { class: 'dash-lead', text: t('sub') }),
        h('div', { class: 'dash-tools' }, [link('#/documents', t('upload'), 'btn')])
      ]),
      h('div', { class: 'dash-doc', 'aria-hidden': 'true' }, [h('p', { class: 'muted small-text', text: t('sample') }),
        h('div', { class: 'sheet' }, docHead(doc).concat(doc.clauses.slice(0, 4).map(function (c, i) { return docLine(String(i + 1), c); })))])
    ]);
  }
  function dashRow(d) {
    var first = h('span', { class: 'row-clause', lang: d.lang, 'aria-hidden': 'true', text: '\u00a0' });
    api('GET', '/api/documents/' + d.id + '/passages').then(function (ps) {
      var p = ps.filter(function (x) { return CLAUSE_NO.test(x.text); })[0] || ps[0];
      if (p) first.textContent = p.text.replace(CLAUSE_NO, '$2').slice(0, 220);
    }).catch(function () {});
    return h('li', null, [h('a', { href: '#/ask/' + d.id }, [
      h('span', { class: 'row-title', lang: d.lang, text: d.title }), h('span', { class: 'row-lang', text: LABEL[d.lang] || d.lang }),
      first, h('span', { class: 'row-date', text: added(d) })
    ])]);
  }
  function dashboardView() {
    var box = h('div', { class: 'dash', 'aria-live': 'polite' }, [loading()]);
    api('GET', '/api/stats').then(function (s) {
      var docs = s.recent || [], most = s.by_language.length ? s.by_language[0].count : 1;
      function fact(n, label) { return h('div', null, [h('dt', { text: label }), h('dd', { text: String(n) })]); }
      if (!docs.length) { fill(box, [modeNote(), dashEmpty()]); return; }
      fill(box, [
        modeNote(), dashNow(docs[0]),
        h('div', { class: 'dash-rest' }, [
          docs.length > 1 ? h('section', null, [h('h2', { text: t('recent') }), h('ul', { class: 'rows' }, docs.slice(1).map(dashRow))]) : null,
          h('section', { class: 'dash-side' }, [
            h('h2', { text: t('byLang') }),
            h('ul', { class: 'lang-bars' }, s.by_language.map(function (x) {
              return h('li', null, [h('span', { lang: x.lang, text: LABEL[x.lang] || x.lang }), h('span', { class: 'bar', 'aria-hidden': 'true' }, [h('i', { style: 'width:' + 100 * x.count / most + '%' })]), h('span', { class: 'n', text: String(x.count) })]);
            })),
            h('dl', { class: 'dash-facts' }, [
              fact(s.documents, t('docsCount')), fact(s.summaries, t('sumCount')),
              s.grounded_pct == null ? null : fact(s.grounded_pct + '%', t('grounded'))
            ])
          ])
        ])
      ]);
    }).catch(function (e) { box.replaceChildren(errorBox(e, render)); });
    return [h('div', { class: 'dash-head' }, [h('h1', { text: t('dashboard') }), link('#/documents', t('upload'), 'btn')]), box];
  }

  // ---- documents -----------------------------------------------------
  var ADDED = { en: 'Date added', hi: 'जोड़ने की तारीख', te: 'జోడించిన తేదీ', ta: 'சேர்த்த தேதி', kn: 'ಸೇರಿಸಿದ ದಿನಾಂಕ', ml: 'ചേർത്ത തീയതി', bn: 'যোগ করার তারিখ', mr: 'जोडल्याची तारीख' };
  var ALL = { en: 'All', hi: 'सभी', te: 'అన్నీ', ta: 'அனைத்தும்', kn: 'ಎಲ್ಲಾ', ml: 'എല്ലാം', bn: 'সব', mr: 'सर्व' };
  function documentsView() {
    var msg = h('div', { class: 'msg err hidden', role: 'alert', 'aria-live': 'assertive' });
    var title = h('input', { class: 'input', id: 'd-title', maxlength: '200', placeholder: t('titleHint') });
    var type = h('input', { class: 'input', id: 'd-type', maxlength: '60', placeholder: t('typeHint') });
    var lang = h('select', { class: 'input', id: 'd-lang' }, [h('option', { value: '', text: t('auto') })].concat(DOC_LANGS.map(function (c) { return h('option', { value: c, text: LABEL[c] || c }); })));
    var file = h('input', { id: 'd-file', type: 'file', accept: '.txt,.pdf,.docx' });
    var text = h('textarea', { id: 'd-text', rows: '6' });
    var btn = h('button', { class: 'btn', type: 'submit' }, [h('span', { text: t('add') })]);
    var list = h('div', null, [loading()]);

    // One source at a time: once a file is chosen, the paste page goes away until the file is removed.
    var fileName = h('span', { class: 'drop-name', text: '.txt, .pdf, .docx' });
    var drop = h('div', { class: 'drop' }, [icon(ICON.doc), h('label', { for: 'd-file', text: t('chooseFile').replace(/\s*\(.*\)\s*$/, '') }), fileName, file]);
    var unpick = h('button', { class: 'btn secondary small hidden', type: 'button', text: t('remove'), onclick: function () { file.value = ''; picked(); file.focus(); } });
    var paste = h('div', { class: 'field' }, [h('label', { for: 'd-text', text: t('orPaste') }), h('div', { class: 'sheet write' }, [h('span', { class: 'margin', 'aria-hidden': 'true', text: '1' }), text])]);
    var autoTitle = '';
    function picked() {
      var f = file.files[0], big = f && f.size > 4 * 1024 * 1024;
      if (big) { msg.textContent = t('tooBig'); file.value = ''; f = null; }
      msg.classList.toggle('hidden', !big);
      fileName.textContent = f ? f.name : '.txt, .pdf, .docx';
      drop.classList.toggle('has-file', !!f);
      unpick.classList.toggle('hidden', !f); paste.classList.toggle('hidden', !!f);
      if (title.value === autoTitle) title.value = autoTitle = f ? f.name.replace(/\.\w+$/, '').slice(0, 200) : '';
    }
    file.addEventListener('change', picked);
    ['dragenter', 'dragover'].forEach(function (n) { drop.addEventListener(n, function () { drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (n) { drop.addEventListener(n, function () { drop.classList.remove('over'); }); });

    var only = '';   // language filter
    function showList(docs) {
      if (!docs.length) { list.replaceChildren(h('p', { class: 'muted', text: t('none') })); return; }
      var count = {}; docs.forEach(function (d) { count[d.lang] = (count[d.lang] || 0) + 1; });
      if (!count[only]) only = '';
      function chip(code, label, n) {
        return h('button', { type: 'button', lang: code || S.lang, 'aria-pressed': String(code === only), onclick: function () {
          only = code; showList(docs); list.querySelector('[aria-pressed="true"]').focus();
        } }, [h('span', { text: label }), h('span', { class: 'n', text: String(n) })]);
      }
      fill(list, [
        Object.keys(count).length > 1 ? h('div', { class: 'chips', role: 'group', 'aria-label': t('language') }, [chip('', ALL[S.lang], docs.length)].concat(Object.keys(count).map(function (c) { return chip(c, LABEL[c] || c, count[c]); }))) : null,
        h('table', { class: 'doc-table' }, [
          h('thead', null, [h('tr', null, [t('docTitle'), t('type'), t('language'), ADDED[S.lang]].map(function (x) { return h('th', { scope: 'col', text: x }); }).concat([h('td')]))]),
          h('tbody', null, docs.filter(function (d) { return !only || d.lang === only; }).map(function (d) {
            return h('tr', null, [
              h('td', { class: 'c-title' }, [h('a', { href: '#/ask/' + d.id, lang: d.lang, text: d.title })]),
              h('td', { class: 'c-type', text: d.doc_type || '' }),
              h('td', { class: 'c-lang', text: LABEL[d.lang] || d.lang }),
              h('td', { class: 'c-date', text: added(d) }),
              h('td', { class: 'c-del' }, [h('button', { class: 'btn danger small', type: 'button', text: t('remove'), 'aria-label': t('remove') + ': ' + d.title, onclick: function () {
                if (confirm(t('confirmDelete') + '\n' + d.title)) api('DELETE', '/api/documents/' + d.id).then(loadList).catch(function (e) { list.prepend(errorBox(e)); });
              } })])
            ]);
          }))
        ])
      ]);
    }
    function loadList() {
      api('GET', '/api/documents').then(showList).catch(function (e) { list.replaceChildren(errorBox(e, loadList)); });
    }
    loadList();

    var form = h('form', { class: 'add-doc', onsubmit: function (e) {
      e.preventDefault(); msg.classList.add('hidden'); btn.disabled = true;
      btn.querySelector('span').textContent = t('working');
      var fd = new FormData();
      fd.append('title', title.value); fd.append('lang', lang.value); fd.append('doc_type', type.value); fd.append('text', text.value);
      if (file.files[0]) fd.append('file', file.files[0]);
      api('POST', '/api/documents', fd, true).then(function (r) { location.hash = '#/ask/' + r.id; })
        .catch(function (x) { msg.textContent = x.message; msg.classList.remove('hidden'); btn.disabled = false; btn.querySelector('span').textContent = t('add'); });
    } }, [
      h('div', { class: 'add-source' }, [h('h2', { text: t('upload') }), drop, unpick, paste]),
      h('div', { class: 'add-about' }, [
        h('div', { class: 'field' }, [h('label', { for: 'd-title', text: t('docTitle') }), title]),
        h('div', { class: 'field' }, [h('label', { for: 'd-type', text: t('type') }), type]),
        h('div', { class: 'field' }, [h('label', { for: 'd-lang', text: t('docLang') }), lang]),
        msg, btn
      ])
    ]);
    return [h('h1', { text: t('documents') }), modeNote(), form, h('section', { class: 'library' }, [h('h2', { text: t('recent') }), list])];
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

  var HINT = {
    en: 'Answers appear here. Press a yellow number to see its clause on the page.',
    hi: 'उत्तर यहाँ दिखेंगे। पृष्ठ पर संबंधित धारा देखने के लिए पीली संख्या दबाएँ।',
    te: 'జవాబులు ఇక్కడ కనిపిస్తాయి. పేజీలో ఆ నిబంధనను చూడటానికి పసుపు సంఖ్యను నొక్కండి.',
    ta: 'பதில்கள் இங்கே தோன்றும். பக்கத்தில் அந்தப் பிரிவைக் காண மஞ்சள் எண்ணை அழுத்தவும்.',
    kn: 'ಉತ್ತರಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ. ಪುಟದಲ್ಲಿ ಆ ಷರತ್ತನ್ನು ನೋಡಲು ಹಳದಿ ಸಂಖ್ಯೆಯನ್ನು ಒತ್ತಿ.',
    ml: 'ഉത്തരങ്ങൾ ഇവിടെ കാണാം. പേജിൽ ആ വ്യവസ്ഥ കാണാൻ മഞ്ഞ നമ്പർ അമർത്തുക.',
    bn: 'উত্তর এখানে দেখা যাবে। পৃষ্ঠায় সেই ধারা দেখতে হলুদ সংখ্যায় চাপ দিন।',
    mr: 'उत्तरे येथे दिसतील. पृष्ठावर ते कलम पाहण्यासाठी पिवळा क्रमांक दाबा.'
  };
  function workspaceView(docId) {
    var ansLang = S.lang, todo = S.pending; S.pending = null;
    // Answers stay until sign-out or reload, so changing page or language does not cost another Gemini request.
    var log = docId ? (S.log[docId] = S.log[docId] || []) : [];
    var out = h('div', { class: 'log', 'aria-live': 'polite' });
    var desk = h('div', { class: 'stack' }, [loading()]);
    var sheet = h('div', { class: 'sheet', tabindex: '0', role: 'region', 'aria-label': t('sources') });
    var lines = {};   // passage index in the document -> its line on the sheet
    var labels = {};  // passage index -> what its margin shows

    function lineFor(p, i, all) {
      var m = CLAUSE_NO.exec(p.text);
      var numbered = all.some(function (x) { return CLAUSE_NO.test(x.text); });
      labels[p.idx] = m ? m[1] : numbered ? '¶' : String(i + 1);
      var el = h('div', { class: 'line', tabindex: '-1' }, [
        h('span', { class: 'margin' }, [h('span', { class: 'no', text: labels[p.idx] })]),
        h('span', { class: 'clause' }, [h('span', { class: 'ink', text: m ? m[2] : p.text })])
      ]);
      lines[p.idx] = el;
      return el;
    }

    // One question, summary or review, with the clauses it used.
    function entry(item, docLang) {
      var r = item.result, used = {}, at = {};
      (r.passages || []).forEach(function (p) { at[p.n] = p; });
      function mark() {
        Object.keys(lines).forEach(function (i) { lines[i].classList.remove('used', 'now'); });
        Object.keys(used).forEach(function (n) { if (at[n] && lines[at[n].idx]) lines[at[n].idx].classList.add('used'); });
      }
      function cite(n) {
        var p = at[n], label = p && labels[p.idx] || String(n);
        return h('button', { class: 'cite', type: 'button', text: label, 'aria-label': t('sources') + ' ' + label, onclick: function (e) {
          var el = p && lines[p.idx]; if (!el) return;
          mark(); el.classList.add('now');
          if (matchMedia('(max-width: 900px)').matches) { quote(e.target, p, label); return; }
          // Moves the contract, and the page only when the clause is off screen.
          el.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
          el.focus({ preventScroll: true });
        } });
      }
      // On a phone the contract is far below, so the clause opens under the answer instead.
      function quote(btn, p, label) {
        var host = btn.closest('.finding') || box, old = box.querySelector('.quote'), same = old && old.dataset.n === String(p.n) && old.parentNode === host;
        if (old) old.remove();
        if (!same) host.appendChild(h('blockquote', { class: 'quote', lang: docLang, 'data-n': String(p.n) }, [h('mark', { text: p.text })]));
      }
      var title = item.action === 'ask' ? item.question : t(item.action === 'review' ? 'review' : 'summary');
      var kids = [h('h2', { text: title })];
      if (r.message) kids.push(h('p', { class: 'msg info', text: t('needsKey') }));
      else if (item.action === 'review') {
        var order = { high: 0, medium: 1, low: 2 };
        r.items.forEach(function (it) { used[it.clause] = true; });
        r.items.slice().sort(function (x, y) { return order[x.risk] - order[y.risk]; }).forEach(function (it) {
          kids.push(h('div', { class: 'finding ' + it.risk }, [
            h('div', { class: 'finding-head' }, [h('strong', { lang: item.lang, text: it.title }), it.clause ? cite(it.clause) : null, h('span', { class: 'risk', text: t('risk_' + it.risk) })]),
            h('p', { lang: item.lang, text: it.note.replace(/\s*\[\d+\]/g, '') })
          ]));
        });
        if (!r.items.length) kids.push(h('p', { class: 'muted', text: t('none') }));
      } else if (r.not_found) kids.push(h('p', { class: 'msg info', text: t('notFound') }));
      else {
        var body = h('p', { class: 'answer', lang: item.lang });
        (r.answer.match(/\[\d+\]/g) || []).forEach(function (x) { used[x.slice(1, -1)] = true; });
        renderCited(body, r.answer, cite);
        kids.push(body, h('p', { class: 'muted small-text', text: r.grounding.cited + '/' + r.grounding.sentences + ' ' + t('cited') }));
        if ((r.grounding.unknown_numbers || []).length) kids.push(h('p', { class: 'msg err', role: 'alert', text: t('checkNumbers') + ' ' + r.grounding.unknown_numbers.join(', ') }));
      }
      var box = h('section', { class: 'entry' }, kids);
      return { el: box, mark: mark };
    }

    function build(doc, docs, passages) {
      var sumBtn = h('button', { class: 'btn secondary', type: 'button', text: t('summarize') });
      var revBtn = h('button', { class: 'btn secondary', type: 'button', text: t('review') });
      var q = h('input', { class: 'input', id: 'q', maxlength: '1000', autocomplete: 'off' });
      var askBtn = h('button', { class: 'btn', type: 'submit', text: t('send') });
      var all = [sumBtn, revBtn, askBtn];
      var hint = h('p', { class: 'log-hint', text: HINT[S.lang] });
      function run(action, question) {
        var lang = ansLang, body = { lang: lang };
        if (question) body.question = question;
        var wait = h('section', { class: 'entry' }, [question ? h('h2', { text: question }) : null, loading()]);
        out.querySelectorAll('.failed').forEach(function (x) { x.remove(); });
        hint.remove(); out.prepend(wait);
        all.forEach(function (b) { b.disabled = true; });
        api('POST', '/api/documents/' + doc.id + '/' + action, body).then(function (r) {
          var item = { action: action, question: question, lang: lang, result: r }, e = entry(item, doc.lang);
          log.unshift(item); wait.replaceWith(e.el); e.mark();
          if (action === 'ask' && q.value.trim() === question) q.value = '';
        }).catch(function (e) { wait.classList.add('failed'); wait.replaceChildren(errorBox(e, function () { run(action, question); })); })
          .then(function () { all.forEach(function (b) { b.disabled = false; }); });
      }
      sumBtn.addEventListener('click', function () { run('summarize'); });
      revBtn.addEventListener('click', function () { run('review'); });
      var form = h('form', { class: 'field', onsubmit: function (e) {
        e.preventDefault(); var text = q.value.trim(); if (askBtn.disabled) return; if (text) run('ask', text); else q.focus();
      } }, [h('label', { for: 'q', text: t('question') }), h('div', { class: 'ask-row' }, [q, askBtn])]);
      var pick = h('select', { class: 'input', id: 'ans-lang', onchange: function (e) { ansLang = e.target.value; } }, window.LANGS.map(function (l) {
        return h('option', { value: l[0], text: l[1], selected: l[0] === ansLang });
      }));
      var other = docs.length > 1 ? h('div', { class: 'field ws-other' }, [h('label', { for: 'ws-doc', text: t('selectDoc') }), h('select', { class: 'input', id: 'ws-doc', onchange: function (e) { location.hash = '#/ask/' + e.target.value; } }, docs.map(function (d) {
        return h('option', { value: d.id, text: d.title, selected: d.id === doc.id });
      }))]) : null;
      fill(sheet, passages.map(lineFor));
      sheet.lang = doc.lang;
      var old = log.map(function (item) { return entry(item, doc.lang); });
      fill(out, old.length ? old.map(function (e) { return e.el; }) : [hint]);
      if (old.length) old[0].mark();
      desk.replaceChildren(
        h('div', { class: 'ws-head' }, [
          h('div', null, [h('h1', { text: doc.title, lang: doc.lang }), h('p', { class: 'dash-meta' }, [h('span', { text: LABEL[doc.lang] || doc.lang }), h('span', { text: added(doc) })])]),
          other
        ]),
        h('div', { class: 'workspace' }, [
          h('div', { class: 'ws-do' }, [
            h('div', { class: 'ws-ask' }, [form, h('div', { class: 'tools' }, [sumBtn, revBtn, h('div', { class: 'field' }, [h('label', { for: 'ans-lang', text: t('answerLang') }), pick])])]),
            out
          ]),
          h('div', { class: 'ws-doc' }, [sheet])
        ])
      );
      if (todo && todo.id === doc.id) {
        if (todo.action === 'ask') q.value = todo.text;
        run(todo.action, todo.text);
      }
    }

    api('GET', '/api/documents').then(function (docs) {
      if (!docId) {
        fill(desk, docs.length ? [h('h1', { text: t('selectDoc') }), h('div', { class: 'desk' }, [deskOf(docs)])] : [h('h1', { text: t('workspace') }), dashEmpty()]);
        return;
      }
      var doc = docs.filter(function (d) { return d.id === docId; })[0];
      if (!doc) throw new Error(t('loadFail'));
      return api('GET', '/api/documents/' + docId + '/passages').then(function (ps) { build(doc, docs, ps); });
    }).catch(function (e) { desk.replaceChildren(errorBox(e, render)); });

    return [modeNote(), desk];
  }

  // ---- audit ---------------------------------------------------------
  function auditView() {
    var box = h('div', { class: 'stack', 'aria-live': 'polite' });
    var problem = h('div', { class: 'audit-problem', 'aria-live': 'assertive' });
    var ran = h('span', { class: 'muted' });
    var btn = h('button', { class: 'btn', type: 'button', text: t('runAudit') });

    // "After a swap ▬▬▬ 25% (1/4)"
    function measure(label, value, count, cls) {
      var p = value == null ? null : Math.round(value * 100);
      return h('div', { class: 'measure ' + (cls || '') }, [
        h('dt', { text: label }),
        h('dd', null, [
          h('span', { class: 'bar', 'aria-hidden': 'true' }, [h('i', { style: 'width:' + (p || 0) + '%' })]),
          h('span', { class: 'value', text: p == null ? '–' : p + '%' + (count ? ' (' + count + ')' : '') })
        ])
      ]);
    }
    function status(s) {
      var map = { ok: ['ok', t('withinLimit')], review: ['review', t('review2')], no_pairs: ['na', t('noPairs')], no_data: ['na', t('noData')], needs_gemini: ['na', t('needsGemini')] };
      var m = map[s] || ['na', s]; return h('span', { class: 'badge ' + m[0], text: m[1] });
    }
    // The swap only matters if it changes more than the same document run twice, so both bars sit together.
    function swapRow(c) {
      function of(rate) { return Math.round(rate * c.tested) + '/' + c.tested; }
      return h('li', { class: 'result' }, [
        h('div', { class: 'result-head' }, [h('h3', { text: t('a_' + c.attribute) }), status(c.status)]),
        c.flip_rate == null ? null : h('dl', null, [
          measure(t('flip'), c.flip_rate, of(c.flip_rate), c.status === 'review' ? 'bad' : ''),
          c.control_rate == null ? null : measure(t('control'), c.control_rate, of(c.control_rate), 'plain'),
          c.facts_changed == null ? null : h('div', { class: 'measure' }, [h('dt', { text: t('facts') }), h('dd', null, [h('span', { class: 'value', text: c.facts_changed + '/' + c.tested })])])
        ])
      ]);
    }
    function langRow(r) {
      return h('li', { class: 'result' }, [
        h('div', { class: 'result-head' }, [h('h3', { lang: r.lang, text: LABEL[r.lang] || r.lang }), h('span', { class: 'muted', text: t('docsCol') + ': ' + r.docs })]),
        h('dl', null, [measure(t('recall'), r.recall_at_5), measure(t('groundedCol'), r.grounded_ratio)])
      ]);
    }
    function show(a) {
      if (!a || !a.quality) { fill(box, [h('p', { class: 'muted', text: t('runFirst') })]); return; }
      var q = a.quality, order = { review: 0, ok: 1 };
      function rank(c) { return c.status in order ? order[c.status] : 2; }
      ran.textContent = added(a);
      fill(box, [h('div', { class: 'results-card' }, [
        h('section', null, [h('h2', { text: t('cf') }), h('p', { class: 'muted', text: t('changed') }),
          h('ul', null, (a.counterfactual || []).slice().sort(function (x, y) { return rank(x) - rank(y); }).map(swapRow))]),
        h('section', null, [h('h2', { text: t('quality') }),
          q.gap && q.gap.points > 0 ? h('p', { class: 'muted', text: t('gap') + ': ' + q.gap.points + '% (' + (LABEL[q.gap.best] || q.gap.best) + ', ' + (LABEL[q.gap.worst] || q.gap.worst) + ')' }) : null,
          (q.by_language || []).length ? h('ul', null, q.by_language.map(langRow)) : h('p', { class: 'muted', text: t('none') })])
      ])]);
    }
    fill(box, [loading()]);
    api('GET', '/api/audit/latest').then(show).catch(function (e) { box.replaceChildren(errorBox(e, render)); });
    function run() {
      btn.disabled = true; btn.textContent = t('working'); problem.replaceChildren(); box.classList.add('stale');
      api('POST', '/api/audit/run').then(show)
        .catch(function (e) { problem.replaceChildren(errorBox(e, run)); })   // the last results stay on the page
        .then(function () { btn.disabled = false; btn.textContent = t('runAudit'); box.classList.remove('stale'); });
    }
    btn.addEventListener('click', run);
    return [
      modeNote(),
      h('section', { class: 'dash-now audit-top' }, [
        h('div', { class: 'dash-do' }, [h('h1', { text: t('audit') }), h('p', { class: 'dash-lead', text: t('auditSub') }), h('div', { class: 'audit-run' }, [btn, ran])]),
        h('div', { class: 'audit-demo', 'aria-hidden': 'true' }, [swapDemo()])
      ]),
      problem, box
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
