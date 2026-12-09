// ===== Dhun app =====
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var BACKEND = (window.DHUN_CONFIG && window.DHUN_CONFIG.BACKEND_URL) || localStorage.getItem('dhun_backend') || '';
  var DEMO = !BACKEND;

  function deviceName() {
    var ua = navigator.userAgent || '';
    var m = ua.match(/\(([^;]+);/);
    var model = m ? m[1] : (navigator.platform || 'Device');
    if (/Android/i.test(ua)) { var a = ua.match(/Android[^;]*;\s*([^;)]+)/); model = a ? a[1].trim() : 'Android phone'; }
    else if (/iPhone|iPad/i.test(ua)) model = 'iPhone/iPad';
    return model;
  }
  function rid(n) { var s = ''; var c = 'abcdef0123456789'; for (var i = 0; i < (n || 16); i++) s += c[Math.floor(Math.random() * c.length)]; return s; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(sec) { sec = Math.max(0, Math.floor(sec || 0)); return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2); }
  var toastTimer = null;
  function toast(msg, ms) {
    var t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.add('hidden'); }, ms || 2600);
  }

  /* Inline SVG line icons (no emojis anywhere in Dhun — standing rule). */
  var P_HEART = 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z';
  var ICONS = {
    heart: '<svg class="ic" viewBox="0 0 24 24"><path d="' + P_HEART + '"/></svg>',
    play: '<svg class="ic fill" viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg>',
    pause: '<svg class="ic fill" viewBox="0 0 24 24"><rect x="6.6" y="5" width="3.6" height="14" rx="1.2"/><rect x="13.8" y="5" width="3.6" height="14" rx="1.2"/></svg>',
    plus: '<svg class="ic" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    x: '<svg class="ic" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>',
    music: '<svg class="ic" viewBox="0 0 24 24"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    chevR: '<svg class="ic" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>'
  };

  /* ================= Store: codes + sessions =================
     Demo mode: everything in localStorage on this device.
     Backend mode: same actions sent to the Apps Script Web App. */
  var Store = {
    _codes: function () {
      var raw = localStorage.getItem('dhun_codes');
      if (!raw) {
        var seed = [
          { code: '9588293680', name: 'Dinesh', role: 'admin', active: true, locked: true, sessionId: '', device: '', createdAt: Date.now(), lastLogin: 0 },
          { code: '9000000002', name: 'User', role: 'user', active: true, locked: true, sessionId: '', device: '', createdAt: Date.now(), lastLogin: 0 }
        ];
        localStorage.setItem('dhun_codes', JSON.stringify(seed));
        return seed;
      }
      var list;
      try { list = JSON.parse(raw); } catch (e) { return []; }
      // Migration: make sure the real admin Dhun ID exists; drop the untouched old demo admin.
      var changed = false;
      var hasAdmin = list.some(function (c) { return c.code === window.DHUN_CONFIG.ADMIN_ID; });
      if (!hasAdmin) {
        list.push({ code: window.DHUN_CONFIG.ADMIN_ID, name: 'Dinesh', role: 'admin', active: true, locked: true, sessionId: '', device: '', createdAt: Date.now(), lastLogin: 0 });
        changed = true;
      }
      var before = list.length;
      list = list.filter(function (c) { return !(c.code === '9000000001' && c.name === 'Admin'); });
      if (list.length !== before) changed = true;
      list.forEach(function (c) { if (c.code === '9000000002' && c.name === 'Demo User') { c.name = 'User'; changed = true; } });
      if (changed) localStorage.setItem('dhun_codes', JSON.stringify(list));
      return list;
    },
    _saveCodes: function (c) { localStorage.setItem('dhun_codes', JSON.stringify(c)); },
    _call: function (action, payload) {
      payload = payload || {}; payload.action = action;
      return fetch(BACKEND, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
        .then(function (r) { return r.json(); });
    },
    login: function (code) {
      if (!DEMO) {
        var sv = null;
        try { sv = JSON.parse(localStorage.getItem('dhun_session') || 'null'); } catch (e) { }
        return Store._call('login', { code: code, device: deviceName(), sessionId: (sv && sv.code === code) ? sv.sessionId : '' });
      }
      var codes = Store._codes();
      var rec = null;
      codes.forEach(function (c) { if (c.code === code) rec = c; });
      if (!rec) return Promise.resolve({ ok: false, error: 'Invalid Dhun ID. Please check and try again.' });
      if (!rec.active) return Promise.resolve({ ok: false, error: 'This Dhun ID has been deactivated by the admin.' });
      var saved = null;
      try { saved = JSON.parse(localStorage.getItem('dhun_session') || 'null'); } catch (e) { }
      var sameDevice = !!(saved && saved.code === code && rec.sessionId && saved.sessionId === rec.sessionId);
      if (rec.locked !== false && rec.sessionId && !sameDevice) {
        return Promise.resolve({ ok: false, error: 'This Dhun ID is locked to another device. To log in here, first turn OFF "Restrict login to other devices" on that device.' });
      }
      rec.sessionId = rid(20); rec.device = deviceName(); rec.lastLogin = Date.now();
      Store._saveCodes(codes);
      return Promise.resolve({ ok: true, name: rec.name, role: rec.role, sessionId: rec.sessionId, locked: rec.locked !== false });
    },
    validate: function (code, sessionId) {
      if (!DEMO) return Store._call('validate', { code: code, sessionId: sessionId });
      var rec = null;
      Store._codes().forEach(function (c) { if (c.code === code) rec = c; });
      return Promise.resolve({ ok: !!(rec && rec.active && rec.sessionId && rec.sessionId === sessionId), locked: rec ? rec.locked !== false : true });
    },
    setLocked: function (code, sessionId, locked) {
      if (!DEMO) return Store._call('setLocked', { code: code, sessionId: sessionId, locked: locked });
      var codes = Store._codes(); var done = false;
      codes.forEach(function (c) { if (c.code === code && c.sessionId === sessionId) { c.locked = locked; done = true; } });
      Store._saveCodes(codes);
      return Promise.resolve({ ok: done });
    },
    getUserData: function (code, sessionId) {
      if (!DEMO) return Store._call('getData', { code: code, sessionId: sessionId });
      return Promise.resolve({ ok: true, data: null });
    },
    logout: function (code, sessionId) {
      if (!DEMO) return Store._call('logout', { code: code, sessionId: sessionId }).catch(function () { });
      var codes = Store._codes();
      codes.forEach(function (c) { if (c.code === code && c.sessionId === sessionId) { c.sessionId = ''; c.device = ''; } });
      Store._saveCodes(codes);
      return Promise.resolve({ ok: true });
    },
    rename: function (code, sessionId, name) {
      if (!DEMO) return Store._call('rename', { code: code, sessionId: sessionId, name: name });
      var codes = Store._codes();
      codes.forEach(function (c) { if (c.code === code) c.name = name; });
      Store._saveCodes(codes);
      return Promise.resolve({ ok: true });
    },
    listCodes: function (code, sessionId) {
      if (!DEMO) return Store._call('adminList', { code: code, sessionId: sessionId });
      return Promise.resolve({ ok: true, codes: Store._codes() });
    },
    createCode: function (code, sessionId, name, newCode, pwd) {
      if (!DEMO) return Store._call('adminCreate', { code: code, sessionId: sessionId, name: name, newCode: newCode, pwd: pwd });
      if (pwd !== window.DHUN_CONFIG.ADMIN_PASSWORD) return Promise.resolve({ ok: false, error: 'Wrong password' });
      var codes = Store._codes();
      var exists = codes.some(function (c) { return c.code === newCode; });
      if (exists) return Promise.resolve({ ok: false, error: 'This Dhun ID already exists.' });
      codes.push({ code: newCode, name: name || 'User', role: 'user', active: true, locked: true, sessionId: '', device: '', createdAt: Date.now(), lastLogin: 0 });
      Store._saveCodes(codes);
      return Promise.resolve({ ok: true });
    },
    setActive: function (code, sessionId, target, active) {
      if (!DEMO) return Store._call('adminSetActive', { code: code, sessionId: sessionId, target: target, active: active });
      var codes = Store._codes();
      codes.forEach(function (c) { if (c.code === target) { c.active = active; if (!active) { c.sessionId = ''; c.device = ''; } } });
      Store._saveCodes(codes);
      return Promise.resolve({ ok: true });
    },
    kick: function (code, sessionId, target) {
      if (!DEMO) return Store._call('adminKick', { code: code, sessionId: sessionId, target: target });
      var codes = Store._codes();
      codes.forEach(function (c) { if (c.code === target) { c.sessionId = ''; c.device = ''; } });
      Store._saveCodes(codes);
      return Promise.resolve({ ok: true });
    },
    remove: function (code, sessionId, target, pwd) {
      if (!DEMO) return Store._call('adminDelete', { code: code, sessionId: sessionId, target: target, pwd: pwd });
      if (pwd !== window.DHUN_CONFIG.ADMIN_PASSWORD) return Promise.resolve({ ok: false, error: 'Wrong password' });
      Store._saveCodes(Store._codes().filter(function (c) { return c.code !== target; }));
      return Promise.resolve({ ok: true });
    }
  };

  /* ================= Session + per-user data ================= */
  var session = null; // {code, sessionId, name, role}
  try { session = JSON.parse(localStorage.getItem('dhun_session') || 'null'); } catch (e) { session = null; }

  function userData() {
    var all = {};
    try { all = JSON.parse(localStorage.getItem('dhun_data') || '{}'); } catch (e) { }
    if (!session) return { liked: [], playlists: [], recent: [] };
    if (!all[session.code]) all[session.code] = { liked: [], playlists: [], recent: [], stats: { listened: 0, plays: {} } };
    var d0 = all[session.code];
    if (!d0.stats) d0.stats = { listened: 0, plays: {} };
    if (!d0.stats.plays) d0.stats.plays = {};
    if (!d0.prefs) d0.prefs = { dataSaver: false };
    if (!d0.searches) d0.searches = [];
    if (!d0.taste) d0.taste = { cats: {} };
    if (!d0.taste.cats) d0.taste.cats = {};
    return d0;
  }
  var syncTimer = null;
  function saveUserData(d) {
    var all = {};
    try { all = JSON.parse(localStorage.getItem('dhun_data') || '{}'); } catch (e) { }
    all[session.code] = d;
    localStorage.setItem('dhun_data', JSON.stringify(all));
    // Account copy: with the backend connected, every change is also saved
    // against the Dhun ID on the server, so settings & data follow the account.
    if (!DEMO && session) {
      clearTimeout(syncTimer);
      var snap = d;
      syncTimer = setTimeout(function () {
        Store._call('setData', { code: session.code, sessionId: session.sessionId, data: snap }).catch(function () { });
      }, 700);
    }
  }
  var trackReg = {};
  function reg(t) { if (t && t.id) trackReg[t.id] = t; return t; }
  function regList(list) { (list || []).forEach(reg); return list; }

  /* ================= Login screen ================= */
  var entered = '';
  function renderBoxes() {
    var box = $('#codeBoxes'); box.innerHTML = '';
    for (var i = 0; i < 10; i++) {
      var b = document.createElement('i');
      b.textContent = entered[i] || '•';
      if (entered[i]) b.className = 'on';
      box.appendChild(b);
    }
    $('#btnLogin').disabled = entered.length !== 10;
  }
  function keyPress(k) {
    if (k === 'C') entered = '';
    else if (k === 'B') entered = entered.slice(0, -1);
    else if (/^\d$/.test(k) && entered.length < 10) entered += k;
    $('#loginError').textContent = '';
    renderBoxes();
  }
  $('#keypad').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    keyPress(b.getAttribute('data-k'));
  });
  document.addEventListener('keydown', function (e) {
    if ($('#view-login').classList.contains('hidden')) return;
    if (/^\d$/.test(e.key)) keyPress(e.key);
    else if (e.key === 'Backspace') keyPress('B');
    else if (e.key === 'Enter' && entered.length === 10) doLogin();
  });
  $('#btnLogin').addEventListener('click', doLogin);

  function setLoginLoading(on) {
    var b = $('#btnLogin');
    b.disabled = on;
    b.classList.toggle('loading', on);
    b.innerHTML = on ? '<span class="spinner"></span>Logging in…' : 'Login';
  }
  function doLogin() {
    setLoginLoading(true);
    $('#loginError').textContent = '';
    var t0 = Date.now();
    Store.login(entered).then(function (res) {
      var wait = Math.max(0, 1000 - (Date.now() - t0));
      setTimeout(function () {
        setLoginLoading(false);
        if (!res.ok) { $('#loginError').textContent = res.error || 'Login failed.'; return; }
        session = { code: entered, sessionId: res.sessionId, name: res.name, role: res.role, locked: res.locked === undefined ? true : !!res.locked };
        localStorage.setItem('dhun_session', JSON.stringify(session));
        entered = ''; renderBoxes();
        enterApp();
        toast('Welcome, ' + res.name);
      }, wait);
    }).catch(function () {
      setLoginLoading(false);
      $('#loginError').textContent = 'Network problem. Please try again.';
    });
  }

  var heartbeat = null;
  function startHeartbeat() {
    stopHeartbeat();
    heartbeat = setInterval(checkSession, 15000);
  }
  function stopHeartbeat() { if (heartbeat) clearInterval(heartbeat); heartbeat = null; }
  function checkSession() {
    if (!session) return;
    Store.validate(session.code, session.sessionId).then(function (res) {
      if (!res.ok) forceLogout();
    }).catch(function () { });
  }
  // Same-browser demo of the one-device rule: another tab logging in with the
  // same code replaces the stored session and this tab gets logged out.
  window.addEventListener('storage', function (e) {
    if (!session) return;
    if (e.key === 'dhun_codes' || e.key === 'dhun_session') checkSession();
  });

  /* ---------- Offline card ---------- */
  function showOffline() { $('#offlineCard').classList.remove('hidden'); }
  function hideOffline() { $('#offlineCard').classList.add('hidden'); }
  window.addEventListener('offline', showOffline);
  window.addEventListener('online', function () {
    hideOffline();
    toast('Back online — the music plays on');
    if (session) loadHome();
  });
  $('#btnRetryNet').addEventListener('click', function () {
    if (navigator.onLine) { hideOffline(); if (session) loadHome(); }
    else toast('Still no network');
  });
  if (!navigator.onLine) showOffline();

  function forceLogout() {
    if (!session) return;
    session = null;
    localStorage.removeItem('dhun_session');
    stopHeartbeat();
    stopAudio();
    $('#view-app').classList.add('hidden');
    $('#player').classList.add('hidden');
    $('#view-login').classList.remove('hidden');
    showModal('<h3>Logged out</h3><p style="font-weight:600;color:var(--ink2);line-height:1.55">This Dhun ID was used to log in on another device, so this device has been logged out.<br><br>One Dhun ID works on only one device at a time.</p><br><button class="btn-accent" onclick="document.getElementById(\'modal\').classList.add(\'hidden\')">OK</button>');
  }
  function doLogout() {
    if (session) Store.logout(session.code, session.sessionId);
    session = null;
    localStorage.removeItem('dhun_session');
    stopHeartbeat(); stopAudio();
    $('#view-app').classList.add('hidden');
    $('#player').classList.add('hidden');
    $('#view-login').classList.remove('hidden');
    showPage('home');
  }

  /* ================= Navigation ================= */
  var currentPage = 'home';
  function showPage(p) {
    if (p === 'search') renderQuickChips();
    currentPage = p;
    $$('.page').forEach(function (pg) { pg.classList.add('hidden'); });
    var el = $('#page-' + p); if (el) el.classList.remove('hidden');
    $$('.nav-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-nav') === p); });
    window.scrollTo({ top: 0 });
    if (p === 'library') renderLibrary();
    if (p === 'profile') renderProfile();
    if (p === 'admin') renderAdmin();
  }
  $$('.nav-btn').forEach(function (b) {
    b.addEventListener('click', function () { showPage(b.getAttribute('data-nav')); });
  });
  $('#btnLikedTop').addEventListener('click', function () { openPlaylist('liked'); });
  $('#btnAdminTop').addEventListener('click', function () { showPage('admin'); });
  $('#adminBack').addEventListener('click', function () { showPage('profile'); });
  $('#plBack').addEventListener('click', function () { showPage('library'); });

  function enterApp() {
    $('#view-login').classList.add('hidden');
    $('#view-app').classList.remove('hidden');
    var isAdmin = session && session.role === 'admin';
    $('#btnAdminTop').classList.toggle('hidden', !isAdmin);
    $('#menuAdmin').classList.toggle('hidden', !isAdmin);
    $('#menuBackend').classList.toggle('hidden', !isAdmin);
    $('#menuInstance').classList.toggle('hidden', !isAdmin);
    var hr = new Date().getHours();
    $('#greeting').textContent = (hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening') + ', ' + (session ? session.name : '');
    startHeartbeat();
    checkSession();
    applyDataSaver(false);
    showPage('home');
    loadHome();
    restoreMini();
    if (!DEMO) {
      // Restore the account copy of settings & data saved on the server.
      Store.getUserData(session.code, session.sessionId).then(function (res) {
        if (res && res.ok && res.data) {
          var all = {};
          try { all = JSON.parse(localStorage.getItem('dhun_data') || '{}'); } catch (e) { }
          all[session.code] = res.data;
          localStorage.setItem('dhun_data', JSON.stringify(all));
          applyDataSaver(false);
          loadHome();
          renderLibrary();
          renderProfile();
          if (Player.current) updatePlayerUI();
        } else if (res && res.ok) {
          // First time on the backend: upload this device's data as the account copy.
          Store._call('setData', { code: session.code, sessionId: session.sessionId, data: userData() }).catch(function () { });
        }
      }).catch(function () { });
    }
  }

  /* ================= Track rows / shelves ================= */
  function dataSaver() { return !!(session && userData().prefs.dataSaver); }
  function rowHTML(t, opts) {
    opts = opts || {};
    var d = userData();
    var liked = d.liked.some(function (x) { return x.id === t.id; });
    var playing = Player.current && Player.current.id === t.id;
    return '<div class="trow' + (playing ? ' playing' : '') + '" data-play="' + t.id + '">' +
      (dataSaver() ? '<span class="tph">' + ICONS.music + '</span>' : '<img src="' + esc(t.thumb) + '" alt="" loading="lazy">') +
      '<div class="tt"><b>' + esc(t.title) + '</b><small>' + esc(t.artist || 'Dhun') + '</small></div>' +
      (t.duration ? '<span class="dur">' + fmt(t.duration) + '</span>' : '') +
      '<span class="row-act">' +
      '<button class="icon-btn' + (liked ? ' liked' : '') + '" data-like="' + t.id + '">' + ICONS.heart + '</button>' +
      (opts.removeFrom ? '<button class="icon-btn" data-remove="' + t.id + '">' + ICONS.x + '</button>' : '<button class="icon-btn" data-addto="' + t.id + '">' + ICONS.plus + '</button>') +
      '</span></div>';
  }
  function shelfHTML(t) {
    return '<div class="scard" data-play="' + t.id + '">' + (dataSaver() ? '<span class="sph">' + ICONS.music + '</span>' : '<img src="' + esc(t.thumb) + '" alt="" loading="lazy">') + '<b>' + esc(t.title) + '</b><small>' + esc(t.artist || 'Dhun') + '</small></div>';
  }
  function renderList(el, tracks, opts) {
    if (!tracks || !tracks.length) { el.innerHTML = '<p class="empty">Nothing here yet.</p>'; return; }
    regList(tracks);
    el.innerHTML = tracks.map(function (t) { return rowHTML(t, opts); }).join('');
  }
  function renderShelf(el, tracks) {
    if (!tracks || !tracks.length) { el.innerHTML = '<p class="empty">Could not load. Check connection.</p>'; return; }
    regList(tracks);
    el.innerHTML = tracks.map(shelfHTML).join('');
  }
  // Global click delegation for track rows, likes, add-to-playlist, shelf cards.
  document.addEventListener('click', function (e) {
    var like = e.target.closest('[data-like]');
    if (like) { e.stopPropagation(); toggleLike(like.getAttribute('data-like')); return; }
    var add = e.target.closest('[data-addto]');
    if (add) { e.stopPropagation(); openPlaylistPicker(add.getAttribute('data-addto')); return; }
    var rem = e.target.closest('[data-remove]');
    if (rem) { e.stopPropagation(); removeFromCurrentList(rem.getAttribute('data-remove')); return; }
    var play = e.target.closest('[data-play]');
    if (play) {
      var id = play.getAttribute('data-play');
      var t = trackReg[id]; if (!t) return;
      var container = play.closest('[data-queue]') || play.parentElement;
      var ids = Array.prototype.map.call(container.querySelectorAll('[data-play]'), function (n) { return n.getAttribute('data-play'); });
      var queue = ids.map(function (x) { return trackReg[x]; }).filter(Boolean);
      var idx = ids.indexOf(id);
      var src = container.getAttribute('data-source') || 'Dhun';
      Player.play(t, queue.length ? queue : [t], idx >= 0 ? idx : 0, src);
    }
  });

  /* ================= Home ================= */
  var homeLoaded = false;
  function loadHome() {
    var d = userData();
    if (d.recent && d.recent.length) {
      $('#recentRow').classList.remove('hidden');
      var rc = $('#recentShelf'); rc.setAttribute('data-source', 'Recently played');
      renderShelf(rc, d.recent.slice(0, 12));
      renderList($('#recentList'), d.recent.slice(0, 10));
    }
    var tc = tasteCats();
    if (tc.length) {
      var topCats = tc.slice(0, 2);
      var totW = tc.reduce(function (s, x) { return s + x.w; }, 0);
      var mr = $('#madeRow'); mr.classList.remove('hidden');
      mr.querySelector('h3').textContent = (tc[0].w / totW >= 0.5 && CATS[tc[0].cat])
        ? 'Made for you · ' + CATS[tc[0].cat].name : 'Made for you';
      var ms = $('#madeShelf'); ms.setAttribute('data-source', 'Made for you');
      Promise.all(topCats.map(function (x) {
        return DhunAPI.search(CATS[x.cat].q, 'music_songs').catch(function () { return []; });
      })).then(function (lists) {
        var seen = {};
        (d.recent || []).forEach(function (t) { seen[t.id] = 1; });
        var perArtist = {}, out = [], ptr = lists.map(function () { return 0; }), guard = 0;
        while (out.length < 12 && guard++ < 300) {
          var progressed = false;
          for (var li = 0; li < lists.length && out.length < 12; li++) {
            var list = lists[li];
            while (ptr[li] < list.length) {
              var t = list[ptr[li]++];
              if (seen[t.id]) continue;
              var ak = artistKey(t.artist);
              if ((perArtist[ak] || 0) >= 2) continue;   // many singers, not one on repeat
              perArtist[ak] = (perArtist[ak] || 0) + 1;
              seen[t.id] = 1; out.push(t); progressed = true; break;
            }
          }
          if (!progressed) break;
        }
        if (out.length) renderShelf(ms, out);
        else mr.classList.add('hidden');
      }).catch(function () { mr.classList.add('hidden'); });
    }
    if (homeLoaded) return;
    homeLoaded = true;
    var ts = $('#trendShelf'); ts.setAttribute('data-source', 'Trending in India');
    DhunAPI.search('Trending Hindi Songs 2025', 'music_songs').then(function (list) { renderShelf(ts, list.slice(0, 14)); })
      .catch(function () { if (!navigator.onLine) { showOffline(); return; } ts.innerHTML = '<p class="empty">Could not load trending. Check connection.</p>'; });
    var hl = $('#hindiList'); hl.setAttribute('data-source', 'Top Hindi Songs');
    DhunAPI.search('Top Hindi Songs 2025', 'music_songs').then(function (list) { renderList(hl, list.slice(0, 8)); })
      .catch(function () { hl.innerHTML = '<p class="empty">Could not load. Check connection.</p>'; });
    var ps = $('#punjabiShelf'); ps.setAttribute('data-source', 'Punjabi Hits');
    DhunAPI.search('Latest Punjabi Songs 2025', 'music_songs').then(function (list) { renderShelf(ps, list.slice(0, 12)); }).catch(function () { });
    var rs = $('#romanticShelf'); rs.setAttribute('data-source', 'Romantic Mood');
    DhunAPI.search('Romantic Hindi Songs', 'music_songs').then(function (list) { renderShelf(rs, list.slice(0, 12)); }).catch(function () { });
  }

  /* ================= Search ================= */
  var searchBusy = false;
  function hideSuggest() { $('#suggestBox').classList.add('hidden'); }
  /* ---------- Search history (per Dhun ID, deletable) ---------- */
  function pushSearch(q) {
    var d = userData();
    var arr = (d.searches || []).filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); });
    arr.unshift(q);
    d.searches = arr.slice(0, 10);
    saveUserData(d);
    renderHistory();
  }
  function renderHistory() {
    var d = userData();
    var list = d.searches || [];
    var box = $('#searchHistory');
    if (!list.length || $('#searchInput').value.trim()) { box.classList.add('hidden'); return; }
    $('#histList').innerHTML = list.map(function (q) {
      return '<div class="hist-row" data-hist="' + esc(q) + '"><svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><span>' + esc(q) + '</span><button class="hist-x" data-hist-del="' + esc(q) + '" aria-label="Remove"><svg class="ic" viewBox="0 0 24 24"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg></button></div>';
    }).join('');
    box.classList.remove('hidden');
  }
  $('#histList').addEventListener('click', function (e) {
    var del = e.target.closest('[data-hist-del]');
    if (del) {
      e.stopPropagation();
      var q = del.getAttribute('data-hist-del');
      var d = userData();
      d.searches = (d.searches || []).filter(function (x) { return x !== q; });
      saveUserData(d);
      renderHistory();
      return;
    }
    var row = e.target.closest('[data-hist]');
    if (!row) return;
    var s = row.getAttribute('data-hist');
    $('#searchInput').value = s;
    doSearch(s);
  });
  $('#btnClearHist').addEventListener('click', function () {
    var d = userData();
    d.searches = [];
    saveUserData(d);
    renderHistory();
    toast('Search history cleared');
  });

  function doSearch(q) {
    q = (q || '').trim(); if (!q || searchBusy) return;
    hideSuggest();
    $('#quickChips').classList.add('hidden');   // suggestions hide once a search runs
    $('#searchInput').blur();   // close the keyboard once the search starts
    $('#searchHistory').classList.add('hidden');
    pushSearch(q);
    searchBusy = true;
    var el = $('#searchResults');
    el.setAttribute('data-source', 'Search: ' + q);
    el.innerHTML = '<div class="skel-row"></div><div class="skel-row"></div><div class="skel-row"></div>';
    DhunAPI.search(q, 'music_songs').then(function (list) {
      searchBusy = false;
      if (!list.length) { el.innerHTML = '<p class="empty">No songs found for “' + esc(q) + '”.</p>'; return; }
      renderList(el, list.slice(0, 30));
    }).catch(function () {
      searchBusy = false;
      el.innerHTML = '<p class="empty">Music server is busy. Please try again in a moment.</p>';
    });
  }
  $('#btnSearch').addEventListener('click', function () { doSearch($('#searchInput').value); });
  // The keyboard's Enter / Search key submits the form on phones — that is
  // the reliable path (a bare input swallows the key in some WebViews).
  $('#searchForm').addEventListener('submit', function (e) { e.preventDefault(); doSearch($('#searchInput').value); });
  $('#searchInput').addEventListener('search', function () { doSearch(this.value); });
  $('#searchInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') doSearch(e.target.value); if (e.key === 'Escape') hideSuggest(); });

  /* Live suggestions while typing */
  var sugTimer = null, sugSeq = 0;
  $('#searchInput').addEventListener('input', function () {
    var q = this.value.trim();
    clearTimeout(sugTimer);
    if (q.length < 2) { hideSuggest(); return; }
    sugTimer = setTimeout(function () {
      var my = ++sugSeq;
      DhunAPI.suggestions(q).then(function (list) {
        if (my !== sugSeq) return;
        if ($('#searchInput').value.trim().toLowerCase() !== q.toLowerCase()) return;
        if (!list.length) { hideSuggest(); return; }
        $('#suggestBox').innerHTML = list.slice(0, 8).map(function (s) {
          return '<button class="sug-row" data-sug="' + esc(s) + '"><svg class="ic" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21"/></svg><span>' + esc(s) + '</span></button>';
        }).join('');
        $('#suggestBox').classList.remove('hidden');
      });
    }, 220);
  });
  $('#searchInput').addEventListener('blur', function () { setTimeout(hideSuggest, 150); });
  $('#suggestBox').addEventListener('click', function (e) {
    var b = e.target.closest('[data-sug]'); if (!b) return;
    var s = b.getAttribute('data-sug');
    $('#searchInput').value = s;
    hideSuggest();
    doSearch(s);
  });
  $('#quickChips').addEventListener('click', function (e) {
    var b = e.target.closest('.chip'); if (!b) return;
    $('#searchInput').value = b.textContent.trim();
    doSearch(b.getAttribute('data-q') || b.textContent);
  });
  /* Suggestion chips follow the user's taste: top categories first. */
  var CAT_CHIPS = {
    devotional: [['Bhajan', 'Best devotional bhajan songs'], ['Aarti', 'Hindu aarti collection'], ['Hanuman Chalisa', 'Hanuman Chalisa'], ['Shiv Bhakti', 'Shiv bhajan songs']],
    lofi: [['Lo-fi Hindi', 'Hindi lofi songs'], ['Chill Beats', 'Hindi chill mix songs']],
    sufi: [['Sufi Songs', 'Best sufi songs collection'], ['Qawwali', 'Best qawwali songs']],
    old: [['90s Bollywood', '90s Bollywood hits'], ['Kishore Kumar', 'Kishore Kumar songs'], ['Evergreen Hits', 'Evergreen old Hindi songs']],
    haryanvi: [['Haryanvi Hits', 'Latest Haryanvi songs'], ['Gulzaar Chhaniwala', 'Gulzaar Chhaniwala songs']],
    punjabi: [['Punjabi Pop', 'Latest Punjabi songs'], ['Sidhu Moose Wala', 'Sidhu Moose Wala songs'], ['AP Dhillon', 'AP Dhillon songs']],
    sad: [['Sad Songs', 'Sad Hindi songs'], ['Dard Bhare Gaane', 'Dard bhare gaane']],
    party: [['Party Songs', 'Bollywood party dance songs'], ['Dance Hits', 'Hindi dance songs']],
    romantic: [['Romantic Hits', 'Romantic Hindi love songs'], ['Arijit Singh', 'Arijit Singh songs'], ['Shreya Ghoshal', 'Shreya Ghoshal songs']],
    bollywood: [['Latest Bollywood', 'Latest Bollywood songs 2026'], ['New Hindi Songs', 'New Hindi songs 2026'], ['Arijit Singh', 'Arijit Singh songs']]
  };
  var DEFAULT_CHIPS = [['Arijit Singh', 'Arijit Singh'], ['Sidhu Moose Wala', 'Sidhu Moose Wala'], ['Shreya Ghoshal', 'Shreya Ghoshal'], ['AP Dhillon', 'AP Dhillon'], ['Lo-fi Hindi', 'Hindi lofi songs'], ['90s Bollywood', '90s Bollywood hits'], ['Punjabi Pop', 'Latest Punjabi songs'], ['Kishore Kumar', 'Kishore Kumar songs']];
  function renderQuickChips() {
    var picks = [], seen = {};
    var cats = [];
    try { cats = tasteCats().slice(0, 3).map(function (x) { return x.cat; }); } catch (e) { }
    if (cats.length) {
      for (var round = 0; round < 4 && picks.length < 8; round++) {
        cats.forEach(function (c) {
          var list = CAT_CHIPS[c] || [];
          if (list[round] && !seen[list[round][0]] && picks.length < 8) { seen[list[round][0]] = 1; picks.push(list[round]); }
        });
      }
    }
    if (picks.length < 4) { picks = DEFAULT_CHIPS.slice(); }
    $('#quickChips').innerHTML = picks.map(function (p) {
      return '<button class="chip" data-q="' + esc(p[1]) + '">' + esc(p[0]) + '</button>';
    }).join('');
  }
  function resetSearchIdle() {
    $('#quickChips').classList.remove('hidden');
    $('#searchResults').innerHTML = '';
  }
  $('#searchInput').addEventListener('focus', renderHistory);
  $('#searchInput').addEventListener('input', function () {
    if (!this.value.trim()) { renderHistory(); resetSearchIdle(); }
    else $('#searchHistory').classList.add('hidden');
  });


