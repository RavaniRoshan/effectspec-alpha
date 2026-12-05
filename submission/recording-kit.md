# Recording kit

The repository includes a real terminal cast of the demo at
`submission/recording/demo.cast` and a text transcript at
`submission/recording/demo-transcript.txt`. `agg` is not installed on this machine, so the MP4/GIF
render and voice-over remain a human step. Nothing is uploaded automatically.

## Option 1 — Render the provided cast

```bash
# Requires agg (https://github.com/asciinema/agg), a human-installed tool
agg submission/recording/demo.cast submission/recording/demo.mp4

# Or play it and screen-record with OBS/ffmpeg
asciinema play submission/recording/demo.cast
```

If `agg` is unavailable, record the same commands live; the cast is the rehearsal reference, not a
substitute for the required real run.

## Option 2 — Record live

```bash
asciinema rec --overwrite submission/recording/demo.cast -c "npm run demo -- --seed 7"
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
