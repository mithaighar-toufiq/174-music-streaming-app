'use strict';
/* #174 Music Streaming App - Resonance
   All audio is generated live with WebAudio from seeded compositions.
   No audio files, no network, no real songs. Artists/albums are fictional. */

function $(s){ return document.querySelector(s); }
function esc(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}
function store(key, fallback){
  try{
    var raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  }catch(e){ return fallback; }
}
function save(key, value){
  try{ localStorage.setItem(key, JSON.stringify(value)); }catch(e){ /* storage unavailable */ }
}
function fmt(sec){
  sec = Math.max(0, Math.floor(sec || 0));
  var m = Math.floor(sec / 60), s = sec % 60;
  return m + ':' + (s < 10 ? '0' : '') + s;
}
/* Deterministic PRNG so every track composition is stable across visits. */
function mulberry32(seed){
  var a = seed >>> 0;
  return function(){
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Catalog: 18 fictional tracks in 6 fictional albums.
   root = MIDI note of the key, scale picks the note set, seed drives melody. */
var TRACKS = [
  {id:'t01', title:'Monsoon Circuit',    artist:'Aria Vale',       album:'Neon Harvest',   genre:'Electronic', seed:1101, bpm:122, root:57, scale:'minor',  wave:'sawtooth', bars:12, hue:36},
  {id:'t02', title:'Glass Highway',      artist:'Aria Vale',       album:'Neon Harvest',   genre:'Electronic', seed:1102, bpm:128, root:55, scale:'minor',  wave:'square',   bars:12, hue:24},
  {id:'t03', title:'Signal Bloom',       artist:'Aria Vale',       album:'Neon Harvest',   genre:'Electronic', seed:1103, bpm:116, root:60, scale:'major',  wave:'sawtooth', bars:10, hue:48},
  {id:'t04', title:'Blue Hour Trio',     artist:'The Meridian Trio', album:'After Midnight', genre:'Jazz',     seed:2201, bpm:92,  root:53, scale:'dorian', wave:'triangle', bars:12, hue:210},
  {id:'t05', title:'Velvet Platform',    artist:'The Meridian Trio', album:'After Midnight', genre:'Jazz',     seed:2202, bpm:84,  root:50, scale:'dorian', wave:'sine',     bars:12, hue:225},
  {id:'t06', title:'Last Train Swing',   artist:'The Meridian Trio', album:'After Midnight', genre:'Jazz',     seed:2203, bpm:132, root:55, scale:'major',  wave:'triangle', bars:10, hue:195},
  {id:'t07', title:'Stone Garden',       artist:'Ilena Sorin',     album:'Quiet Architecture', genre:'Classical', seed:3301, bpm:72, root:60, scale:'major', wave:'triangle', bars:10, hue:140},
  {id:'t08', title:'Winter Correspondence', artist:'Ilena Sorin',  album:'Quiet Architecture', genre:'Classical', seed:3302, bpm:66, root:57, scale:'minor', wave:'sine',    bars:10, hue:160},
  {id:'t09', title:'Courtyard Rain',     artist:'Ilena Sorin',     album:'Quiet Architecture', genre:'Classical', seed:3303, bpm:80, root:62, scale:'penta', wave:'triangle', bars:12, hue:120},
  {id:'t10', title:'Slow Orbit',         artist:'North Field',     album:'Drift Studies',  genre:'Ambient',    seed:4401, bpm:60,  root:52, scale:'penta',  wave:'sine',     bars:8,  hue:265},
  {id:'t11', title:'Tidal Memory',       artist:'North Field',     album:'Drift Studies',  genre:'Ambient',    seed:4402, bpm:56,  root:50, scale:'minor',  wave:'sine',     bars:8,  hue:245},
  {id:'t12', title:'Paper Satellites',   artist:'North Field',     album:'Drift Studies',  genre:'Ambient',    seed:4403, bpm:64,  root:55, scale:'major',  wave:'triangle', bars:8,  hue:285},
  {id:'t13', title:'Copper and Dust',    artist:'The Long Haul',   album:'Highway Psalms', genre:'Rock',       seed:5501, bpm:118, root:52, scale:'minor',  wave:'sawtooth', bars:12, hue:14},
  {id:'t14', title:'Fuel Light',         artist:'The Long Haul',   album:'Highway Psalms', genre:'Rock',       seed:5502, bpm:126, root:55, scale:'minor',  wave:'square',   bars:12, hue:8},
  {id:'t15', title:'Border Town Radio',  artist:'The Long Haul',   album:'Highway Psalms', genre:'Rock',       seed:5503, bpm:104, root:57, scale:'major',  wave:'sawtooth', bars:10, hue:28},
  {id:'t16', title:'Sunday Cassette',    artist:'Milo Fern',       album:'Bedroom Tapes',  genre:'Lo-Fi',      seed:6601, bpm:78,  root:58, scale:'major',  wave:'triangle', bars:12, hue:95},
  {id:'t17', title:'Notebook Margins',   artist:'Milo Fern',       album:'Bedroom Tapes',  genre:'Lo-Fi',      seed:6602, bpm:74,  root:55, scale:'dorian', wave:'sine',     bars:12, hue:80},
  {id:'t18', title:'Warm Static',        artist:'Milo Fern',       album:'Bedroom Tapes',  genre:'Lo-Fi',      seed:6603, bpm:82,  root:60, scale:'penta',  wave:'triangle', bars:10, hue:110}
];
var SCALES = {
  major:[0,2,4,5,7,9,11],
  minor:[0,2,3,5,7,8,10],
  dorian:[0,2,3,5,7,9,10],
  penta:[0,2,4,7,9]
};
function trackById(id){
  for(var i=0;i<TRACKS.length;i++){ if(TRACKS[i].id === id) return TRACKS[i]; }
  return null;
}
function midiFreq(m){ return 440 * Math.pow(2, (m - 69) / 12); }

/* Build the note list for a track: melody walk + bass line + soft pad chords.
   Each seed gives a distinct composition; duration comes from bars and tempo. */
var compCache = {};
function composition(track){
  if(compCache[track.id]) return compCache[track.id];
  var rnd = mulberry32(track.seed);
  var scale = SCALES[track.scale] || SCALES.major;
  var beat = 60 / track.bpm;
  var barDur = beat * 4;
  var duration = track.bars * barDur;
  var notes = [];
  var degree = 4 + Math.floor(rnd() * 4); /* start mid-scale */
  var stepsPerBar = 8;
  for(var bar=0; bar<track.bars; bar++){
    var barStart = bar * barDur;
    /* pad chord: root, third, fifth of the scale, one octave up, very soft */
    [0,2,4].forEach(function(d){
      var midi = track.root + 12 + scale[d % scale.length] + 12 * Math.floor(d / scale.length);
      notes.push({t:barStart, f:midiFreq(midi), d:barDur * 0.98, g:0.028, w:'sine'});
    });
    /* bass: root on 1 and 3, fifth on 4, octave below root */
    var bassPattern = [0, -1, 0, 4];
    for(var b=0; b<4; b++){
      if(bassPattern[b] < 0) continue;
      var bd = bassPattern[b];
      var bmidi = track.root - 12 + scale[bd % scale.length];
      notes.push({t:barStart + b * beat, f:midiFreq(bmidi), d:beat * 0.9, g:0.11, w:'triangle'});
    }
    /* melody: eighth-note random walk with rests */
    for(var s=0; s<stepsPerBar; s++){
      if(rnd() < 0.18) continue; /* rest */
      var move = Math.floor(rnd() * 5) - 2;
      degree = Math.max(0, Math.min(scale.length * 2 - 1, degree + move));
      var midi2 = track.root + 12 + scale[degree % scale.length] + 12 * Math.floor(degree / scale.length);
      var long = rnd() < 0.22;
      notes.push({
        t: barStart + s * (beat / 2),
        f: midiFreq(midi2),
        d: long ? beat * 0.95 : beat * 0.44,
        g: 0.13,
        w: track.wave
      });
    }
  }
  notes.sort(function(a,b){ return a.t - b.t; });
  var comp = {duration: duration, notes: notes};
  compCache[track.id] = comp;
  return comp;
}
function coverSvg(track, size){
  var rnd = mulberry32(track.seed * 7 + 13);
  var bars = '';
  for(var i=0;i<7;i++){
    var h = 14 + Math.floor(rnd() * 46);
    var x = 8 + i * 12;
    bars += '<rect x="' + x + '" y="' + (88 - h) + '" width="7" height="' + h + '" rx="3" fill="hsl(' + track.hue + ',72%,' + (52 + i * 3) + '%)"/>';
  }
  return '<svg viewBox="0 0 96 96" width="' + size + '" height="' + size + '" role="img" aria-label="Generated cover art">' +
    '<rect width="96" height="96" fill="hsl(' + track.hue + ',38%,16%)"/>' + bars + '</svg>';
}

/* ---------------- persistent state ---------------- */
var liked = store('p174_liked', []);
var playlists = store('p174_playlists', []);      /* [{id,name,trackIds:[]}] */
var recent = store('p174_recent', []);            /* [{id,at}] newest first */
var settings = store('p174_settings', {volume:0.8, shuffle:false, repeat:'off'});
if(!Array.isArray(liked)) liked = [];
if(!Array.isArray(playlists)) playlists = [];
if(!Array.isArray(recent)) recent = [];
if(!settings || typeof settings !== 'object') settings = {volume:0.8, shuffle:false, repeat:'off'};

var view = {type:'all', key:null};   /* all | liked | recent | album | playlist */
var searchText = '';
var genreFilter = 'All';

/* ---------------- player engine ---------------- */
var player = {
  ctx:null, master:null, nodes:[],
  queue:[], index:-1, currentId:null,
  playing:false, offset:0, startedAt:0,
  shuffle: !!settings.shuffle,
  repeat: ['off','all','one'].indexOf(settings.repeat) >= 0 ? settings.repeat : 'off',
  volume: typeof settings.volume === 'number' ? Math.min(1, Math.max(0, settings.volume)) : 0.8,
  timer:null, seeking:false
};
function persistSettings(){
  save('p174_settings', {volume:player.volume, shuffle:player.shuffle, repeat:player.repeat});
}
function ensureCtx(){
  if(!player.ctx){
    var AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return false;
    player.ctx = new AC();
    player.master = player.ctx.createGain();
    player.master.gain.value = player.volume;
    player.master.connect(player.ctx.destination);
  }
  if(player.ctx.state === 'suspended' && player.ctx.resume) player.ctx.resume();
  return true;
}
function stopNodes(){
  player.nodes.forEach(function(n){ try{ n.stop(); }catch(e){ /* already stopped */ } });
  player.nodes = [];
}
function currentTrack(){ return player.currentId ? trackById(player.currentId) : null; }
function currentDuration(){
  var t = currentTrack();
  return t ? composition(t).duration : 0;
}
function getPosition(){
  if(!player.currentId) return 0;
  if(!player.playing || !player.ctx) return player.offset;
  var pos = player.offset + (player.ctx.currentTime - player.startedAt);
  return Math.min(currentDuration(), Math.max(0, pos));
}
function scheduleFrom(offset){
  var track = currentTrack();
  if(!track || !ensureCtx()) return false;
  stopNodes();
  var comp = composition(track);
  var startAt = player.ctx.currentTime + 0.06;
  comp.notes.forEach(function(note){
    if(note.t < offset - 0.001) return;
    var when = startAt + (note.t - offset);
    var osc = player.ctx.createOscillator();
    osc.type = note.w;
    osc.frequency.setValueAtTime(note.f, when);
    var gain = player.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(note.g, when + 0.025);
    gain.gain.linearRampToValueAtTime(0.0001, when + note.d);
    osc.connect(gain);
    gain.connect(player.master);
    osc.start(when);
    osc.stop(when + note.d + 0.05);
    player.nodes.push(osc);
  });
  player.offset = offset;
  player.startedAt = startAt;
  return true;
}
function recordRecent(id){
  recent = recent.filter(function(r){ return r.id !== id; });
  recent.unshift({id:id, at:Date.now()});
  recent = recent.slice(0, 20);
  save('p174_recent', recent);
}
function loadAndPlay(id, offset){
  var track = trackById(id);
  if(!track) return false;
  if(!ensureCtx()){
    setMsg('WebAudio is not available in this browser, so playback cannot start.', true);
    return false;
  }
  player.currentId = id;
  player.playing = true;
  scheduleFrom(offset || 0);
  recordRecent(id);
  startTicker();
  renderAll();
  return true;
}
function playTrack(id, listIds){
  var list = (listIds && listIds.length) ? listIds.slice() : TRACKS.map(function(t){ return t.id; });
  if(list.indexOf(id) < 0) list = [id].concat(list);
  player.queue = list;
  player.index = list.indexOf(id);
  return loadAndPlay(id, 0);
}
function pausePlayback(){
  if(!player.playing) return;
  player.offset = getPosition();
  player.playing = false;
  stopNodes();
  renderPlayer();
  renderTracks();
}
function resumePlayback(){
  if(!player.currentId){
    var first = visibleTracks()[0] || TRACKS[0];
    return playTrack(first.id, visibleTracks().map(function(t){ return t.id; }));
  }
  if(player.offset >= currentDuration() - 0.05) player.offset = 0;
  player.playing = true;
  if(!scheduleFrom(player.offset)){ player.playing = false; return false; }
  startTicker();
  renderPlayer();
  renderTracks();
  return true;
}
function togglePlay(){
  if(player.playing) pausePlayback(); else resumePlayback();
}
function pickNextIndex(auto){
  var len = player.queue.length;
  if(!len) return -1;
  if(auto && player.repeat === 'one') return player.index;
  if(player.shuffle && len > 1){
    var next = player.index;
    while(next === player.index) next = Math.floor(Math.random() * len);
    return next;
  }
  if(player.index + 1 < len) return player.index + 1;
  if(auto && player.repeat !== 'all') return -1;   /* stop at end of queue */
  return 0;                                          /* manual next wraps */
}
function nextTrack(auto){
  if(!player.queue.length) return false;
  var idx = pickNextIndex(!!auto);
  if(idx < 0){
    player.playing = false;
    player.offset = 0;
    stopNodes();
    renderPlayer();
    renderTracks();
    return false;
  }
  player.index = idx;
  return loadAndPlay(player.queue[idx], 0);
}
function prevTrack(){
  if(!player.queue.length) return false;
  if(getPosition() > 3){
    return loadAndPlay(player.currentId, 0);
  }
  player.index = (player.index - 1 + player.queue.length) % player.queue.length;
  return loadAndPlay(player.queue[player.index], 0);
}
function seekTo(seconds){
  if(!player.currentId) return false;
  var dur = currentDuration();
  var target = Math.min(dur, Math.max(0, Number(seconds) || 0));
  if(player.playing){
    scheduleFrom(target);
  }else{
    player.offset = target;
  }
  renderPlayer();
  return true;
}
function addToQueue(id){
  if(!trackById(id)) return false;
  if(!player.queue.length){
    player.queue = [id];
    player.index = -1;
  }else{
    player.queue.push(id);
  }
  renderQueue();
  return true;
}
function removeFromQueue(pos){
  if(pos < 0 || pos >= player.queue.length) return false;
  if(pos === player.index && player.currentId) return false; /* keep current */
  player.queue.splice(pos, 1);
  if(pos < player.index) player.index -= 1;
  renderQueue();
  return true;
}
function startTicker(){
  if(player.timer) return;
  player.timer = setInterval(tick, 200);
}
function tick(){
  if(player.playing && player.currentId && getPosition() >= currentDuration() - 0.05){
    nextTrack(true);
    return;
  }
  if(!player.seeking) renderProgress();
}

/* ---------------- likes and playlists ---------------- */
function isLiked(id){ return liked.indexOf(id) >= 0; }
function toggleLike(id){
  if(!trackById(id)) return false;
  if(isLiked(id)) liked = liked.filter(function(x){ return x !== id; });
  else liked.push(id);
  save('p174_liked', liked);
  renderAll();
  return true;
}
function createPlaylist(name){
  var clean = String(name || '').trim();
  if(!clean) return {ok:false, error:'Give the playlist a name first.'};
  if(clean.length > 40) return {ok:false, error:'Playlist name must be 40 characters or less.'};
  var dup = playlists.some(function(p){ return p.name.toLowerCase() === clean.toLowerCase(); });
  if(dup) return {ok:false, error:'A playlist with that name already exists.'};
  var pl = {id:'pl' + Date.now().toString(36) + Math.floor(Math.random() * 999), name:clean, trackIds:[]};
  playlists.push(pl);
  save('p174_playlists', playlists);
  renderAll();
  return {ok:true, playlist:pl};
}
function deletePlaylist(id){
  var before = playlists.length;
  playlists = playlists.filter(function(p){ return p.id !== id; });
  if(playlists.length === before) return false;
  save('p174_playlists', playlists);
  if(view.type === 'playlist' && view.key === id) view = {type:'all', key:null};
  renderAll();
  return true;
}
function addToPlaylist(playlistId, trackId){
  var pl = null;
  playlists.forEach(function(p){ if(p.id === playlistId) pl = p; });
  if(!pl || !trackById(trackId)) return {ok:false, error:'Playlist or track not found.'};
  if(pl.trackIds.indexOf(trackId) >= 0) return {ok:false, error:'That track is already in "' + pl.name + '".'};
  pl.trackIds.push(trackId);
  save('p174_playlists', playlists);
  return {ok:true};
}
function removeFromPlaylist(playlistId, trackId){
  var pl = null;
  playlists.forEach(function(p){ if(p.id === playlistId) pl = p; });
  if(!pl) return false;
  pl.trackIds = pl.trackIds.filter(function(x){ return x !== trackId; });
  save('p174_playlists', playlists);
  renderAll();
  return true;
}

/* ---------------- filtering / views ---------------- */
function albums(){
  var map = {}, order = [];
  TRACKS.forEach(function(t){
    if(!map[t.album]){ map[t.album] = {name:t.album, artist:t.artist, tracks:[]}; order.push(t.album); }
    map[t.album].tracks.push(t);
  });
  return order.map(function(name){ return map[name]; });
}
function genres(){
  var seen = {};
  TRACKS.forEach(function(t){ seen[t.genre] = true; });
  return Object.keys(seen).sort();
}
function viewTracks(){
  if(view.type === 'liked') return TRACKS.filter(function(t){ return isLiked(t.id); });
  if(view.type === 'recent'){
    return recent.map(function(r){ return trackById(r.id); }).filter(Boolean);
  }
  if(view.type === 'album') return TRACKS.filter(function(t){ return t.album === view.key; });
  if(view.type === 'playlist'){
    var pl = null;
    playlists.forEach(function(p){ if(p.id === view.key) pl = p; });
    if(!pl) return [];
    return pl.trackIds.map(trackById).filter(Boolean);
  }
  return TRACKS.slice();
}
function visibleTracks(){
  var q = searchText.trim().toLowerCase();
  return viewTracks().filter(function(t){
    if(genreFilter !== 'All' && t.genre !== genreFilter) return false;
    if(!q) return true;
    return (t.title + ' ' + t.artist + ' ' + t.album + ' ' + t.genre).toLowerCase().indexOf(q) >= 0;
  });
}
function viewTitleText(){
  if(view.type === 'liked') return 'Liked Songs';
  if(view.type === 'recent') return 'Recently Played';
  if(view.type === 'album') return view.key;
  if(view.type === 'playlist'){
    var pl = null;
    playlists.forEach(function(p){ if(p.id === view.key) pl = p; });
    return pl ? pl.name : 'Playlist';
  }
  return 'All Tracks';
}

/* ---------------- rendering ---------------- */
function setMsg(text, isError){
  var el = $('#playlistMsg');
  el.textContent = text || '';
  el.className = 'msg' + (text ? (isError ? ' error' : ' ok') : '');
}
var HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5C7 16.5 3.5 13.2 3.5 9.6 3.5 7 5.4 5 7.9 5c1.6 0 3.1.9 4.1 2.3C13 5.9 14.5 5 16.1 5c2.5 0 4.4 2 4.4 4.6 0 3.6-3.5 6.9-8.5 10.9z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>';

function renderTracks(){
  var list = visibleTracks();
  $('#viewTitle').textContent = viewTitleText();
  var totalSec = list.reduce(function(sum, t){ return sum + composition(t).duration; }, 0);
  $('#viewSub').textContent = list.length + (list.length === 1 ? ' track' : ' tracks') +
    ' | ' + fmt(totalSec) + ' of generated audio' +
    (genreFilter !== 'All' ? ' | Genre: ' + genreFilter : '') +
    (searchText.trim() ? ' | Search: "' + searchText.trim() + '"' : '');
  var html = list.map(function(t){
    var isCurrent = player.currentId === t.id;
    var plOptions = '<option value="">Add to playlist</option>' + playlists.map(function(p){
      return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>';
    }).join('');
    return '<article class="track' + (isCurrent ? ' playing' : '') + '" data-id="' + t.id + '">' +
      '<div class="cover">' + coverSvg(t, 52) + '</div>' +
      '<div class="tmeta"><strong>' + esc(t.title) + '<span class="genretag">' + esc(t.genre) + '</span></strong>' +
      '<span>' + esc(t.artist) + ' | ' + esc(t.album) + (isCurrent ? (player.playing ? ' | Now playing' : ' | Paused') : '') + '</span></div>' +
      '<div class="actions">' +
        '<span class="dur">' + fmt(composition(t).duration) + '</span>' +
        '<button type="button" class="rowbtn play" data-act="play" data-id="' + t.id + '">' + (isCurrent && player.playing ? 'Pause' : 'Play') + '</button>' +
        '<button type="button" class="likebtn' + (isLiked(t.id) ? ' liked' : '') + '" data-act="like" data-id="' + t.id + '" title="Like" aria-pressed="' + isLiked(t.id) + '">' + HEART_SVG + '</button>' +
        '<button type="button" class="rowbtn" data-act="queue" data-id="' + t.id + '">Queue</button>' +
        (playlists.length ? '<select class="addpl" data-act="addpl" data-id="' + t.id + '" aria-label="Add to playlist">' + plOptions + '</select>' : '') +
        (view.type === 'playlist' ? '<button type="button" class="rowbtn" data-act="removepl" data-id="' + t.id + '">Remove</button>' : '') +
      '</div></article>';
  }).join('');
  $('#trackList').innerHTML = html;
  var empty = $('#emptyState');
  if(!list.length){
    empty.hidden = false;
    empty.textContent = view.type === 'liked' ? 'No liked songs yet. Use the heart button on any track.' :
      view.type === 'recent' ? 'Nothing played yet. Press Play on a track and it will appear here.' :
      view.type === 'playlist' ? 'This playlist is empty. Use "Add to playlist" on any track.' :
      'No tracks match your search and filters.';
  }else{
    empty.hidden = true;
  }
}
function renderSidebar(){
  document.querySelectorAll('#libraryNav .navitem').forEach(function(btn){
    btn.classList.toggle('active', view.type === btn.getAttribute('data-view'));
  });
  $('#albumList').innerHTML = albums().map(function(a){
    var first = a.tracks[0];
    return '<button type="button" class="albumitem' + (view.type === 'album' && view.key === a.name ? ' active' : '') +
      '" data-album="' + esc(a.name) + '"><span class="minicover">' + coverSvg(first, 38) + '</span>' +
      '<span class="meta"><strong>' + esc(a.name) + '</strong><span>' + esc(a.artist) + ' | ' + a.tracks.length + ' tracks</span></span></button>';
  }).join('');
  $('#playlistList').innerHTML = playlists.length ? playlists.map(function(p){
    return '<div class="playlistitem' + (view.type === 'playlist' && view.key === p.id ? ' active' : '') + '">' +
      '<button type="button" class="meta" data-playlist="' + esc(p.id) + '" style="background:none;border:none;color:inherit;text-align:left;cursor:pointer;padding:0">' +
      '<strong>' + esc(p.name) + '</strong><span>' + p.trackIds.length + (p.trackIds.length === 1 ? ' track' : ' tracks') + '</span></button>' +
      '<button type="button" class="delbtn" data-delplaylist="' + esc(p.id) + '">Delete</button></div>';
  }).join('') : '<p class="msg">No playlists yet. Create one above.</p>';
  $('#statTracks').textContent = TRACKS.length;
  $('#statLiked').textContent = liked.length;
  $('#statPlaylists').textContent = playlists.length;
}
function renderQueue(){
  var panel = $('#queuePanel');
  if(panel.hidden) return;
  if(!player.queue.length){
    $('#queueList').innerHTML = '<p class="msg">Queue is empty. Use the Queue button on any track.</p>';
    return;
  }
  $('#queueList').innerHTML = player.queue.map(function(id, i){
    var t = trackById(id);
    if(!t) return '';
    return '<div class="queueitem' + (i === player.index ? ' current' : '') + '">' +
      '<span class="qpos">' + (i + 1) + '</span>' +
      '<span class="qmeta"><strong>' + esc(t.title) + '</strong><span>' + esc(t.artist) + ' | ' + fmt(composition(t).duration) + '</span></span>' +
      '<button type="button" class="rowbtn" data-qplay="' + i + '">Play</button>' +
      (i === player.index ? '' : '<button type="button" class="delbtn" data-qremove="' + i + '">Remove</button>') +
      '</div>';
  }).join('');
}
function renderProgress(){
  var dur = currentDuration();
  var pos = getPosition();
  $('#timeNow').textContent = fmt(pos);
  $('#timeTotal').textContent = fmt(dur);
  var slider = $('#seekSlider');
  slider.value = dur > 0 ? Math.round((pos / dur) * 1000) : 0;
}
function renderPlayer(){
  var t = currentTrack();
  $('#nowTitle').textContent = t ? t.title : 'Nothing playing';
  $('#nowArtist').textContent = t ? (t.artist + ' | ' + t.album) : 'Pick a track to start';
  $('#nowCover').innerHTML = t ? coverSvg(t, 52) : '';
  $('#playIcon').hidden = player.playing;
  $('#pauseIcon').hidden = !player.playing;
  $('#eqBars').classList.toggle('on', player.playing);
  var sh = $('#shuffleBtn');
  sh.classList.toggle('on', player.shuffle);
  sh.setAttribute('aria-pressed', String(player.shuffle));
  var rp = $('#repeatBtn');
  rp.classList.toggle('on', player.repeat !== 'off');
  rp.setAttribute('aria-pressed', String(player.repeat !== 'off'));
  rp.title = 'Repeat: ' + player.repeat;
  $('#repeatBadge').hidden = player.repeat !== 'one';
  $('#volumeSlider').value = Math.round(player.volume * 100);
  renderProgress();
}
function renderAll(){
  renderSidebar();
  renderTracks();
  renderQueue();
  renderPlayer();
}

/* ---------------- events ---------------- */
function init(){
  var genreSelect = $('#genreSelect');
  genreSelect.innerHTML = '<option>All</option>' + genres().map(function(g){
    return '<option>' + esc(g) + '</option>';
  }).join('');
  genreSelect.addEventListener('change', function(){
    genreFilter = genreSelect.value;
    renderTracks();
  });
  $('#searchInput').addEventListener('input', function(e){
    searchText = e.target.value;
    renderTracks();
  });
  $('#libraryNav').addEventListener('click', function(e){
    var btn = e.target.closest('[data-view]');
    if(!btn) return;
    view = {type:btn.getAttribute('data-view'), key:null};
    renderAll();
  });
  $('#albumList').addEventListener('click', function(e){
    var btn = e.target.closest('[data-album]');
    if(!btn) return;
    view = {type:'album', key:btn.getAttribute('data-album')};
    renderAll();
  });
  $('#playlistList').addEventListener('click', function(e){
    var del = e.target.closest('[data-delplaylist]');
    if(del){ deletePlaylist(del.getAttribute('data-delplaylist')); return; }
    var open = e.target.closest('[data-playlist]');
    if(open){
      view = {type:'playlist', key:open.getAttribute('data-playlist')};
      renderAll();
    }
  });
  $('#playlistForm').addEventListener('submit', function(e){
    e.preventDefault();
    var input = $('#playlistName');
    var res = createPlaylist(input.value);
    if(!res.ok){ setMsg(res.error, true); return; }
    input.value = '';
    setMsg('Playlist "' + res.playlist.name + '" created.', false);
    renderAll();
  });
  $('#trackList').addEventListener('click', function(e){
    var btn = e.target.closest('[data-act]');
    if(!btn || btn.tagName === 'SELECT') return;
    var act = btn.getAttribute('data-act');
    var id = btn.getAttribute('data-id');
    if(act === 'play'){
      if(player.currentId === id) togglePlay();
      else playTrack(id, visibleTracks().map(function(t){ return t.id; }));
    }else if(act === 'like'){
      toggleLike(id);
    }else if(act === 'queue'){
      addToQueue(id);
      setMsg('Added to queue: ' + trackById(id).title, false);
    }else if(act === 'removepl'){
      removeFromPlaylist(view.key, id);
    }
  });
  $('#trackList').addEventListener('change', function(e){
    var sel = e.target.closest('select[data-act="addpl"]');
    if(!sel || !sel.value) return;
    var res = addToPlaylist(sel.value, sel.getAttribute('data-id'));
    if(!res.ok) setMsg(res.error, true);
    else{
      var pl = null;
      playlists.forEach(function(p){ if(p.id === sel.value) pl = p; });
      setMsg('Added to "' + (pl ? pl.name : 'playlist') + '".', false);
    }
    sel.value = '';
    renderSidebar();
    if(view.type === 'playlist') renderTracks();
  });
  $('#playViewBtn').addEventListener('click', function(){
    var list = visibleTracks();
    if(!list.length){ setMsg('Nothing to play in this list.', true); return; }
    playTrack(list[0].id, list.map(function(t){ return t.id; }));
  });
  $('#playBtn').addEventListener('click', togglePlay);
  $('#nextBtn').addEventListener('click', function(){ nextTrack(false); });
  $('#prevBtn').addEventListener('click', prevTrack);
  $('#shuffleBtn').addEventListener('click', function(){
    player.shuffle = !player.shuffle;
    persistSettings();
    renderPlayer();
  });
  $('#repeatBtn').addEventListener('click', function(){
    player.repeat = player.repeat === 'off' ? 'all' : (player.repeat === 'all' ? 'one' : 'off');
    persistSettings();
    renderPlayer();
  });
  var seek = $('#seekSlider');
  seek.addEventListener('pointerdown', function(){ player.seeking = true; });
  seek.addEventListener('input', function(){
    var dur = currentDuration();
    $('#timeNow').textContent = fmt((Number(seek.value) / 1000) * dur);
  });
  seek.addEventListener('change', function(){
    player.seeking = false;
    seekTo((Number(seek.value) / 1000) * currentDuration());
  });
  $('#volumeSlider').addEventListener('input', function(e){
    player.volume = Math.min(1, Math.max(0, Number(e.target.value) / 100));
    if(player.master) player.master.gain.value = player.volume;
    persistSettings();
  });
  $('#queueBtn').addEventListener('click', function(){
    var panel = $('#queuePanel');
    panel.hidden = !panel.hidden;
    renderQueue();
    if(!panel.hidden && panel.scrollIntoView) panel.scrollIntoView({block:'nearest'});
  });
  $('#closeQueueBtn').addEventListener('click', function(){ $('#queuePanel').hidden = true; });
  $('#clearQueueBtn').addEventListener('click', function(){
    if(player.currentId){
      player.queue = [player.currentId];
      player.index = 0;
    }else{
      player.queue = [];
      player.index = -1;
    }
    renderQueue();
  });
  $('#queueList').addEventListener('click', function(e){
    var play = e.target.closest('[data-qplay]');
    if(play){
      var i = Number(play.getAttribute('data-qplay'));
      player.index = i;
      loadAndPlay(player.queue[i], 0);
      return;
    }
    var rem = e.target.closest('[data-qremove]');
    if(rem) removeFromQueue(Number(rem.getAttribute('data-qremove')));
  });
  document.addEventListener('keydown', function(e){
    var tag = (e.target && e.target.tagName) || '';
    if(tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if(e.code === 'Space'){ e.preventDefault(); togglePlay(); }
  });
  renderAll();
}
document.addEventListener('DOMContentLoaded', init);

/* Test hook (also handy in the console). */
window.__app174 = {
  TRACKS: TRACKS, composition: composition, player: player,
  playTrack: playTrack, togglePlay: togglePlay, nextTrack: nextTrack,
  prevTrack: prevTrack, seekTo: seekTo, getPosition: getPosition,
  addToQueue: addToQueue, removeFromQueue: removeFromQueue,
  toggleLike: toggleLike, isLiked: isLiked,
  createPlaylist: createPlaylist, deletePlaylist: deletePlaylist,
  addToPlaylist: addToPlaylist, removeFromPlaylist: removeFromPlaylist,
  visibleTracks: visibleTracks,
  getState: function(){
    return {liked: liked.slice(), playlists: JSON.parse(JSON.stringify(playlists)),
      recent: recent.slice(), view: {type: view.type, key: view.key}};
  },
  setSearch: function(v){ searchText = String(v || ''); renderTracks(); },
  setGenre: function(v){ genreFilter = v; renderTracks(); },
  setView: function(type, key){ view = {type:type, key:key || null}; renderAll(); },
  tick: tick
};
