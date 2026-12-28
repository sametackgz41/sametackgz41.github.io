// Live editor for abdulsametacikgoz.com — loaded only when the page is opened with ?edit.
// Click a text on the page to change it. The side panel edits lists (projects, toolkit, contact), replaces the photo
// and the CV files, switches sections on and off, and goes back to an earlier save.
// "Kaydet" makes one commit with everything that changed, after the owner signs in with GitHub; GitHub Pages then republishes.
(function () {
  'use strict';
  var REPO = 'sametackgz41/sametackgz41.github.io', BRANCH = 'main';
  var API = 'https://api.github.com/repos/' + REPO;
  var FILES = ['texts', 'apps', 'projects', 'toolkit', 'contact', 'settings'];
  var KEY_STORE = 'site-editor-session', AUTH_ORIGIN = 'https://auth.abdulsametacikgoz.com';
  var SITE = window.SITE, root = document.documentElement;
  var shas = {}, dirty = {}, uploads = {}, token = '', canSave = false, rev = 0, busy = false;

  // ---------- small helpers ----------
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var h = function (tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]);
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  };
  var getIn = function (o, path) { return path.split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, o); };
  var setIn = function (o, path, v) {
    var ks = path.split('.'), last = ks.pop();
    ks.forEach(function (k) { if (o[k] == null || typeof o[k] !== 'object') o[k] = {}; o = o[k]; });
    o[last] = v;
  };
  var store = {
    // This tab only (sessionStorage), and dropped once GitHub's expiry time has passed.
    get: function () {
      try { var s = JSON.parse(sessionStorage.getItem(KEY_STORE) || 'null'); return s && s.exp > Date.now() ? s.token : ''; } catch (e) { return ''; }
    },
    set: function (v, expiresIn) {
      try { sessionStorage.setItem(KEY_STORE, JSON.stringify({ token: v, exp: Date.now() + ((expiresIn || 28800) - 60) * 1000 })); } catch (e) {}
    },
    clear: function () { try { sessionStorage.removeItem(KEY_STORE); } catch (e) {} }
  };
  var b64encode = function (str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  var b64decode = function (b64) {
    var bin = atob(b64.replace(/\s/g, ''));
    return new TextDecoder().decode(Uint8Array.from(bin, function (c) { return c.charCodeAt(0); }));
  };
  var gh = function (path, opts) {
    opts = opts || {}; opts.cache = 'no-store';   // GitHub lets browsers reuse answers for a minute; saving needs the newest
    opts.headers = { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token };
    if (opts.body) opts.headers['Content-Type'] = 'application/json';
    return fetch(API + path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.message || r.status); e.status = r.status; throw e; } return j; });
    });
  };
  var lang = function () { return root.lang === 'tr' ? 'tr' : 'en'; };

  // ---------- styles ----------
  document.head.appendChild(h('style', { text: [
    '.ed-on{outline:1px dashed color-mix(in srgb,currentColor 60%,transparent);outline-offset:3px;border-radius:4px;cursor:text}',
    '.ed-on:hover{outline-style:solid}.ed-on:focus{outline:2px solid currentColor;background:var(--accent-soft)}',
    '.side .go::after,.app .go::after{display:none}',   // cards are one big link; while editing, their texts must be clickable
    '.ed-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:100;width:max-content;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:8px;',
    'max-width:calc(100% - 32px);padding:8px 8px 8px 16px;border-radius:999px;background:var(--text);color:var(--bg);box-shadow:0 12px 40px -8px rgba(0,0,0,.5);font:500 .88rem Onest,system-ui,sans-serif}',
    '.ed-bar b{font-weight:600}.ed-bar .ed-hint{opacity:.75}',
    '@media (max-width:720px){.ed-bar .ed-hint{display:none}.ed-bar{padding-left:12px;gap:6px;border-radius:22px}}',
    '@media (min-width:900px){.ed-panel-open .ed-bar{left:calc((100% - 420px) / 2)}}',
    '@media (max-width:899px){.ed-panel-open .ed-bar{display:none}}',
    '.ed-btn{border:0;border-radius:999px;padding:8px 14px;font:600 .85rem Onest,system-ui,sans-serif;cursor:pointer;background:color-mix(in srgb,var(--bg) 18%,transparent);color:inherit}',
    '.ed-btn:hover{background:color-mix(in srgb,var(--bg) 30%,transparent)}.ed-btn.ed-main{background:var(--accent);color:var(--bg)}.ed-btn:disabled{opacity:.45;cursor:default}',
    '.ed-panel{position:fixed;top:0;right:0;bottom:0;z-index:101;width:min(420px,100%);overflow:auto;background:var(--card);color:var(--text);border-left:1px solid var(--line);',
    'box-shadow:-20px 0 50px -20px rgba(0,0,0,.4);padding:20px 18px 120px;font:14px/1.5 Onest,system-ui,sans-serif}',
    '.ed-panel[hidden],.ed-modal[hidden]{display:none}.ed-panel h3{font-size:1.1rem;margin:0 0 12px;display:flex;justify-content:space-between;align-items:center}',
    '.ed-tabs{display:flex;gap:6px;margin-bottom:14px;flex-wrap:wrap}.ed-tabs button{border:1px solid var(--line);background:none;color:var(--text);border-radius:999px;padding:6px 12px;cursor:pointer;font:inherit}',
    '.ed-tabs button.on{background:var(--accent-soft);border-color:var(--accent)}',
    '.ed-item{border:1px solid var(--line);border-radius:14px;padding:12px;margin-bottom:12px;background:var(--bg)}',
    '.ed-item-head{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px;font-weight:600}',
    '.ed-item-head span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.ed-mini{border:1px solid var(--line);background:var(--card);color:var(--text);border-radius:8px;min-width:30px;height:30px;cursor:pointer;font:inherit}',
    '.ed-mini:hover{border-color:var(--accent)}',
    '.ed-panel .ed-note{color:var(--muted);font-size:.82rem;margin:0 0 12px}.ed-panel a{color:var(--accent);font-weight:500}.ed-panel .ed-wide{padding:0 12px}.ed-item .ed-note:last-child{margin:0}.ed-item .ed-wide{margin-top:8px}.ed-item-head .ed-wide{margin-top:0}',
    '.ed-panel label{display:block;font-size:.78rem;color:var(--muted);margin:8px 0 3px}',
    '.ed-panel input,.ed-panel textarea,.ed-panel select,.ed-modal input{width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--text);font:inherit}',
    '.ed-panel .ed-check{display:flex;align-items:center;gap:12px;min-height:48px;margin:0;border-bottom:1px solid var(--line);font-size:.95rem;color:var(--text);cursor:pointer}.ed-panel .ed-check input{width:20px;height:20px;accent-color:var(--accent)}',
    '.ed-panel textarea{min-height:70px;resize:vertical}.ed-add{width:100%;padding:10px;border-radius:12px;border:1px dashed var(--accent);background:none;color:var(--accent);font:600 .9rem Onest,sans-serif;cursor:pointer}',
    '.ed-modal{position:fixed;inset:0;z-index:102;display:grid;place-items:center;padding:16px;background:rgba(0,0,0,.55)}',
    '.ed-card{width:min(520px,100%);max-height:100%;overflow:auto;background:var(--card);color:var(--text);border-radius:20px;padding:22px;font:14px/1.6 Onest,system-ui,sans-serif;box-shadow:var(--shadow)}',
    '.ed-card h3{font-size:1.15rem;margin:0 0 8px}.ed-card ol{padding-left:20px;margin:8px 0 12px}.ed-card li{margin:3px 0}.ed-card a{color:var(--accent)}',
    '.ed-card .ed-row{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:14px}',
    '.ed-card .ed-btn{background:var(--bg-2);color:var(--text)}.ed-card .ed-btn.ed-main{background:var(--accent);color:var(--bg)}',
    '.ed-err{color:#d9534f;font-size:.85rem;min-height:1.2em;margin-top:6px}',
    '.ed-toast{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:103;background:var(--card);color:var(--text);border:1px solid var(--line);',
    'border-radius:12px;padding:10px 16px;box-shadow:var(--shadow);font:500 .9rem Onest,sans-serif;max-width:calc(100% - 32px)}'
  ].join('') }));

  var toastTimer;
  function toast(msg, ms) {
    var t = $('.ed-toast') || document.body.appendChild(h('div', { class: 'ed-toast', role: 'status' }));
    t.textContent = msg; t.hidden = false; clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, ms || 3500);
  }

  // ---------- inline text editing ----------
  function fileOfKey(key) { return /^app_\d+_d$/.test(key) ? 'apps' : /^side_\d+_d$/.test(key) ? 'projects' : /^tool_\d+$/.test(key) ? 'toolkit' : 'texts'; }
  function fromHtml(html) {
    var tmp = document.createElement('div');
    tmp.innerHTML = html.replace(/<\/?(strong|b)\b[^>]*>/gi, '**').replace(/<br\s*\/?>/gi, ' ');
    return tmp.textContent.replace(/\*\*\*\*/g, '').replace(/ /g, ' ').replace(/\s*\n\s*/g, ' ');
  }
  function markDirty(file) { dirty[file] = ++rev; updateBar(); }
  // Images picked for a project count only while a project still uses them; the photo and CVs always do.
  function pendingUploads() {
    var used = JSON.stringify(SITE.data);
    return Object.keys(uploads).filter(function (p) { return !uploads[p].saved && (uploads[p].label || used.indexOf(p) !== -1); });
  }
  function pendingCount() {
    return Object.keys(dirty).length + pendingUploads().filter(function (p) { return uploads[p].label; }).length;
  }

  function bind() {
    document.querySelectorAll('[data-i18n],[data-i18n-html]').forEach(function (el) {
      var key = el.dataset.i18n || el.dataset.i18nHtml;
      if (!SITE.refs[key] || el.dataset.edBound) return;
      el.dataset.edBound = '1';
      try { el.contentEditable = el.dataset.i18nHtml ? 'true' : 'plaintext-only'; } catch (e) { el.contentEditable = 'true'; }
      el.classList.add('ed-on'); el.spellcheck = true;
      el.title = el.dataset.i18nHtml ? 'Tıklayıp düzenle (kalın: Ctrl+B)' : 'Tıklayıp düzenle';
      el.addEventListener('input', function () {
        var ref = SITE.refs[key], l = lang();
        ref[l] = el.dataset.i18nHtml ? fromHtml(el.innerHTML) : el.textContent.replace(/\s*\n\s*/g, ' ');
        SITE.setKey(key, ref);
        document.querySelectorAll('[data-i18n="' + key + '"]').forEach(function (o) { if (o !== el) o.textContent = ref[l]; });
        markDirty(fileOfKey(key));
      });
    });
    document.querySelectorAll('article[data-index] [data-edit]').forEach(function (el) {
      if (el.dataset.edBound) return;
      el.dataset.edBound = '1'; el.contentEditable = 'true'; el.classList.add('ed-on'); el.title = 'Tıklayıp düzenle';
      el.addEventListener('input', function () {
        var card = el.closest('article'), file = card.classList.contains('app') ? 'apps' : 'projects';
        SITE.data[file][file][+card.dataset.index][el.dataset.edit] = el.textContent.replace(/\s*\n\s*/g, ' ');
        markDirty(file);
        if (panelTab === file && !panel.hidden) drawPanel();
      });
    });
    // Show images that are waiting to be uploaded on save.
    document.querySelectorAll('img').forEach(function (img) {
      var src = img.dataset.src || img.getAttribute('src'); if (uploads[src]) img.src = uploads[src].preview;
    });
  }

  // While editing, links don't navigate (clicking a button's text should edit it) — except in-page anchors.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a');
    if (!a || a.closest('.ed-panel,.ed-modal,.ed-bar')) return;
    var href = a.getAttribute('href') || '';
    if (href.charAt(0) !== '#' || a.querySelector('.ed-on') || a.classList.contains('ed-on')) e.preventDefault();
  }, true);
  // One line per text: Enter finishes editing instead of adding a line break.
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('ed-on')) { e.preventDefault(); e.target.blur(); }
  }, true);
  // Paste as plain text so no foreign formatting sneaks in.
  document.addEventListener('paste', function (e) {
    if (!e.target.closest || !e.target.closest('.ed-on')) return;
    e.preventDefault();
    document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s*\n\s*/g, ' '));
  }, true);

  // ---------- side panel for lists ----------
  var LISTS = {
    apps: { label: 'Uygulamalar', file: 'apps', path: 'apps', title: 'name', add: 'Uygulama ekle',
      blank: { name: 'Yeni uygulama', status: 'soon', description: { en: '', tr: '' }, tech: '', image: '', image2: '', site_url: '', download_url: '', source_url: '' },
      fields: [
        ['name', 'Uygulama adı'], ['status', 'Durum', 'select', [['soon', 'Yakında'], ['live', 'Yayında']]],
        ['description.tr', 'Tanıtım (Türkçe)', 'area'], ['description.en', 'Tanıtım (English)', 'area'], ['tech', 'Teknolojiler, ör. Kotlin · Firebase'],
        ['image', '1. ekran görüntüsü', 'image'], ['image2', '2. ekran görüntüsü', 'image'],
        ['site_url', 'Uygulamanın sitesi, ör. /huda/'], ['download_url', 'İndirme bağlantısı (boşsa düğme görünmez)'], ['source_url', 'GitHub bağlantısı (boşsa düğme görünmez)']
      ] },
    projects: { label: 'Projeler', file: 'projects', path: 'projects', title: 'title', add: 'Proje ekle',
      blank: { title: 'Yeni proje', description: { en: '', tr: '' }, image: '', image_alt: '', icon: 'fa-solid fa-cube', tech: '', tech_icon: '', live_url: '', source_url: '' },
      fields: [
        ['title', 'Proje adı'], ['description.tr', 'Açıklama (Türkçe)', 'area'], ['description.en', 'Açıklama (English)', 'area'],
        ['image', 'Görsel (boşsa simge görünür)', 'image'], ['image_alt', 'Görselin kısa tarifi'],
        ['icon', 'Simge (görsel yoksa), ör. fa-solid fa-book-open'], ['tech', 'Teknolojiler, ör. React · Vite'],
        ['tech_icon', 'Teknoloji simgesi, ör. fa-brands fa-react'], ['live_url', 'Canlı site bağlantısı'], ['source_url', 'GitHub bağlantısı']
      ] },
    toolkit: { label: 'Araçlar', file: 'toolkit', path: 'groups', title: 'title.tr', add: 'Grup ekle',
      blank: { title: { en: 'New', tr: 'Yeni' }, icon: 'fa-solid fa-star', chips: [] },
      fields: [['title.tr', 'Grup adı (Türkçe)'], ['title.en', 'Grup adı (English)'], ['icon', 'Simge, ör. fa-solid fa-code'], ['chips', 'Araçlar (virgülle ayır)', 'csv']] },
    buttons: { label: 'İletişim butonları', file: 'contact', path: 'buttons', title: 'label', add: 'Buton ekle',
      blank: { label: 'Yeni', icon: 'fa-solid fa-link', url: 'https://' },
      fields: [['label', 'Yazı'], ['icon', 'Simge, ör. fa-brands fa-github'], ['url', 'Bağlantı']] },
    social: { label: 'Sosyal medya', file: 'contact', path: 'social', title: 'name', add: 'Hesap ekle',
      blank: { name: 'Yeni', handle: '@', icon: 'fa-brands fa-instagram', url: 'https://' },
      fields: [['name', 'Platform'], ['handle', 'Kullanıcı adı'], ['icon', 'Simge, ör. fa-brands fa-instagram'], ['url', 'Bağlantı']] }
  };
  // Fixed files: a new one replaces the old one under the same address.
  var ASSETS = [
    { path: '/assets/avatar.jpg', label: 'Fotoğraf', name: 'photo', kind: 'photo' },
    { path: '/assets/Abdulsamet-Acikgoz-CV-TR.pdf', label: 'CV (Türkçe)', name: 'cv-tr', kind: 'pdf' },
    { path: '/assets/Abdulsamet-Acikgoz-CV-EN.pdf', label: 'CV (English)', name: 'cv-en', kind: 'pdf' }
  ];
  var PARTS = [['cv', 'CV indir butonu'], ['apps', 'Uygulamalarım'], ['side', 'Küçük projeler'], ['education', 'Eğitim'],
    ['tools', 'Kullandığım araçlar'], ['languages', 'Diller'], ['interests', 'İlgi alanları'], ['location', 'Konum']];
  var EXTRA = { files: ['Dosyalar', drawFiles], parts: ['Bölümler', drawParts], history: ['Geçmiş', drawHistory] };
  var NAMES = { texts: 'yazılar', apps: 'uygulamalar', projects: 'projeler', toolkit: 'araçlar', contact: 'iletişim', settings: 'bölümler', photo: 'fotoğraf', 'cv-tr': 'Türkçe CV', 'cv-en': 'İngilizce CV' };
  var MARK = ' from the live editor';   // ends the commit messages this editor writes

  var panelTab = 'apps', renderTimer;
  var panel = h('aside', { class: 'ed-panel', hidden: '', 'aria-label': 'Liste düzenleyici' });
  document.body.appendChild(panel);

  function rerender(file) {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(function () { SITE.render(file); }, 250);
  }

  function drawPanel() {
    panel.innerHTML = '';
    panel.appendChild(h('h3', {}, ['Siteyi düzenle', h('button', { class: 'ed-mini', 'aria-label': 'Kapat', text: '✕', onclick: function () { panel.hidden = true; updateBar(); } })]));
    panel.appendChild(h('div', { class: 'ed-tabs' }, Object.keys(LISTS).concat(Object.keys(EXTRA)).map(function (k) {
      return h('button', { class: k === panelTab ? 'on' : '', text: LISTS[k] ? LISTS[k].label : EXTRA[k][0], onclick: function () { panelTab = k; drawPanel(); } });
    })));
    if (EXTRA[panelTab]) { EXTRA[panelTab][1](); return; }
    var cfg = LISTS[panelTab], data = SITE.data[cfg.file] || (SITE.data[cfg.file] = {});
    var list = data[cfg.path] || (data[cfg.path] = []);
    note('Değişiklikler sayfada hemen görünür. Simge adları: fontawesome.com/search (ücretsiz olanlar).');
    var changed = function () { markDirty(cfg.file); rerender(cfg.file); };
    list.forEach(function (item, i) {
      var head = h('span', { text: getIn(item, cfg.title) || '(adsız)' });
      var move = function (d) { var j = i + d; if (j < 0 || j >= list.length) return; list.splice(j, 0, list.splice(i, 1)[0]); changed(); drawPanel(); };
      var box = h('div', { class: 'ed-item' }, [h('div', { class: 'ed-item-head' }, [head,
        h('button', { class: 'ed-mini', title: 'Yukarı taşı', text: '↑', onclick: function () { move(-1); } }),
        h('button', { class: 'ed-mini', title: 'Aşağı taşı', text: '↓', onclick: function () { move(1); } }),
        h('button', { class: 'ed-mini', title: 'Sil', text: '🗑', onclick: function () {
          if (confirm('"' + (getIn(item, cfg.title) || 'Bu öğe') + '" silinsin mi? (Kaydet demeden siteye yansımaz.)')) { list.splice(i, 1); changed(); drawPanel(); }
        } })])]);
      cfg.fields.forEach(function (f) {
        var path = f[0], type = f[2], val = getIn(item, path);
        var input = type === 'area' ? h('textarea') : type === 'select' ? h('select', {}, f[3].map(function (o) { return h('option', { value: o[0], text: o[1] }); })) : h('input', { type: 'text' });
        input.value = type === 'csv' ? (val || []).join(', ') : (val || '');
        input.addEventListener('input', function () {
          setIn(item, path, type === 'csv' ? input.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean) : input.value);
          if (path === cfg.title) head.textContent = input.value || '(adsız)';
          changed();
        });
        box.appendChild(h('label', { text: f[1] }));
        box.appendChild(input);
        if (type === 'image') {
          var file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', style: 'margin-top:6px' });
          file.addEventListener('change', function () {
            var f0 = file.files[0]; if (!f0) return;
            if (f0.size > 3 * 1024 * 1024) { toast('Görsel 3 MB’tan küçük olmalı.'); return; }
            // A name of its own, so it can never replace the photo or another project's image.
            var name = '/assets/proje-' + f0.name.toLowerCase().replace(/\.[^.]*$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
              + '-' + Date.now().toString(36) + '.' + f0.type.replace('image/', '').replace('jpeg', 'jpg');
            var rd = new FileReader();
            rd.onload = function () {
              uploads[name] = { preview: rd.result, b64: String(rd.result).split(',')[1] };
              input.value = name; setIn(item, path, name); changed();
            };
            rd.readAsDataURL(f0);
          });
          box.appendChild(file);
        }
      });
      panel.appendChild(box);
    });
    panel.appendChild(h('button', { class: 'ed-add', text: '+ ' + cfg.add, onclick: function () {
      list.push(JSON.parse(JSON.stringify(cfg.blank))); changed(); drawPanel(); panel.scrollTop = panel.scrollHeight;
    } }));
  }

  function note(text) { panel.appendChild(h('p', { class: 'ed-note', text: text })); }

  function readAsDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var rd = new FileReader();
      rd.onload = function () { resolve(rd.result); }; rd.onerror = function () { reject(new Error('Dosya okunamadı.')); };
      rd.readAsDataURL(blob);
    });
  }
  // Redraws the photo as a JPEG of at most 1200 px. That also drops hidden data such as where it was taken.
  function shrinkPhoto(file) {
    return createImageBitmap(file).then(function (bmp) {
      var k = Math.min(1, 1200 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', .88);
    }, function () { throw new Error('Bu dosya bir fotoğraf olarak açılamadı. JPG ya da PNG dene.'); });
  }
  function checkPdf(file) {
    if (file.size > 5 * 1024 * 1024) return Promise.reject(new Error('CV 5 MB’tan küçük olmalı.'));
    return file.slice(0, 5).text().then(function (t) {
      if (t !== '%PDF-') throw new Error('CV için PDF dosyası seçmelisin.');
      return readAsDataUrl(file);
    });
  }
  function showPhoto() {
    var up = uploads[ASSETS[0].path], img = $('#avatar');
    if (img) img.src = up ? up.preview : ASSETS[0].path;
  }

  function drawFiles() {
    note('Yeni dosya eskisinin yerine geçer. Kaydettikten sonra sitede görünmesi 10 dakikayı bulabilir. Yüklediğin dosyayı herkes açabilir; CV’de telefon ya da açık adres olmasın.');
    ASSETS.forEach(function (a) {
      var up = uploads[a.path];
      var file = h('input', { type: 'file', 'aria-label': a.label, accept: a.kind === 'pdf' ? 'application/pdf,.pdf' : 'image/*' });
      file.addEventListener('change', function () {
        var f = file.files[0]; if (!f) return;
        (a.kind === 'pdf' ? checkPdf(f) : shrinkPhoto(f)).then(function (url) {
          uploads[a.path] = { preview: url, b64: url.split(',')[1], label: a.name, file: f.name };
          if (a.kind === 'photo') showPhoto();
          updateBar(); if (panelTab === 'files') drawPanel();
        }).catch(function (e) { file.value = ''; toast(e.message, 5000); });
      });
      panel.appendChild(h('div', { class: 'ed-item' }, [
        h('div', { class: 'ed-item-head' }, [h('span', { text: a.label }), h('a', { href: a.path, target: '_blank', rel: 'noopener', text: 'Şu ankini aç' })]),
        up ? h('p', { class: 'ed-note', text: 'Kaydedilmeyi bekliyor: ' + up.file }) : null,
        file,
        up ? h('button', { class: 'ed-mini ed-wide', text: 'Vazgeç', onclick: function () { delete uploads[a.path]; showPhoto(); updateBar(); drawPanel(); } }) : null
      ]));
    });
  }

  function drawParts() {
    note('Kapattığın bölüm sitede görünmez ama silinmez. Yazısı GitHub’daki dosyalarda durur, o yüzden gizli bilgi saklamak için kullanma.');
    var data = SITE.data.settings || (SITE.data.settings = {});
    PARTS.forEach(function (p) {
      var box = h('input', { type: 'checkbox' });
      box.checked = (data.hidden || []).indexOf(p[0]) === -1;
      box.addEventListener('change', function () {
        data.hidden = (data.hidden || []).filter(function (x) { return x !== p[0]; });
        if (!box.checked) data.hidden.push(p[0]);
        markDirty('settings'); SITE.render('settings');
      });
      panel.appendChild(h('label', { class: 'ed-check' }, [box, h('span', { text: p[1] })]));
    });
  }

  function drawHistory() {
    if (!canSave) {
      note('Eski kayıtlarını görmek için GitHub ile giriş yap.');
      panel.appendChild(h('button', { class: 'ed-add', text: 'Giriş yap', onclick: function () { askLogin(); } }));
      return;
    }
    note('Bir kaydı geri aldığında site o kayıttan önceki haline döner; ondan sonraki kayıtlar da geri alınır. Geçmiş silinmez, geri almayı da geri alabilirsin.');
    var box = panel.appendChild(h('div', {}, [h('p', { class: 'ed-note', text: 'Yükleniyor…' })]));
    gh('/commits?sha=' + BRANCH + '&per_page=20').then(function (list) {
      // Stop at the first commit made outside this editor, so going back never undoes work on the site's code or content.
      var end = list.findIndex(function (c) { return c.commit.message.slice(-MARK.length) !== MARK || c.parents.length !== 1; });
      var mine = end === -1 ? list : list.slice(0, end);
      box.innerHTML = '';
      if (!mine.length) box.appendChild(h('p', { class: 'ed-note', text: 'Geri alınabilecek bir kayıt yok.' }));
      mine.forEach(function (c) {
        var msg = c.commit.message.slice(0, -MARK.length), undo = /^Go back/.test(msg);
        var what = undo ? 'Geri alma' : msg.replace(/^Update /, '').split(', ').map(function (n) { return NAMES[n] || n; }).join(', ');
        var when = new Date(c.commit.committer.date).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
        box.appendChild(h('div', { class: 'ed-item' }, [
          h('div', { class: 'ed-item-head' }, [h('span', { text: when }), h('button', { class: 'ed-mini ed-wide', text: 'Geri al', onclick: function () { goBack(c, list[0].sha, when); } })]),
          h('p', { class: 'ed-note', text: what })
        ]));
      });
    }).catch(function (e) { box.innerHTML = ''; box.appendChild(h('p', { class: 'ed-note', text: 'Geçmiş yüklenemedi: ' + e.message })); if (e.status === 401) failed(e); });
  }

  // ---------- GitHub sign-in ----------
  // A popup goes through auth.abdulsametacikgoz.com (see auth-worker/) to GitHub's own sign-in page and sends back a
  // short-lived token (8 h) for the GitHub App that can only touch this repository. It is kept for this tab only.
  var modal = h('div', { class: 'ed-modal', hidden: '' });
  document.body.appendChild(modal);
  var pendingLogin = null;
  addEventListener('message', function (e) {
    if (e.origin !== AUTH_ORIGIN || !e.data || e.data.type !== 'site-editor-auth' || !pendingLogin) return;
    var p = pendingLogin; pendingLogin = null;
    if (e.data.error) p.reject(new Error(e.data.error)); else p.resolve(e.data);
  });
  function signIn() {
    return new Promise(function (resolve, reject) {
      var w = 600, hgt = 720, left = Math.max(0, (screen.width - w) / 2), top = Math.max(0, (screen.height - hgt) / 2);
      var pop = open(AUTH_ORIGIN + '/login', 'site-editor-auth', 'width=' + w + ',height=' + hgt + ',left=' + left + ',top=' + top);
      if (!pop) { reject(new Error('Açılır pencere engellendi. Tarayıcının adres çubuğundan bu siteye izin ver.')); return; }
      pendingLogin = { resolve: resolve, reject: reject };
      var watch = setInterval(function () {
        if (pop.closed) { clearInterval(watch); if (pendingLogin) { pendingLogin = null; reject(new Error('Giriş penceresi kapatıldı.')); } }
      }, 500);
    });
  }
  function askLogin(msg) {
    modal.innerHTML = '';
    var err = h('div', { class: 'ed-err', text: msg || '' });
    var btn = h('button', { class: 'ed-btn ed-main', text: 'GitHub ile giriş yap', onclick: function () {
      btn.disabled = true; err.textContent = 'GitHub penceresi açıldı…';
      signIn().then(function (r) {
        err.textContent = 'Kontrol ediliyor…';
        return connect(r.token, pendingCount() > 0).then(function () {
          store.set(r.token, r.expires_in); modal.hidden = true;
        });
      }).catch(function (e) { err.textContent = e.message; }).then(function () { btn.disabled = false; });
    } });
    modal.appendChild(h('div', { class: 'ed-card', role: 'dialog', 'aria-modal': 'true' }, [
      h('h3', { text: 'Kaydetmek için giriş yap' }),
      h('p', { text: 'GitHub hesabınla giriş yaparsın; giriş birkaç saat sonra kendiliğinden kapanır. Siteyi yalnızca sen düzenleyebilirsin.' }),
      err,
      h('div', { class: 'ed-row' }, [
        h('button', { class: 'ed-btn', text: 'Kaydetmeden dene', onclick: function () { modal.hidden = true; updateBar(); } }),
        btn
      ])
    ]));
    modal.hidden = false; setTimeout(function () { btn.focus(); }, 50);
  }

  // Reads the newest content files and remembers their versions. With keepEdits, files that have unsaved edits stay as
  // they are, together with the version those edits were based on (so a save can still notice someone else's change).
  function load(keepEdits) {
    return Promise.all(FILES.map(function (f) {
      return gh('/contents/content/' + f + '.json?ref=' + BRANCH).then(function (j) {
        if (keepEdits && dirty[f]) { shas[f] = shas[f] || j.sha; return; }
        shas[f] = j.sha; SITE.data[f] = JSON.parse(b64decode(j.content));
      });
    })).then(function () { if (!keepEdits) { dirty = {}; uploads = {}; } SITE.render(); });
  }

  // Checks access, then loads the newest content straight from GitHub (the live site can lag a minute behind).
  // When signing in again in the middle of editing, unsaved edits are kept and only the file versions are refreshed.
  function connect(key, keepEdits) {
    token = key;
    return gh('').then(function (repo) {
      if (!repo.permissions || !repo.permissions.push) throw new Error('Bu hesabın siteye yazma izni yok.');
      return load(keepEdits);
    }).then(function () {
      canSave = true;
      updateBar(); if (!panel.hidden) drawPanel();
      toast(keepEdits ? 'Giriş yapıldı. Değişikliklerin duruyor.' : 'Giriş yapıldı. En güncel içerik yüklendi.');
    }, function (e) {
      token = ''; canSave = false;
      throw new Error(e.status === 401 ? 'Giriş geçersiz ya da süresi dolmuş, tekrar giriş yap.' : e.status === 404 ? 'Bu hesap siteyi göremiyor. GitHub uygulaması bu depoya kurulu mu?' : 'Bağlanılamadı: ' + e.message);
    });
  }

  // ---------- saving ----------
  function head() {   // newest commit of the site and the version (sha) of every file in it
    return gh('/git/ref/heads/' + BRANCH).then(function (r) { return filesAt(r.object.sha); });
  }
  function filesAt(commit) {
    return gh('/git/commits/' + commit).then(function (c) {
      return gh('/git/trees/' + c.tree.sha + '?recursive=1').then(function (t) {
        if (t.truncated) throw new Error('Dosya listesi eksik geldi.');
        var files = {};
        t.tree.forEach(function (x) { if (x.type === 'blob') files[x.path] = x.sha; });
        return { commit: commit, tree: c.tree.sha, files: files };
      });
    });
  }
  function clash() { var e = new Error('clash'); e.status = 409; return e; }
  // One commit for all changed files. Never forced: if the site moved on meanwhile, GitHub refuses it and nothing changes.
  function commit(base, changed, message) {
    return gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: base.tree, tree: Object.keys(changed).map(function (p) {
      return { path: p, mode: '100644', type: 'blob', sha: changed[p] };
    }) }) }).then(function (t) {
      return gh('/git/commits', { method: 'POST', body: JSON.stringify({ message: message + MARK, tree: t.sha, parents: [base.commit] }) });
    }).then(function (c) {
      return gh('/git/refs/heads/' + BRANCH, { method: 'PATCH', body: JSON.stringify({ sha: c.sha, force: false }) });
    });
  }
  function failed(e) {
    if (e.status === 401) { store.clear(); token = ''; canSave = false; askLogin('Girişin süresi dolmuş. Tekrar giriş yap; değişikliklerin duruyor.'); return; }
    toast(e.status === 409 || e.status === 422
      ? 'Site bu arada başka yerden değişmiş, hiçbir şey kaydedilmedi. Yazdıklarını kopyala, sayfayı yenileyip tekrar dene.'
      : 'Olmadı, hiçbir şey kaydedilmedi: ' + e.message, 9000);
  }

  function save() {
    if (busy || !pendingCount()) return;
    if (!canSave) { askLogin(); return; }
    busy = true; updateBar();
    var files = Object.keys(dirty), ups = pendingUploads(), revs = Object.assign({}, dirty), sent = {}, changed = {}, base;
    var bodies = {};   // taken now, so typing while it saves stays unsaved instead of getting lost
    files.forEach(function (f) { bodies['content/' + f + '.json'] = b64encode(JSON.stringify(SITE.data[f], null, 2) + '\n'); });
    ups.forEach(function (p) { sent[p] = uploads[p]; bodies[p.slice(1)] = uploads[p].b64; });
    head().then(function (b) {
      base = b;
      if (files.some(function (f) { return b.files['content/' + f + '.json'] !== shas[f]; })) throw clash();
      return Promise.all(Object.keys(bodies).map(function (p) {
        return gh('/git/blobs', { method: 'POST', body: JSON.stringify({ content: bodies[p], encoding: 'base64' }) }).then(function (r) { changed[p] = r.sha; });
      }));
    }).then(function () {
      var names = files.concat(ups.map(function (p) { return uploads[p] && uploads[p].label; }).filter(Boolean));
      return commit(base, changed, 'Update ' + names.join(', '));
    }).then(function () {
      files.forEach(function (f) { shas[f] = changed['content/' + f + '.json']; if (dirty[f] === revs[f]) delete dirty[f]; });
      ups.forEach(function (p) { if (uploads[p] === sent[p]) { if (sent[p].label) delete uploads[p]; else sent[p].saved = true; } });
      toast('Kaydedildi ✓ Birkaç dakika içinde sitede görünür.', 6000);
    }).catch(failed).then(function () { busy = false; updateBar(); if (!panel.hidden && EXTRA[panelTab]) drawPanel(); });
  }

  // Puts the content and asset files back to how they were just before the given save, as a new commit.
  function goBack(c, seen, when) {
    if (busy) return;
    if (pendingCount()) { toast('Önce bekleyen değişikliklerini kaydet ya da sayfayı yenileyip onlardan vazgeç.', 6000); return; }
    if (!confirm('Site ' + when + ' kaydından önceki haline dönsün mü? Bu kayıt ve sonrakiler geri alınır.')) return;
    busy = true; updateBar();
    Promise.all([head(), filesAt(c.parents[0].sha)]).then(function (r) {
      var now = r[0], old = r[1], changed = {};
      if (now.commit !== seen) throw clash();
      Object.keys(old.files).forEach(function (p) {
        if (/^(content|assets)\//.test(p) && old.files[p] !== now.files[p]) changed[p] = old.files[p];
      });
      if (!Object.keys(changed).length) { toast('Site zaten o halde.'); return; }
      return commit(now, changed, 'Go back to before ' + c.sha.slice(0, 7)).then(function () { return load(false); }).then(function () {
        toast('Geri alındı ✓ Birkaç dakika içinde sitede görünür.', 6000);
      });
    }).catch(failed).then(function () { busy = false; updateBar(); if (!panel.hidden) drawPanel(); });
  }

  // ---------- toolbar ----------
  var bar = h('div', { class: 'ed-bar', role: 'toolbar', 'aria-label': 'Düzenleme modu' });
  document.body.appendChild(bar);
  function updateBar() {
    var n = pendingCount();
    bar.innerHTML = '';
    bar.appendChild(h('span', {}, [h('b', { text: '✎ Düzenleme modu' }), h('span', { class: 'ed-hint', text: ' · ' + (lang() === 'tr' ? 'Türkçe' : 'English') + ' yazıları' })]));
    bar.appendChild(h('button', { class: 'ed-btn', text: 'Panel', onclick: function () { panel.hidden = !panel.hidden; if (!panel.hidden) drawPanel(); updateBar(); } }));
    bar.appendChild(h('button', { class: 'ed-btn', text: canSave ? 'Çıkış yap' : 'Giriş yap', title: canSave ? 'GitHub oturumunu bu sekmeden kapat' : 'GitHub ile giriş yap', onclick: function () {
      if (busy) return;
      if (canSave) { store.clear(); token = ''; canSave = false; updateBar(); toast('Oturum kapatıldı.'); }
      else askLogin();
    } }));
    bar.appendChild(h('button', { class: 'ed-btn', text: 'Çık', onclick: function () {
      if (n && !confirm('Kaydedilmemiş değişiklikler silinecek. Çıkılsın mı?')) return;
      dirty = {}; uploads = {}; location.href = location.pathname;
    } }));
    bar.appendChild(h('button', { id: 'edSave', class: 'ed-btn ed-main', text: busy ? 'Kaydediliyor…' : n ? 'Kaydet (' + n + ' değişiklik)' : 'Kaydedildi', onclick: save }));
    bar.lastChild.disabled = busy || !n;
    document.body.classList.toggle('ed-panel-open', !panel.hidden);
  }
  addEventListener('beforeunload', function (e) { if (pendingCount()) { e.preventDefault(); e.returnValue = ''; } });
  // The TR/EN button re-labels the bar; texts already follow because applyLang reads the edited values.
  $('#langBtn').addEventListener('click', function () { setTimeout(updateBar, 0); });

  // ---------- start ----------
  SITE.onRender = bind;
  updateBar();
  var waitForContent = function (tries) {
    if (FILES.every(function (f) { return SITE.data[f]; }) || tries > 40) { bind(); return; }
    setTimeout(function () { waitForContent(tries + 1); }, 100);
  };
  waitForContent(0);
  var saved = store.get();
  try { localStorage.removeItem('site-editor-key'); } catch (e) {}   // key saved by the older, paste-a-key version
  if (saved) connect(saved).catch(function (e) { store.clear(); askLogin(e.message); });
  else askLogin();
})();
