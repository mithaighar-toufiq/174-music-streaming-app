// Music Streaming App - Express backend
// Built by MITHAIGHAR TOUFIQ
const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "data.json");
const PROJECT = "174-music-streaming-app";

const SEED = {
  "tracks": [
    {
      "id": "seed-track-1",
      "title": "Midnight Circuit",
      "artist": "Neon Fields",
      "album": "Voltage",
      "genre": "Electronic",
      "durationSeconds": 214,
      "liked": true,
      "playCount": 12,
      "createdAt": "2026-01-01T00:00:00.000Z"
    },
    {
      "id": "seed-track-2",
      "title": "Blue Hour Trio",
      "artist": "The Amber Trio",
      "album": "Slow Rooms",
      "genre": "Jazz",
      "durationSeconds": 268,
      "liked": false,
      "playCount": 5,
      "createdAt": "2026-01-01T00:00:00.000Z"
    },
    {
      "id": "seed-track-3",
      "title": "Paper Moon Study",
      "artist": "Iris Vale",
      "album": "Quiet Keys",
      "genre": "Classical",
      "durationSeconds": 187,
      "liked": false,
      "playCount": 3,
      "createdAt": "2026-01-01T00:00:00.000Z"
    }
  ],
  "playlists": [
    {
      "id": "seed-playlist-1",
      "name": "Focus Mix",
      "trackIds": [
        "seed-track-1",
        "seed-track-3"
      ],
      "createdAt": "2026-01-01T00:00:00.000Z",
      "updatedAt": "2026-01-01T00:00:00.000Z"
    }
  ],
  "history": []
};

function loadData() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(SEED, null, 2));
    return JSON.parse(JSON.stringify(SEED));
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    for (const key of Object.keys(SEED)) {
      if (!(key in parsed)) parsed[key] = JSON.parse(JSON.stringify(SEED[key]));
    }
    return parsed;
  } catch (err) {
    console.error("data.json is corrupt, reseeding:", err.message);
    fs.writeFileSync(DATA_FILE, JSON.stringify(SEED, null, 2));
    return JSON.parse(JSON.stringify(SEED));
  }
}

let db = loadData();
function save() { fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2)); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 9); }
function now() { return new Date().toISOString(); }
function isStr(v) { return typeof v === "string" && v.trim().length > 0; }
function isNum(v) { return typeof v === "number" && Number.isFinite(v); }
function bad(res, msg) { return res.status(400).json({ error: msg }); }
function notFound(res, what) { return res.status(404).json({ error: (what || "Resource") + " not found" }); }
function conflict(res, msg) { return res.status(409).json({ error: msg }); }
function tagsOf(v) {
  if (Array.isArray(v)) return [...new Set(v.filter(isStr).map((t) => t.trim().toLowerCase()))];
  if (typeof v === "string") return [...new Set(v.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))];
  return [];
}

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/health", (req, res) => {
  res.json({ status: "ok", project: PROJECT, uptimeSeconds: Math.round(process.uptime()), timestamp: now() });
});

const GENRES = ["Electronic", "Jazz", "Classical", "Ambient", "Rock", "Lo-Fi", "Pop", "Hip-Hop", "Other"];

// ---- Tracks ----
app.get("/api/tracks", (req, res) => {
  let tracks = [...db.tracks];
  const { q, genre, liked } = req.query;
  if (q) { const s = String(q).toLowerCase(); tracks = tracks.filter((t) => (t.title + " " + t.artist + " " + t.album + " " + t.genre).toLowerCase().includes(s)); }
  if (genre) tracks = tracks.filter((t) => t.genre === genre);
  if (liked !== undefined) tracks = tracks.filter((t) => t.liked === (liked === "true"));
  res.json({ count: tracks.length, tracks });
});

app.get("/api/tracks/:id", (req, res) => {
  const track = db.tracks.find((t) => t.id === req.params.id);
  if (!track) return notFound(res, "Track");
  res.json(track);
});

