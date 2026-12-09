// Dhun music API — two engines with automatic failover.
//  1) Piped instances: full YouTube catalogue (search + streams), no API key.
//  2) JioSaavn unofficial API: used to resolve playback when a Piped
//     instance cannot extract the YouTube stream (happens whenever YouTube
//     changes something). Its CDN audio plays directly in the browser.
(function () {
  var INSTANCES = [
    'https://api.piped.private.coffee',
    'https://pipedapi.ducks.party',
    'https://pipedapi.kavin.rocks',
    'https://pipedapi.adminforge.de',
    'https://pipedapi.reallyaweso.me',
    'https://pipedapi.leptons.xyz'
  ];
  var SAAVN_BASES = ['https://saavn.vercel.app/api', 'https://saavn.sumit.co/api'];
  var DATA_SAVER = false;
  var current = localStorage.getItem('dhun_instance') || '';

  function fetchT(url, ms) {
    var c = new AbortController();
    var t = setTimeout(function () { c.abort(); }, ms || 9000);
    return fetch(url, { signal: c.signal }).then(function (r) {
      clearTimeout(t);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).catch(function (e) { clearTimeout(t); throw e; });
  }

  // Try the remembered instance first, then the rest in order.
  function api(path) {
    var order = INSTANCES.slice();
    if (current) { order = [current].concat(order.filter(function (i) { return i !== current; })); }
    var chain = Promise.reject(new Error('start'));
    order.forEach(function (base) {
      chain = chain.catch(function () {
        return fetchT(base + path).then(function (data) {
          if (base !== current) { current = base; localStorage.setItem('dhun_instance', base); }
          return data;
        });
      });
    });
    return chain;
  }

  function norm(item) {
    if (!item || !item.url) return null;
    var id = (item.url.split('v=')[1] || '').split('&')[0];
    if (!id) return null;
    return {
      id: id,
      title: (item.title || 'Unknown title').trim(),
      artist: (item.uploaderName || '').trim(),
      thumb: item.thumbnail || ('https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'),
      duration: item.duration || 0
    };
  }
  function normList(items) {
    var out = [];
    (items || []).forEach(function (it) { var n = norm(it); if (n) out.push(n); });
    return out;
  }

  /* Quality that SOUNDS high but sips data. ~160 kbps AAC/Opus is
     transparent quality on phone speakers and earbuds — half the data of
     320 kbps with no audible difference for normal listening.
     Data Saver targets ~96 kbps (Saavn) / ~64 kbps (Piped). */
  function pickByTarget(list, targetKbps) {
    var sorted = list.slice().sort(function (a, b) { return a.k - b.k; });
    var pick = null;
    sorted.forEach(function (x) { if (x.k <= targetKbps) pick = x; });
    return (pick || sorted[0] || {}).url || null;
  }
  function pickSaavnUrl(downloadUrl) {
    var list = (downloadUrl || []).map(function (u) { return { k: parseInt(u.quality, 10) || 0, url: u.url }; }).filter(function (x) { return x.url; });
    if (!list.length) return null;
    return pickByTarget(list, DATA_SAVER ? 96 : 160);
  }
  function pickPipedAudio(audios) {
    if (!audios || !audios.length) return null;
    var target = DATA_SAVER ? 64000 : 160000;
    var sorted = audios.slice().sort(function (a, b) { return (a.bitrate || 0) - (b.bitrate || 0); });
    var under = sorted.filter(function (a) { return (a.bitrate || 0) <= target; });
    if (!under.length) return sorted[0];
    var opus = under.filter(function (a) { return /opus|webm/i.test(a.mimeType || ''); });
    var pool = opus.length ? opus : under;
    return pool[pool.length - 1];
  }

  /* ---- JioSaavn fallback resolver ---- */
  function cleanTitle(t) {
    return String(t || '')
      .replace(/\(.*?\)|\[.*?\]/g, ' ')
      .replace(/official\s*(music\s*)?video|official\s*audio|lyrical|lyrics|full\s*video|video\s*song|hd\s*video/gi, ' ')
      .replace(/[|•·\-–—]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function scoreMatch(want, got) {
    var w = cleanTitle(want).toLowerCase().split(' ').filter(function (x) { return x.length > 2; });
    var g = String(got || '').toLowerCase();
    if (!w.length) return 0;
    var hit = 0;
    w.forEach(function (word) { if (g.indexOf(word) >= 0) hit++; });
    return hit / w.length;
  }
  function saavnTryBase(base, q, track) {
    return fetchT(base + '/search/songs?query=' + encodeURIComponent(q) + '&limit=5', 9000)
      .then(function (d) {
        var results = (d && d.data && d.data.results) || [];
        var best = null, bestScore = 0;
        results.forEach(function (r) {
          var s = scoreMatch(track.title, r.name);
          if (s > bestScore) { bestScore = s; best = r; }
        });
        if (!best || bestScore < 0.34 || !best.downloadUrl || !best.downloadUrl.length) return null;
        return pickSaavnUrl(best.downloadUrl);
      });
  }
  /* Failover: if one Saavn server hits its free limit (HTTP 429), the next serves. */
  function saavnResolve(track) {
    var q = cleanTitle(track.title) || track.title;
    var chain = Promise.reject(new Error('start'));
    SAAVN_BASES.forEach(function (base) {
      chain = chain.catch(function () { return saavnTryBase(base, q, track); })
        .then(function (url) { if (url) return url; throw new Error('no match'); });
    });
    return chain.catch(function () { return null; });
  }

  window.DhunAPI = {
    instanceName: function () { return current ? current.replace('https://', '') : 'auto'; },
    setDataSaver: function (v) { DATA_SAVER = !!v; },
    search: function (q, filter) {
      return api('/search?q=' + encodeURIComponent(q) + '&filter=' + (filter || 'music_songs'))
        .then(function (d) { return normList(d.items); });
    },
    suggestions: function (q) {
      return api('/suggestions?query=' + encodeURIComponent(q))
        .then(function (d) { return Array.isArray(d) ? d : []; })
        .catch(function () { return []; });
    },
    trending: function () {
      return api('/trending?region=IN').then(function (d) { return normList(d); });
    },
    // Accepts a track object {id, title, artist} (or a bare id string).
    // INSTANT START: Piped and Saavn are asked IN PARALLEL and the first
    // playable link wins, so the song starts streaming (progressively, in
    // small chunks) instead of waiting for one server after the other. The
    // slower server's link is kept as `alt` — if the winning link fails,
    // the player swaps to it. Piped's related list still arrives with its
    // answer whenever it lands first.
    streams: function (track) {
      if (typeof track === 'string') track = { id: track, title: '', artist: '' };
      var pipedP = api('/streams/' + encodeURIComponent(track.id)).then(function (d) {
        var chosen = pickPipedAudio(d.audioStreams || []);
        return {
          audio: chosen ? chosen.url : null,
          related: normList(d.relatedStreams),
          title: d.title, artist: d.uploader, thumb: d.thumbnailUrl, duration: d.duration
        };
      }).catch(function () { return null; });
      var saavnP = saavnResolve(track).then(function (u) { return u || null; }).catch(function () { return null; });
      return new Promise(function (resolve) {
        var done = false, pipedRes = null, saavnUrl = null;
        function finish(audio, via, base) {
          if (done) return; done = true;
          var out = base || { related: [], title: track.title, artist: track.artist, thumb: track.thumb, duration: track.duration };
          out.audio = audio; out.via = via;
          if (via !== 'saavn') saavnP.then(function (u) { if (u && !out.alt) out.alt = u; });
          if (via !== 'piped') pipedP.then(function (b) { if (b && b.audio && !out.alt) out.alt = b.audio; });
          resolve(out);
        }
        pipedP.then(function (b) {
          pipedRes = b;
          if (b && b.audio) finish(b.audio, 'piped', b);
          else if (saavnUrl) finish(saavnUrl, 'saavn', b);
        });
        saavnP.then(function (u) {
          saavnUrl = u;
          if (u) finish(u, 'saavn', pipedRes);
        });
        Promise.all([pipedP, saavnP]).then(function () { finish(null, null, pipedRes); });
      });
    },
    playlist: function (id) {
      return api('/playlists/' + encodeURIComponent(id)).then(function (d) {
        return { name: d.name, tracks: normList(d.relatedStreams) };
      });
    }
  };
})();
