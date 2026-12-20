# #174 Music Streaming App - Resonance (Advanced)

Part of the TOUSI 280-project plan, Advanced series (#153-200).

## Honest scope

This is an offline demo player, not a real streaming service. There are no
audio files and no network calls. Every track is a short composition that is
synthesized live in the browser with the WebAudio API (melody, bass line and
soft pad chords generated from a per-track seed, scale, tempo and waveform).
Artists, albums and titles are fictional. The UI says this clearly in the
banner at the top of the page.

## How to run

Open `index.html` by double-clicking it. It works from `file://` with no
server, no internet and no external assets (no CDN, fonts, images or media).
Files: `index.html`, `style.css`, `script.js`, `README.md`.

## Features

- Catalog of 18 generated tracks across 6 fictional albums and 6 genres
  (Electronic, Jazz, Classical, Ambient, Rock, Lo-Fi). Each track has its own
  seeded composition, so melodies differ per track and are stable across
  visits. Duration is computed from bars and tempo.
- Real WebAudio playback: play/pause, next/previous (previous restarts the
  track if you are more than 3 seconds in), seek slider with live time
  labels, volume control, shuffle, and repeat modes (off / all / one).
- Play queue: add tracks from any row, open the queue panel, jump to a queued
  track, remove entries, or clear the queue (the currently playing track is
  kept). Auto-advance stops at the end of the queue unless repeat-all is on;
  manual next wraps around.
- Search by title, artist, album or genre, plus a genre filter dropdown.
  Filters combine with the current view.
- Library views: All Tracks, Liked Songs, Recently Played (last 20, newest
  first), per-album views, and per-playlist views. "Play this list" plays the
  visible list as the queue.
- Likes with an SVG heart toggle, persisted in localStorage.
- Custom playlists: create (with validation - non-empty, max 40 characters,
  no duplicate names), delete, add tracks from any row, remove tracks inside
  the playlist view. Duplicate adds are rejected with a message.
- Recently played, likes, playlists, volume, shuffle and repeat mode all
  persist in localStorage and survive reloads.
- Generated SVG cover art per track (deterministic bar pattern from the seed),
  now-playing highlight, animated equalizer bars while playing, spacebar
  play/pause, responsive layout for phone widths.
- User text (playlist names) is HTML-escaped everywhere it is rendered.

## Limits

- Generated demo compositions only - short instrumental loops, not songs.
- Playback position is tracked from the AudioContext clock; browsers may
  suspend audio until the first user gesture, which is handled by resuming
  the context on play.
- Data is per-browser localStorage; clearing site data removes it.

## Double-check

- Check-1: `node --check script.js`, jsdom core-flow assertions with a mocked
  AudioContext (catalog/composition validity, search and genre filter, play /
  pause / seek / next / previous / shuffle / repeat state logic, queue add /
  remove / clear, like toggle, playlist create validation / add / duplicate /
  remove / delete, persistence roundtrip through localStorage, XSS escaping of
  playlist names), credit grep in UI and README, external-reference scan,
  emoji/symbol scan.
- Check-2: independent re-run of the same suite, zero errors.
- jsdom cannot verify actual audible output or real browser audio timing;
  the scheduling math and state machine are what the tests cover.

Built by MITHAIGHAR TOUFIQ
