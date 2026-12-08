// Dhun music API — talks to public Piped instances (YouTube front-end APIs).
// Search + audio streams come from YouTube via these instances, with automatic
// failover if one is down. No API key, no cost.
(function () {
  var INSTANCES = [
    'https://pipedapi.kavin.rocks',
    'https://pipedapi.adminforge.de',
    'https://pipedapi.reallyaweso.me',
    'https://api.piped.private.coffee',
    'https://pipedapi.leptons.xyz',
    'https://pipedapi-libre.kavin.rocks',
    'https://pipedapi.dmatik.dev'
  ];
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

  window.DhunAPI = {
    instanceName: function () { return current ? current.replace('https://', '') : 'auto'; },
    search: function (q, filter) {
      return api('/search?q=' + encodeURIComponent(q) + '&filter=' + (filter || 'music_songs'))
        .then(function (d) { return normList(d.items); });
    },
    trending: function () {
      return api('/trending?region=IN').then(function (d) { return normList(d); });
    },
    streams: function (id) {
      return api('/streams/' + encodeURIComponent(id)).then(function (d) {
        var audios = (d.audioStreams || []).slice().sort(function (a, b) { return (b.bitrate || 0) - (a.bitrate || 0); });
        return {
          audio: audios.length ? audios[0].url : null,
          audios: audios,
          related: normList(d.relatedStreams),
          title: d.title, artist: d.uploader, thumb: d.thumbnailUrl, duration: d.duration
        };
      });
    },
    playlist: function (id) {
      return api('/playlists/' + encodeURIComponent(id)).then(function (d) {
        return { name: d.name, tracks: normList(d.relatedStreams) };
      });
    }
  };
})();