function validateTrack(body, partial) {
  for (const field of ["title", "artist"]) {
    if ((!partial || body[field] !== undefined) && !isStr(body[field])) return field + " is required and must be a non-empty string";
  }
  if (body.album !== undefined && typeof body.album !== "string") return "album must be a string";
  if (body.genre !== undefined && !GENRES.includes(body.genre)) return "genre must be one of: " + GENRES.join(", ");
  if (body.durationSeconds !== undefined && (!isNum(body.durationSeconds) || body.durationSeconds <= 0 || body.durationSeconds > 7200)) {
    return "durationSeconds must be a number between 1 and 7200";
  }
  if (body.liked !== undefined && typeof body.liked !== "boolean") return "liked must be a boolean";
  return null;
}

app.post("/api/tracks", (req, res) => {
  const err = validateTrack(req.body || {}, false);
  if (err) return bad(res, err);
  const title = req.body.title.trim(), artist = req.body.artist.trim();
  if (db.tracks.some((t) => t.title.toLowerCase() === title.toLowerCase() && t.artist.toLowerCase() === artist.toLowerCase())) {
    return conflict(res, "Track '" + title + "' by " + artist + " already exists");
  }
  const track = { id: uid(), title, artist, album: req.body.album || "Single",
    genre: req.body.genre || "Other", durationSeconds: req.body.durationSeconds || 180,
    liked: !!req.body.liked, playCount: 0, createdAt: now() };
  db.tracks.push(track); save();
  res.status(201).json(track);
});

app.put("/api/tracks/:id", (req, res) => {
  const track = db.tracks.find((t) => t.id === req.params.id);
  if (!track) return notFound(res, "Track");
  const err = validateTrack(req.body || {}, true);
  if (err) return bad(res, err);
  const nextTitle = req.body.title !== undefined ? req.body.title.trim() : track.title;
  const nextArtist = req.body.artist !== undefined ? req.body.artist.trim() : track.artist;
  if (db.tracks.some((t) => t.id !== track.id && t.title.toLowerCase() === nextTitle.toLowerCase() && t.artist.toLowerCase() === nextArtist.toLowerCase())) {
    return conflict(res, "Track '" + nextTitle + "' by " + nextArtist + " already exists");
  }
  for (const f of ["title", "artist", "album", "genre", "durationSeconds", "liked"]) {
    if (req.body[f] !== undefined) track[f] = typeof req.body[f] === "string" ? req.body[f].trim() : req.body[f];
  }
  save();
  res.json(track);
});

app.patch("/api/tracks/:id/like", (req, res) => {
  const track = db.tracks.find((t) => t.id === req.params.id);
  if (!track) return notFound(res, "Track");
  track.liked = !track.liked; save();
  res.json(track);
});

app.delete("/api/tracks/:id", (req, res) => {
  const i = db.tracks.findIndex((t) => t.id === req.params.id);
  if (i === -1) return notFound(res, "Track");
  const [removed] = db.tracks.splice(i, 1);
  for (const p of db.playlists) p.trackIds = p.trackIds.filter((id) => id !== removed.id);
  db.history = db.history.filter((h) => h.trackId !== removed.id);
  save();
  res.json({ deleted: true, track: removed });
});

// ---- Playlists ----
function playlistView(p) {
  return { ...p, tracks: p.trackIds.map((id) => db.tracks.find((t) => t.id === id)).filter(Boolean) };
}

app.get("/api/playlists", (req, res) => res.json({ count: db.playlists.length, playlists: db.playlists.map(playlistView) }));

app.get("/api/playlists/:id", (req, res) => {
  const playlist = db.playlists.find((p) => p.id === req.params.id);
  if (!playlist) return notFound(res, "Playlist");
  res.json(playlistView(playlist));
});

