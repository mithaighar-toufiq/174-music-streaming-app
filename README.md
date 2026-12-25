# Music Streaming App - Backend

Track catalog, playlists, likes and listening history, backed by a real REST API. Tracks are catalog metadata; the frontend synthesizes audio in the browser.

Built by MITHAIGHAR TOUFIQ

## How to run

```bash
npm install
npm start
```

Then open http://localhost:3000 in your browser.
To use a different port: `PORT=4000 npm start` (on Windows cmd: `set PORT=4000 && npm start`).

## How it works

- `server.js` - Express server. Serves the frontend from `public/` and the REST API below.
- `data.json` - JSON file store. It is auto-created with seed data on first run and updated on every write. Delete it to reset to seed data. It is gitignored.
- `public/` - frontend (`index.html`, `style.css`, `script.js`) copied from the original project.
- Errors are JSON: `400` for invalid input, `404` for missing resources, `409` for duplicates/conflicts.

## API endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Server health check |
| GET | `/api/tracks?q=&genre=&liked=` | List/search tracks |
| GET | `/api/tracks/:id` | Get one track |
| POST | `/api/tracks` | Create track {title, artist, album, genre, durationSeconds} |
| PUT | `/api/tracks/:id` | Update track (partial fields allowed) |
| PATCH | `/api/tracks/:id/like` | Toggle liked |
| DELETE | `/api/tracks/:id` | Delete track (also removed from playlists/history) |
| GET | `/api/playlists` | List playlists with their tracks |
| GET | `/api/playlists/:id` | Get one playlist with tracks |
| POST | `/api/playlists` | Create playlist {name, trackIds} |
| PUT | `/api/playlists/:id` | Rename playlist {name} |
| DELETE | `/api/playlists/:id` | Delete playlist |
| POST | `/api/playlists/:id/tracks` | Add track to playlist {trackId} |
| DELETE | `/api/playlists/:id/tracks/:trackId` | Remove track from playlist |
| GET | `/api/history` | Recently played (last 20, newest first) |
| POST | `/api/history` | Record a play {trackId} (increments playCount) |

Example:

```bash
curl http://localhost:3000/health
curl http://localhost:3000/api/tracks
```

Built by MITHAIGHAR TOUFIQ