/* ================= Library / playlists ================= */
  var listCtx = { type: 'liked', id: null };
  function renderLibrary() {
    var d = userData();
    $('#likedCount').textContent = d.liked.length + (d.liked.length === 1 ? ' song' : ' songs');
    var pl = $('#playlistList');
    if (!d.playlists.length) pl.innerHTML = '<p class="empty">No playlists yet. Create one!</p>';
    else pl.innerHTML = d.playlists.map(function (p) {
      return '<div class="glass lib-card" data-openpl="' + p.id + '" style="margin-bottom:10px"><div class="lib-ic" style="background:linear-gradient(145deg,#ffb35e,#ff7a3d)">' + ICONS.music + '</div><div><b>' + esc(p.name) + '</b><small>' + p.tracks.length + ' songs</small></div><span class="chev">' + ICONS.chevR + '</span></div>';
    }).join('');
    Array.prototype.forEach.call(pl.querySelectorAll('[data-openpl]'), function (n) {
      n.addEventListener('click', function () { openPlaylist('playlist', n.getAttribute('data-openpl')); });
    });
    renderList($('#recentList'), (d.recent || []).slice(0, 10));
    var rl = $('#recentList'); rl.setAttribute('data-source', 'Recently played');
  }
  $('#likedCard').addEventListener('click', function () { openPlaylist('liked', null); });
  function openPlaylist(type, id) {
    listCtx = { type: type, id: id };
    var d = userData();
    var tracks, title, sub;
    if (type === 'liked') { tracks = d.liked; title = 'Liked Songs'; sub = tracks.length + ' songs'; $('#plDelete').classList.add('hidden'); }
    else {
      var p = d.playlists.filter(function (x) { return x.id === id; })[0];
      if (!p) return;
      tracks = p.tracks; title = p.name; sub = tracks.length + ' songs'; $('#plDelete').classList.remove('hidden');
    }
    $('#plTitle').textContent = title;
    $('#plSub').textContent = sub;
    var el = $('#plTracks');
    el.setAttribute('data-source', title);
    renderList(el, tracks, { removeFrom: true });
    showPage('playlist');
  }
  function removeFromCurrentList(tid) {
    var d = userData();
    if (listCtx.type === 'liked') d.liked = d.liked.filter(function (x) { return x.id !== tid; });
    else {
      var p = d.playlists.filter(function (x) { return x.id === listCtx.id; })[0];
      if (p) p.tracks = p.tracks.filter(function (x) { return x.id !== tid; });
    }
    saveUserData(d);
    openPlaylist(listCtx.type, listCtx.id);
    refreshLikeIcons();
  }
  $('#plPlayAll').addEventListener('click', function () {
    var d = userData();
    var tracks = listCtx.type === 'liked' ? d.liked : (d.playlists.filter(function (x) { return x.id === listCtx.id; })[0] || {}).tracks;
    if (tracks && tracks.length) Player.play(tracks[0], tracks, 0, $('#plTitle').textContent);
  });
  $('#plDelete').addEventListener('click', function () {
    var d = userData();
    d.playlists = d.playlists.filter(function (x) { return x.id !== listCtx.id; });
    saveUserData(d); toast('Playlist deleted'); showPage('library');
  });
  $('#btnNewPlaylist').addEventListener('click', function () {
    showModal('<h3>New playlist</h3><label class="fld"><span>Playlist name</span><input id="npName" placeholder="My favourites"></label><button class="btn-accent" id="npCreate">Create</button>');
    $('#npCreate').addEventListener('click', function () {
      var name = $('#npName').value.trim(); if (!name) return;
      var d = userData();
      d.playlists.push({ id: rid(8), name: name, tracks: [] });
      saveUserData(d); hideModal(); renderLibrary(); toast('Playlist created');
    });
  });

  function toggleLike(tid) {
    var t = trackReg[tid]; if (!t) return;
    var d = userData();
    var i = -1;
    d.liked.forEach(function (x, ix) { if (x.id === tid) i = ix; });
    if (i >= 0) { d.liked.splice(i, 1); toast('Removed from Liked Songs'); }
    else {
      d.liked.unshift(t);
      var lcat = categorize(t);
      d.taste.cats[lcat] = (d.taste.cats[lcat] || 0) + 3;
      toast('Added to Liked Songs');
    }
    saveUserData(d);
    refreshLikeIcons();
    if (currentPage === 'library') renderLibrary();
  }
  function refreshLikeIcons() {
    var d = userData();
    $$('[data-like]').forEach(function (b) {
      var on = d.liked.some(function (x) { return x.id === b.getAttribute('data-like'); });
      b.classList.toggle('liked', on);
    });
    if (Player.current) {
      var on2 = d.liked.some(function (x) { return x.id === Player.current.id; });
      $('#mpLike').classList.toggle('liked', on2);
      $('#plLike').classList.toggle('liked', on2);
    }
  }
  function openPlaylistPicker(tid) {
    var t = trackReg[tid]; if (!t) return;
    var d = userData();
    var rows = d.playlists.map(function (p) {
      return '<button class="menu-row" data-pick="' + p.id + '"><span class="mr-ic">' + ICONS.music + '</span> ' + esc(p.name) + ' <i>' + p.tracks.length + '</i></button>';
    }).join('') || '<p class="empty">No playlists yet.</p>';
    showModal('<h3>Add to playlist</h3>' + rows + '<button class="menu-row" id="pickNew"><span class="mr-ic">' + ICONS.plus + '</span> New playlist</button>');
    $$('#modalCard [data-pick]').forEach(function (b) {
      b.addEventListener('click', function () {
        var dd = userData();
        var p = dd.playlists.filter(function (x) { return x.id === b.getAttribute('data-pick'); })[0];
        if (p && !p.tracks.some(function (x) { return x.id === tid; })) { p.tracks.push(t); saveUserData(dd); }
        hideModal(); toast('Added to ' + (p ? p.name : 'playlist'));
      });
    });
    $('#pickNew').addEventListener('click', function () {
      hideModal(); $('#btnNewPlaylist').click();
    });
  }

  /* ================= Modal ================= */
  function showModal(html) { $('#modalCard').innerHTML = html; $('#modal').classList.remove('hidden'); }
  function hideModal() { $('#modal').classList.add('hidden'); }
  $('#modal').addEventListener('click', function (e) { if (e.target === e.currentTarget) hideModal(); });

  /* ---------- Back button (Android APK): step back inside the app first,
     and always ask before exiting ---------- */
  window.__dhunBack = function () {
    try {
      if (!$('#modal').classList.contains('hidden')) { hideModal(); return 'handled'; }
      if (!$('#player').classList.contains('hidden')) { closePlayer(); return 'handled'; }
      if (!$('#page-playlist').classList.contains('hidden')) { showPage('library'); return 'handled'; }
      if (!$('#page-admin').classList.contains('hidden')) { showPage('profile'); return 'handled'; }
      showModal('<h3>Exit Dhun?</h3><p style="font-weight:600;color:var(--ink2);line-height:1.55">The music will stop. Are you sure you want to exit?</p><br>' +
        '<div style="display:flex;gap:10px"><button class="btn-glass" id="btnExitStay" style="flex:1">Stay</button><button class="btn-accent" id="btnExitYes" style="flex:1;width:auto">Exit</button></div>');
      $('#btnExitStay').addEventListener('click', hideModal);
      $('#btnExitYes').addEventListener('click', function () {
        hideModal();
        if (window.DhunBridge && DhunBridge.exitApp) DhunBridge.exitApp();
        else toast('You can close this tab to exit Dhun');
      });
      return 'handled';
    } catch (e) { return 'none'; }
  };

  /* ================= Data Saver ================= */
  function applyDataSaver(rerender) {
    var on = dataSaver();
    document.body.classList.toggle('datasaver', on);
    DhunAPI.setDataSaver(on);
    var tg = $('#dsToggle'); if (tg) tg.checked = on;
    if (rerender) {
      homeLoaded = false;
      loadHome();
      renderLibrary();
      if (Player.current) updatePlayerUI();
      renderQueue();
      Player.preloaded = null;
      maybePreload();
    }
  }
  $('#dsToggle').addEventListener('change', function () {
    var d = userData();
    d.prefs.dataSaver = this.checked;
    saveUserData(d);
    applyDataSaver(true);
    toast(this.checked ? 'Data Saver ON — images off, lower quality' : 'Data Saver OFF');
  });

  /* ================= Restrict login to other devices ================= */
  $('#lockToggle').addEventListener('change', function () {
    var el = this, want = this.checked;
    if (!session) { el.checked = !want; return; }
    Store.setLocked(session.code, session.sessionId, want).then(function (res) {
      if (!res || !res.ok) { el.checked = !want; toast('Could not update. Try again.'); return; }
      session.locked = want;
      localStorage.setItem('dhun_session', JSON.stringify(session));
      toast(want ? 'Login restricted to this device' : 'Other devices can now log in with your Dhun ID');
    }).catch(function () { el.checked = !want; toast('Could not update. Try again.'); });
  });

  /* ================= Profile ================= */
  function fmtListen(sec) {
    sec = Math.floor(sec || 0);
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    if (h > 0) return h + ' h ' + m + ' min';
    if (m > 0) return m + ' min';
    return sec + ' sec';
  }
  function renderProfile() {
    if (!session) return;
    $('#profName').textContent = session.name + (session.role === 'admin' ? ' (Admin)' : '');
    $('#profCode').textContent = 'Dhun ID: ' + session.code.slice(0, 3) + '••••' + session.code.slice(-2);
    $('#profDevice').textContent = 'Device: ' + deviceName();
    $('#profListen').textContent = fmtListen(userData().stats.listened);
    var lt = $('#lockToggle'); if (lt) lt.checked = !session || session.locked !== false;
    $('#instName').textContent = DhunAPI.instanceName();
  }
  $('#btnEditName').addEventListener('click', function () {
    if (!session) return;
    showModal('<h3>Edit name</h3><label class="fld"><span>Your name</span><input id="editNameInput" maxlength="40" value="' + esc(session.name) + '"></label><button class="btn-accent" id="saveNameBtn">Save</button>');
    $('#saveNameBtn').addEventListener('click', function () {
      var name = $('#editNameInput').value.trim();
      if (!name) { toast('Name cannot be empty'); return; }
      var btn = this;
      btn.disabled = true;
      btn.classList.add('loading');
      btn.innerHTML = '<span class="spinner"></span>Saving…';
      var t0 = Date.now();
      Store.rename(session.code, session.sessionId, name).then(function (res) {
        if (res && res.ok === false) {
          btn.disabled = false; btn.classList.remove('loading'); btn.textContent = 'Save';
          toast(res.error || 'Could not save name'); return;
        }
        var wait = Math.max(0, 900 - (Date.now() - t0));
        setTimeout(function () {
          session.name = name;
          localStorage.setItem('dhun_session', JSON.stringify(session));
          hideModal();
          renderProfile();
          var hr = new Date().getHours();
          $('#greeting').textContent = (hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening') + ', ' + session.name;
          toast('Name updated');
        }, wait);
      }).catch(function () {
        btn.disabled = false; btn.classList.remove('loading'); btn.textContent = 'Save';
        toast('Could not save name. Try again.');
      });
    });
  });
  $('#menuAdmin').addEventListener('click', function () { showPage('admin'); });
  $('#menuLogout').addEventListener('click', doLogout);
  $('#menuInstance').addEventListener('click', function () {
    localStorage.removeItem('dhun_instance');
    toast('Music server reset to Auto');
    setTimeout(function () { renderProfile(); }, 300);
  });
  $('#menuBackend').addEventListener('click', function () {
    var status = DEMO
      ? '<p style="font-weight:600;color:var(--ink2);line-height:1.55">Currently in <b>TRIAL / DEMO mode</b>: Dhun IDs and sessions are stored only on this device, so the one-device rule works per device/browser for testing the full flow.<br><br>For real multi-device enforcement, deploy the free Apps Script backend from the <b>backend</b> folder of this repo (2-minute setup, same as StuDy) and paste its URL below.</p>'
      : '<p style="font-weight:600;color:var(--ink2)">Connected to your backend:<br><b style="word-break:break-all">' + esc(BACKEND) + '</b></p>';
    showModal('<h3>Backend Connection</h3>' + status + '<br><label class="fld"><span>Backend URL (Apps Script Web App)</span><input id="beUrl" placeholder="https://script.google.com/macros/s/…" value="' + esc(BACKEND) + '"></label><button class="btn-accent" id="beSave">Save &amp; Reload</button>');
    $('#beSave').addEventListener('click', function () {
      var v = $('#beUrl').value.trim();
      if (v) localStorage.setItem('dhun_backend', v); else localStorage.removeItem('dhun_backend');
      doLogout();
      location.reload();
    });
  });

  /* ================= Player ================= */
  var audio = $('#audio');
  var fadeTimer = null;
  function fadeOutCurrent(ms) {
    if (audio.paused || !audio.src) return;
    if (fadeTimer) clearInterval(fadeTimer);
    var steps = 12, i = 0, startVol = audio.volume;
    fadeTimer = setInterval(function () {
      i++;
      audio.volume = Math.max(0, startVol * (1 - i / steps));
      if (i >= steps) { clearInterval(fadeTimer); fadeTimer = null; audio.pause(); }
    }, ms / steps);
  }
  function cancelFade() {
    if (fadeTimer) { clearInterval(fadeTimer); fadeTimer = null; }
    audio.volume = 1;
  }
  var Player = {
    current: null, queue: [], index: -1, shuffle: false, repeat: 0, source: 'Dhun', related: [], loading: false,
    play: function (track, queue, index, source) {
      Player.queue = queue || [track];
      Player.index = (typeof index === 'number') ? index : 0;
      Player.source = source || 'Dhun';
      Player.load(track);
    },
    load: function (track) {
      if (!track) return;
      fadeOutCurrent(300);
      Player._seq = (Player._seq || 0) + 1;
      var mySeq = Player._seq;
      Player.current = reg(track);
      Player.loading = true;
      updatePlayerUI();
      openMini();
      paintSeek(0); $('#plSeek').value = 0;
      var pre = null;
      if (Player.preloaded && Player.preloaded.id === track.id) pre = Player.preloaded.s;
      Player.preloaded = null;
      var streamP = (pre && pre.audio) ? Promise.resolve(pre) : DhunAPI.streams(track);
      streamP.then(function (s) {
        if (mySeq !== Player._seq) return; // a newer song was selected meanwhile
        Player.loading = false;
        if (!s.audio) { toast('Could not load this song. Trying next…'); return Player.next(true); }
        if (s.title) { Player.current.title = s.title; }
        if (s.artist) { Player.current.artist = s.artist; }
        if (s.thumb) { Player.current.thumb = s.thumb; }
        cancelFade();
        Player._streamObj = s; Player._altUsed = false;
        audio.src = s.audio;
        audio.play().catch(function () { });
        notePlay(Player.current);
        Player.related = tasteSort(regList(s.related || []), Player.current);
        renderQueue();
        updatePlayerUI();
        pushRecent(Player.current);
      }).catch(function () {
        if (mySeq !== Player._seq) return;
        Player.loading = false;
        toast('Music server busy. Trying next song…');
        Player.next(true);
      });
    },
    next: function (auto) {
      if (Player.repeat === 2 && auto) { cancelFade(); audio.currentTime = 0; audio.play().catch(function () { }); return; }
      if (!Player.queue.length) return;
      var plan = planNext(auto);
      Player._planned = null;
      if (!plan) { stopAudio(); return; }
      if (plan.related) { Player.related.shift(); Player.queue = [plan.track]; Player.index = 0; Player.load(plan.track); return; }
      Player.index = plan.index;
      Player.load(plan.track);
    },
    prev: function () {
      if (audio.currentTime > 4 || Player.index <= 0) { audio.currentTime = 0; return; }
      Player.index -= 1;
      Player.load(Player.queue[Player.index]);
    }
  };
  window.Player = Player;

  /* ===== Preload: the next song is fetched + buffered before this one ends ===== */
  var preAudio = document.createElement('audio');
  preAudio.preload = 'auto';
  function planNext(auto) {
    if (!Player.queue.length || !Player.current) return null;
    if (Player.shuffle && Player.queue.length > 1) {
      if (Player._planned && Player._planned.forIndex === Player.index) return Player._planned;
      var i;
      do { i = Math.floor(Math.random() * Player.queue.length); } while (i === Player.index);
      Player._planned = { track: Player.queue[i], index: i, forIndex: Player.index };
      return Player._planned;
    }
    var n = Player.index + 1;
    if (n < Player.queue.length) return { track: Player.queue[n], index: n };
    if (Player.repeat === 1) return { track: Player.queue[0], index: 0 };
    if (Player.related.length) return { track: Player.related[0], index: -1, related: true };
    return null;
  }
  function maybePreload() {
    if (Player.repeat === 2) { Player.preloaded = null; return; }
    var plan = planNext(false);
    if (!plan) { Player.preloaded = null; return; }
    if (Player.preloaded && Player.preloaded.id === plan.track.id) return;
    var entry = { id: plan.track.id, s: null };
    Player.preloaded = entry;
    DhunAPI.streams(plan.track).then(function (s) {
      if (Player.preloaded !== entry) return; // superseded by a newer plan
      entry.s = s;
      if (s && s.audio) { try { preAudio.src = s.audio; preAudio.load(); } catch (e) { } }
    }).catch(function () { });
  }

  function pushRecent(t) {
    var d = userData();
    d.recent = [t].concat(d.recent.filter(function (x) { return x.id !== t.id; })).slice(0, 30);
    saveUserData(d);
    var rc = $('#recentShelf');
    $('#recentRow').classList.remove('hidden');
    rc.setAttribute('data-source', 'Recently played');
    renderShelf(rc, d.recent.slice(0, 12));
  }
  function stopAudio() {
    audio.pause();
    updatePlayButtons();
  }
  function openMini() { $('#miniPlayer').classList.remove('hidden'); }
  function restoreMini() { if (Player.current) openMini(); }
  function updatePlayButtons() {
    var ic = audio.paused ? ICONS.play : ICONS.pause;
    $('#mpPlay').innerHTML = ic;
    $('#plPlay').innerHTML = ic;
  }
  function updatePlayerUI() {
    var t = Player.current; if (!t) return;
    var ds = dataSaver();
    if (!ds) {
      $('#mpThumb').src = t.thumb;
      $('#plArt').src = t.thumb;
      $('#playerBg').style.backgroundImage = 'url(' + t.thumb + ')';
    } else {
      $('#mpThumb').removeAttribute('src');
      $('#plArt').removeAttribute('src');
      $('#playerBg').style.backgroundImage = 'none';
    }
    $('#mpTitle').textContent = t.title; $('#mpArtist').textContent = t.artist || '';
    $('#plTitle2').textContent = t.title; $('#plArtist2').textContent = t.artist || '';
    $('#plSource').textContent = Player.source;
    document.title = t.title + ' · Dhun';
    refreshLikeIcons();
    highlightPlaying();
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: t.title, artist: t.artist || '', album: 'Dhun',
          artwork: ds ? [] : [{ src: t.thumb, sizes: '512x512', type: 'image/jpeg' }]
        });
        navigator.mediaSession.setActionHandler('play', function () { audio.play(); });
        navigator.mediaSession.setActionHandler('pause', function () { audio.pause(); });
        navigator.mediaSession.setActionHandler('previoustrack', function () { Player.prev(); });
        navigator.mediaSession.setActionHandler('nexttrack', function () { Player.next(); });
      } catch (e) { }
    }
  }
  function highlightPlaying() {
    $$('.trow').forEach(function (r) {
      r.classList.toggle('playing', !!(Player.current && r.getAttribute('data-play') === Player.current.id));
    });
  }
  function renderQueue() {
    var q = $('#queueList');
    var upcoming = Player.queue.slice(Player.index + 1);
    q.setAttribute('data-source', Player.source);
    if (!upcoming.length) q.innerHTML = '<p class="empty">End of queue — related songs will autoplay.</p>';
    else {
      regList(upcoming);
      q.innerHTML = upcoming.map(function (t) { return rowHTML(t); }).join('');
      // clicking an "up next" row should jump within the real queue
      Array.prototype.forEach.call(q.querySelectorAll('[data-play]'), function (n) {
        n.addEventListener('click', function () {
          var id = n.getAttribute('data-play');
          var ix = Player.queue.findIndex(function (x) { return x.id === id; });
          if (ix >= 0) { Player.index = ix; Player.load(Player.queue[ix]); }
        });
      });
    }
    var rl = $('#relatedList');
    rl.setAttribute('data-source', 'You might also like');
    renderList(rl, Player.related.slice(0, 10));
  }

  /* ============ Taste: follows the KIND of music, not one singer ============
     Every track is classified into a taste category (devotional, new
     Bollywood, Punjabi, lo-fi…). Plays and likes build the account's own
     taste profile over time, and recommendations are drawn from those
     categories across many singers and channels. */
  var CATS = {
    devotional: { name: 'Devotional', q: 'Best devotional bhajan songs' },
    lofi: { name: 'Lo-fi', q: 'Hindi lofi songs' },
    sufi: { name: 'Sufi', q: 'Best sufi songs collection' },
    old: { name: 'Evergreen Old', q: 'Evergreen old Hindi songs' },
    haryanvi: { name: 'Haryanvi', q: 'Latest Haryanvi songs' },
    punjabi: { name: 'Punjabi', q: 'Latest Punjabi songs' },
    sad: { name: 'Sad', q: 'Sad Hindi songs' },
    party: { name: 'Party', q: 'Bollywood party dance songs' },
    romantic: { name: 'Romantic', q: 'Romantic Hindi love songs' },
    bollywood: { name: 'Bollywood', q: 'Latest Bollywood songs 2026' }
  };
  var CAT_RULES = [
    ['devotional', ['bhajan', 'aarti', 'mantra', 'bhakti', 'devotional', 'chalisa', 'hanuman', 'mahadev', 'bholenath', 'krishna', 'radhe', 'shyam', 'siya ram', 'ram ji', 'ganesh', 'durga', 'lakshmi', 'laxmi', 'saraswati', 'sai baba', 'kirtan', 'satsang', 'shabad', 'ardas', 'waheguru', 'om namah', 'jagran', 'vaishno', 'bhagwan']],
    ['lofi', ['lofi', 'lo-fi', 'slowed', 'reverb']],
    ['sufi', ['sufi', 'qawwali', 'nusrat', 'rahat fateh']],
    ['old', ['evergreen', 'old hindi', 'old songs', 'classic hits', 'retro', '90s songs', '80s songs', 'kishore kumar', 'lata mangeshkar', 'mohammed rafi', 'mohd rafi', 'asha bhosle', 'purane gaane']],
    ['haryanvi', ['haryanvi', 'chhaniwala', 'masoom sharma', 'sapna choudhary', 'renuka panwar']],
    ['punjabi', ['punjabi', 'sidhu moose', 'diljit', 'karan aujla', 'ap dhillon', 'amrinder gill', 'gippy grewal', 'guru randhawa', 'jass manak']],
    ['sad', ['sad song', 'dard', 'judai', 'bewafa', 'broken heart']],
    ['party', ['party song', 'dance song', 'dj remix', 'club mix']],
    ['romantic', ['romantic', 'love song', 'ishq', 'mohabbat']]
  ];
  function categorize(t) {
    if (!t) return 'bollywood';
    var s = ((t.title || '') + ' ' + (t.artist || '')).toLowerCase();
    for (var i = 0; i < CAT_RULES.length; i++) {
      var words = CAT_RULES[i][1];
      for (var j = 0; j < words.length; j++) if (s.indexOf(words[j]) >= 0) return CAT_RULES[i][0];
    }
    return 'bollywood';
  }
  function tasteCats() {
    if (!session) return [];
    var d = userData(), w = {};
    function add(cat, n) { if (cat) w[cat] = (w[cat] || 0) + n; }
    Object.keys(d.taste.cats || {}).forEach(function (c) { add(c, d.taste.cats[c]); });
    d.liked.forEach(function (t) { add(categorize(t), 3); });
    (d.recent || []).forEach(function (t) { add(categorize(t), 1); });
    Object.keys(d.stats.plays || {}).forEach(function (id) { var p = d.stats.plays[id]; add(categorize({ title: p.t, artist: p.a }), (p.c || 1) * 2); });
    return Object.keys(w).sort(function (a, b) { return w[b] - w[a]; }).map(function (c) { return { cat: c, w: w[c] }; });
  }
  function notePlay(t) {
    if (!session || !t) return;
    var d = userData();
    var p = d.stats.plays[t.id] || { c: 0, a: t.artist || '', t: t.title || '' };
    p.c++; p.a = t.artist || p.a; p.t = t.title || p.t;
    d.stats.plays[t.id] = p;
    var cat = categorize(t);
    d.taste.cats[cat] = (d.taste.cats[cat] || 0) + 1;
    saveUserData(d);
  }
  function artistKey(a) { return String(a || '').toLowerCase().split('•')[0].split(',')[0].trim(); }
  function tasteArtists() {
    if (!session) return [];
    var d = userData(), w = {};
    function add(a, n) { var k = artistKey(a); if (k && k.length > 2) w[k] = (w[k] || 0) + n; }
    d.liked.forEach(function (t) { add(t.artist, 3); });
    (d.recent || []).forEach(function (t) { add(t.artist, 1); });
    Object.keys(d.stats.plays).forEach(function (id) { var p = d.stats.plays[id]; add(p.a, (p.c || 1) * 2); });
    return Object.keys(w).sort(function (a, b) { return w[b] - w[a]; });
  }
  function tasteSort(list, current) {
    if (!current) return list;
    var myCats = tasteCats().slice(0, 3).map(function (x) { return x.cat; });
    var curCat = categorize(current), cur = artistKey(current.artist);
    var scored = list.map(function (t, i) {
      var s = 0, cat = categorize(t), k = artistKey(t.artist);
      if (cat === curCat) s += 3;
      if (myCats.indexOf(cat) >= 0) s += 2;
      if (k && k === cur) s += 0.5;
      return { t: t, s: s, i: i };
    }).sort(function (a, b) { return (b.s - a.s) || (a.i - b.i); });
    // Space artists out: the same singer should not repeat within 2 slots.
    var pool = scored.map(function (x) { return x.t; }), out = [], prev1 = '', prev2 = '';
    while (pool.length) {
      var pick = -1;
      for (var j = 0; j < pool.length; j++) {
        var ak = artistKey(pool[j].artist);
        if (ak !== prev1 && ak !== prev2) { pick = j; break; }
      }
      if (pick < 0) pick = 0;
      var chosen = pool.splice(pick, 1)[0];
      out.push(chosen);
      prev2 = prev1; prev1 = artistKey(chosen.artist);
    }
    return out;
  }

  audio.addEventListener('play', updatePlayButtons);
  audio.addEventListener('pause', updatePlayButtons);
  audio.addEventListener('ended', function () { Player.next(true); });
  // If the winning server's link fails, swap once to the backup link.
  audio.addEventListener('error', function () {
    var so = Player._streamObj;
    if (!so || Player._altUsed || !so.alt || !Player.current) return;
    Player._altUsed = true;
    audio.src = so.alt;
    audio.play().catch(function () { });
  });
  var lastT = 0, listenBuf = 0;
  function flushListen() {
    if (!session || listenBuf < 1) { listenBuf = 0; return; }
    var d = userData();
    d.stats.listened = (d.stats.listened || 0) + listenBuf;
    listenBuf = 0;
    saveUserData(d);
    if (!$('#page-profile').classList.contains('hidden')) $('#profListen').textContent = fmtListen(d.stats.listened);
  }
  audio.addEventListener('timeupdate', function () {
    if (audio.duration) {
      var p = audio.currentTime / audio.duration;
      $('#mpBar').style.width = (p * 100) + '%';
      if (document.activeElement !== $('#plSeek')) { $('#plSeek').value = Math.round(p * 1000); paintSeek(p * 100); }
      $('#plCur').textContent = fmt(audio.currentTime);
      $('#plDur').textContent = fmt(audio.duration);
    }
    if (!audio.paused && lastT) {
      var delta = audio.currentTime - lastT;
      if (delta > 0 && delta < 2.5) { listenBuf += delta; if (listenBuf >= 15) flushListen(); }
    }
    lastT = audio.currentTime;
    if (audio.duration && (audio.duration - audio.currentTime < 45 || audio.currentTime > audio.duration / 2) && (!Player.preloaded || !Player.preloaded.s)) maybePreload();
  });
  audio.addEventListener('pause', function () { flushListen(); lastT = 0; });
  audio.addEventListener('seeked', function () { lastT = audio.currentTime; });
  $('#plSeek').addEventListener('input', function () {
    paintSeek(this.value / 10);
    if (audio.duration) { audio.currentTime = (this.value / 1000) * audio.duration; $('#plCur').textContent = fmt(audio.currentTime); }
  });
  function togglePlay() { if (audio.paused) { cancelFade(); audio.play().catch(function () { }); } else audio.pause(); }
  $('#mpPlay').addEventListener('click', function (e) { e.stopPropagation(); togglePlay(); });
  $('#plPlay').addEventListener('click', togglePlay);
  $('#mpNext').addEventListener('click', function (e) { e.stopPropagation(); Player.next(); });
  $('#plNext').addEventListener('click', function () { Player.next(); });
  $('#plPrev').addEventListener('click', function () { Player.prev(); });
  $('#mpLike').addEventListener('click', function (e) { e.stopPropagation(); if (Player.current) toggleLike(Player.current.id); });
  $('#plLike').addEventListener('click', function () { if (Player.current) toggleLike(Player.current.id); });
  $('#plAddTo').addEventListener('click', function () { if (Player.current) openPlaylistPicker(Player.current.id); });
  $('#plShuffle').addEventListener('click', function () {
    Player.shuffle = !Player.shuffle;
    this.classList.toggle('on', Player.shuffle);
    Player._planned = null; Player.preloaded = null; maybePreload();
    toast('Shuffle ' + (Player.shuffle ? 'ON' : 'OFF'));
  });
  $('#plRepeat').addEventListener('click', function () {
    Player.repeat = (Player.repeat + 1) % 3;
    this.classList.toggle('on', Player.repeat > 0);
    this.querySelector('.rep1').classList.toggle('hidden', Player.repeat !== 2);
    Player.preloaded = null; maybePreload();
    toast(Player.repeat === 0 ? 'Repeat OFF' : Player.repeat === 1 ? 'Repeat ALL' : 'Repeat ONE');
  });
  function paintSeek(pct) { $('#plSeek').style.setProperty('--p', pct + '%'); }
  function openPlayer() {
    $('#player').classList.remove('hidden');
    document.documentElement.classList.add('locked');
    document.body.classList.add('locked');
  }
  function closePlayer() {
    $('#player').classList.add('hidden');
    document.documentElement.classList.remove('locked');
    document.body.classList.remove('locked');
  }
  $('#miniPlayer').addEventListener('click', openPlayer);
  $('#plClose').addEventListener('pointerdown', function (e) { e.preventDefault(); closePlayer(); });
  $('#plQueueBtn').addEventListener('pointerdown', function (e) {
    e.preventDefault();
    var box = $('#queueBox');
    var willShow = box.classList.contains('hidden');
    box.classList.toggle('hidden', !willShow);
    if (willShow) {
      $('#queueList').innerHTML = '<div class="q-loading"><span class="spinner-dark"></span>Loading line-up…</div>';
      $('#relatedList').innerHTML = '';
      setTimeout(renderQueue, 450);
    }
  });

  /* ================= Admin ================= */
  function askAdminPassword(cb) {
    showModal('<h3>Admin password</h3><p class="modal-sub">Creating or deleting a Dhun ID needs the admin password.</p><label class="fld"><span>Password</span><input id="adminPwdInput" type="password" placeholder="Enter admin password" autocomplete="off"></label><button class="btn-accent" id="adminPwdBtn">Confirm</button>');
    $('#adminPwdBtn').addEventListener('click', function () {
      var v = $('#adminPwdInput').value;
      if (v !== window.DHUN_CONFIG.ADMIN_PASSWORD) { toast('Wrong password'); return; }
      hideModal();
      cb(v);
    });
    setTimeout(function () { var i = $('#adminPwdInput'); if (i) i.focus(); }, 60);
  }
  function renderAdmin() {
    if (!session || session.role !== 'admin') return;
    Store.listCodes(session.code, session.sessionId).then(function (res) {
      if (!res.ok) { $('#codeList').innerHTML = '<p class="empty">Could not load Dhun IDs.</p>'; return; }
      $('#codeList').innerHTML = res.codes.map(function (c) {
        var when = c.lastLogin ? new Date(c.lastLogin).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'never';
        return '<div class="glass code-card">' +
          '<div class="cc-top"><b>' + esc(c.name) + '</b>' +
          (c.role === 'admin' ? '<span class="badge adm">ADMIN</span>' : '') +
          '<span class="badge ' + (c.active ? '' : 'off') + '">' + (c.active ? 'ACTIVE' : 'REVOKED') + '</span></div>' +
          '<span class="cc-code">' + esc(c.code) + '</span>' +
          '<small>' + (c.sessionId ? '<span class="dot on"></span>Logged in on: ' + esc(c.device || 'a device') : '<span class="dot"></span>Not logged in anywhere') + ' · Last login: ' + when + '</small>' +
          (c.role !== 'admin' ? '<div class="cc-actions">' +
            (c.active ? '<button data-act="revoke" data-code="' + c.code + '">Revoke</button>' : '<button data-act="activate" data-code="' + c.code + '">Activate</button>') +
            (c.sessionId ? '<button data-act="kick" data-code="' + c.code + '">Logout device</button>' : '') +
            '<button class="red" data-act="delete" data-code="' + c.code + '">Delete</button>' +
            '</div>' : '') +
          '</div>';
      }).join('');
      $$('#codeList [data-act]').forEach(function (b) {
        b.addEventListener('click', function () {
          var act = b.getAttribute('data-act'), target = b.getAttribute('data-code');
          if (act === 'delete') {
            if (!confirm('Delete Dhun ID ' + target + ' permanently?')) return;
            askAdminPassword(function (pwd) {
              Store.remove(session.code, session.sessionId, target, pwd).then(function (res) {
                if (res && res.ok === false) { toast(res.error || 'Could not delete'); return; }
                toast('Dhun ID deleted');
                renderAdmin();
              });
            });
            return;
          }
          var p = act === 'revoke' ? Store.setActive(session.code, session.sessionId, target, false)
            : act === 'activate' ? Store.setActive(session.code, session.sessionId, target, true)
            : Store.kick(session.code, session.sessionId, target);
          p.then(function () { toast('Done'); renderAdmin(); });
        });
      });
    });
  }
  $('#btnCreateCode').addEventListener('click', function () {
    var name = $('#newCodeName').value.trim();
    var val = $('#newCodeValue').value.trim();
    if (val && !/^\d{10}$/.test(val)) { $('#createMsg').textContent = ''; toast('Dhun ID must be exactly 10 digits'); return; }
    if (!val) { val = ''; while (!val || val === '9588293680') { val = String(Math.floor(1000000000 + Math.random() * 9000000000)); } }
    askAdminPassword(function (pwd) {
      Store.createCode(session.code, session.sessionId, name, val, pwd).then(function (res) {
        if (!res.ok) { toast(res.error || 'Could not create Dhun ID'); return; }
        $('#newCodeName').value = ''; $('#newCodeValue').value = '';
        $('#createMsg').textContent = 'Dhun ID created for ' + (name || 'User') + ': ' + val + ' — share it with them.';
        renderAdmin();
      });
    });
  });

  /* ================= Init ================= */
  var bootT0 = Date.now();
  function finishBoot(toApp) {
    var wait = Math.max(0, 1150 - (Date.now() - bootT0));
    setTimeout(function () {
      if (toApp) enterApp();
      var sp = $('#splash');
      if (sp) { sp.classList.add('hide'); setTimeout(function () { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 650); }
    }, wait);
  }
  function init() {
    audio.volume = 1;
    renderBoxes();
    if (session && session.code && session.sessionId) {
      Store.validate(session.code, session.sessionId).then(function (res) {
        if (res.ok) {
          // refresh name/role from codes in demo mode
          if (DEMO) {
            var rec = null;
            Store._codes().forEach(function (c) { if (c.code === session.code) rec = c; });
            if (rec) { session.name = rec.name; session.role = rec.role; }
          }
          if (res.locked !== undefined) session.locked = !!res.locked;
          finishBoot(true);
        } else {
          session = null; localStorage.removeItem('dhun_session');
          finishBoot(false);
        }
      }).catch(function () { finishBoot(true); });
    } else {
      finishBoot(false);
    }
    if (navigator.serviceWorker && navigator.serviceWorker.register) {
      navigator.serviceWorker.register('sw.js').catch(function () { });
    }
  }

  /* App-like behaviour: frosted top bar on scroll, no zoom, no long-press copy */
  window.addEventListener('scroll', function () {
    var tb = document.querySelector('.topbar');
    if (tb) tb.classList.toggle('scrolled', window.scrollY > 6);
  }, { passive: true });
  document.addEventListener('contextmenu', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    if (tag !== 'INPUT' && tag !== 'TEXTAREA') e.preventDefault();
  });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); }, { passive: false });

  init();
})();
