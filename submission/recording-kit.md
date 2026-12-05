# Recording kit

The repository includes a real terminal cast of the demo at
`submission/recording/demo.cast`, a plain transcript at
`submission/recording/demo-transcript.txt`, and a short silent MP4 clip at
`submission/recording/demo.mp4` rendered from the cast with `agg` 1.9.0 and `ffmpeg`. The clip shows
the actual local run (about six frames, one second); it is **B-roll, not the required narrated
submission video**. The problem/approach/Nexus narrative, captions and voice-over remain a human step.
Nothing is uploaded automatically.

## Option 1 — Render the provided cast

```bash
# Requires agg (https://github.com/asciinema/agg)
agg --font-size 18 submission/recording/demo.cast /tmp/demo.gif
ffmpeg -y -i /tmp/demo.gif -movflags +faststart -pix_fmt yuv420p \
  -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" submission/recording/demo.mp4

# Or play it and screen-record with OBS/ffmpeg
asciinema play submission/recording/demo.cast
```

A one-second cast is too short for the submission video. Record a longer live walkthrough and use
this clip only as evidence of the real run.

## Option 2 — Record live

```bash
asciinema rec --overwrite --idle-time-limit 2 -c "npm run demo" submission/recording/demo.cast
```

For a full walkthrough:

```bash
npm run demo
npm run bench
npm run export:gallery
npm run build
npm run serve -- --dir apps/dashboard/dist --port 4317
```

Then open `http://127.0.0.1:4317` and record the gallery routes (`#/`, a run, `#/compare`, `#/bench`).

## Video checklist

- [ ] 1080p, readable terminal and browser zoom.
- [ ] Real run on a real input; no mockups.
- [ ] Problem, user, architecture, Nexus use, favorite feature with a concrete example.
- [ ] Captions or a transcript; quiet audio; no personal data or private Nexus proof.
- [ ] State “synthetic sandbox” and the finite scope.
- [ ] Duration and presenter rules confirmed with the organizer.
- [ ] Human approval before uploading to HackerSquad.

## ffmpeg fallback

If rendering a cast is not possible, screen-record the live run and re-encode:

```bash
ffmpeg -i raw-recording.mkv -c:v libx264 -preset medium -crf 20 -c:a aac -b:a 128k demo.mp4
```