app.post("/api/playlists", (req, res) => {
  if (!isStr((req.body || {}).name)) return bad(res, "name is required and must be a non-empty string");
  const name = req.body.name.trim();
  if (name.length > 40) return bad(res, "name must be 40 characters or fewer");
  if (db.playlists.some((p) => p.name.toLowerCase() === name.toLowerCase())) return conflict(res, "Playlist '" + name + "' already exists");
  const trackIds = Array.isArray(req.body.trackIds) ? req.body.trackIds : [];
  const unknown = trackIds.filter((id) => !db.tracks.some((t) => t.id === id));
  if (unknown.length) return bad(res, "Unknown trackIds: " + unknown.join(", "));
  const playlist = { id: uid(), name, trackIds: [...new Set(trackIds)], createdAt: now(), updatedAt: now() };
  db.playlists.push(playlist); save();
  res.status(201).json(playlistView(playlist));
});

app.put("/api/playlists/:id", (req, res) => {
  const playlist = db.playlists.find((p) => p.id === req.params.id);
  if (!playlist) return notFound(res, "Playlist");
  if (!isStr((req.body || {}).name)) return bad(res, "name is required and must be a non-empty string");
  const name = req.body.name.trim();
  if (name.length > 40) return bad(res, "name must be 40 characters or fewer");
  if (db.playlists.some((p) => p.id !== playlist.id && p.name.toLowerCase() === name.toLowerCase())) {
    return conflict(res, "Playlist '" + name + "' already exists");
  }
  playlist.name = name; playlist.updatedAt = now(); save();
  res.json(playlistView(playlist));
});

app.delete("/api/playlists/:id", (req, res) => {
  const i = db.playlists.findIndex((p) => p.id === req.params.id);
  if (i === -1) return notFound(res, "Playlist");
  const [removed] = db.playlists.splice(i, 1); save();
  res.json({ deleted: true, playlist: removed });
});

app.post("/api/playlists/:id/tracks", (req, res) => {
  const playlist = db.playlists.find((p) => p.id === req.params.id);
  if (!playlist) return notFound(res, "Playlist");
  const trackId = (req.body || {}).trackId;
  if (!isStr(trackId)) return bad(res, "trackId is required");
  if (!db.tracks.some((t) => t.id === trackId)) return notFound(res, "Track");
  if (playlist.trackIds.includes(trackId)) return conflict(res, "Track is already in this playlist");
  playlist.trackIds.push(trackId); playlist.updatedAt = now(); save();
  res.status(201).json(playlistView(playlist));
});

app.delete("/api/playlists/:id/tracks/:trackId", (req, res) => {
  const playlist = db.playlists.find((p) => p.id === req.params.id);
  if (!playlist) return notFound(res, "Playlist");
  if (!playlist.trackIds.includes(req.params.trackId)) return notFound(res, "Track in playlist");
  playlist.trackIds = playlist.trackIds.filter((id) => id !== req.params.trackId);
  playlist.updatedAt = now(); save();
  res.json(playlistView(playlist));
});

// ---- Listening history ----
app.get("/api/history", (req, res) => {
  const items = [...db.history].reverse().slice(0, 20)
    .map((h) => ({ ...h, track: db.tracks.find((t) => t.id === h.trackId) || null }));
  res.json({ count: items.length, history: items });
});

app.post("/api/history", (req, res) => {
  const trackId = (req.body || {}).trackId;
  if (!isStr(trackId)) return bad(res, "trackId is required");
  const track = db.tracks.find((t) => t.id === trackId);
  if (!track) return notFound(res, "Track");
  track.playCount += 1;
  const entry = { id: uid(), trackId, playedAt: now() };
  db.history.push(entry);
  if (db.history.length > 200) db.history = db.history.slice(-200);
  save();
  res.status(201).json({ ...entry, track });
});

app.use("/api", (req, res) => notFound(res, "API route"));
app.use((err, req, res, next) => {
  if (err && err.type === "entity.parse.failed") return bad(res, "Invalid JSON body");
  console.error(err);
  return res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, () => console.log(PROJECT + " listening on http://localhost:" + PORT));
