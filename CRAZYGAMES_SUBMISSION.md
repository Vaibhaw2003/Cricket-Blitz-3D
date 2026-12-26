# Cricket Blitz 3D — CrazyGames Submission Checklist & Thumbnail Requirements

This document tracks technical readiness for submitting the production `dist/` build to the **CrazyGames Developer Portal** using the official **CrazyGames HTML5 SDK v3**.

## Technical Submission Checklist

### Implemented & Verified in Code / Build
- [x] **Official SDK v3 Script**: Loaded asynchronously in `index.html` (`https://sdk.crazygames.com/crazygames-sdk-v3.js`).
- [x] **Safe Initialization Adapter**: Isolated in `src/platform/CrazyGamesAdapter.js` with timeout handling and environment detection (`crazygames` | `local` | `disabled`). The game remains fully playable outside CrazyGames and when ad blockers block the SDK script.
- [x] **Lifecycle Events**:
  - `game.loadingStart()` / `game.loadingStop()` fired around engine initialization.
  - `game.gameplayStart()` / `game.gameplayStop()` deduplicated and synced with active gameplay, pause, menu, and match-over states.
- [x] **Audio Mute Compliance**: Reads `game.settings.muteAudio`, subscribes via `addSettingsChangeListener` (and cleans up via `removeSettingsChangeListener`), and locks the in-game mute toggle when the platform enforces mute.
- [x] **Official Ad Integration**: Midgame ads requested solely through `ad.requestAd('midgame', { adStarted, adFinished, adError })` with a 90-second cooldown between completed matches. Audio is muted and gameplay stopped during ads. No fake SDK calls, no external ads, no banner clutter.
- [x] **No Custom Fullscreen Button**: Defers fullscreen management to the CrazyGames portal frame.
- [x] **Focus / Blur Pause & Resume**: Automatically pauses active play and emits `gameplayStop()` when the browser tab loses focus or hides.
- [x] **Relative Asset Paths**: Built with `base: './'`, `target: 'es2020'`, and `sourcemap: false` so `dist/` deploys cleanly under any CrazyGames CDN subpath.
- [x] **Lean Initial Download & Lazy Chunking**: Loading screen renders immediately while `CricketEngine` and `GLTFLoader` load asynchronously. Zero React/Express bytes in `dist/`.
- [x] **Mobile & Tablet Ready**: Responsive portrait & landscape layouts, touch batting controls, swipe gestures, scroll/pull-to-refresh guards, and `Auto / Low / Medium / High` graphics quality settings.
- [x] **Error Handling**: Cross-origin `"Script error."`, blocked third-party scripts, browser extensions, and autoplay promise rejections do not trigger the fatal error overlay.
- [x] **Local Data Only**: Match stats and preferences persist cleanly in `localStorage` with safe fallback when storage is restricted in iframes.

### Pre-Submission Manual Tests (Complete Before Publishing)
- [ ] Upload `dist/` contents (zipped with `index.html` at the archive root) to the **CrazyGames Developer Portal** QA tool.
- [ ] Test with `?useLocalSdk=true` locally to verify `loadingStart`, `loadingStop`, `gameplayStart`, `gameplayStop`, mute toggle lock, and midgame ad pause/resume callbacks.
- [ ] Test on **Desktop Chrome, Firefox, Safari, and Edge** (window resize, audio unlock, keyboard + mouse).
- [ ] Test on **real Android & iOS phones/tablets** in both **portrait and landscape** orientations (touch targets, swipe direction, sustained FPS, no unwanted scrolling).
- [ ] Test with an active **ad blocker** to confirm graceful continuation when the SDK script or ad request is blocked.
- [ ] Prepare and upload the mandatory cover images and preview videos listed below.

---

## Official CrazyGames Thumbnail / Cover Requirements

All three cover images are **mandatory** and should share one consistent visual style so players recognize **Cricket Blitz 3D** across desktop, mobile, and search placements.

### 1. Cover Images (Mandatory)

| Format | Dimensions | Aspect Ratio | Usage |
| --- | --- | --- | --- |
| **Landscape Cover** | **1920 × 1080 px** | `16:9` | Homepage cards, desktop grid, featured slots |
| **Portrait Cover** | **800 × 1200 px** | `2:3` | Mobile catalog cards & vertical shelves |
| **Square Cover** | **800 × 800 px** | `1:1` | Compact tiles, search results, icons |

**Art Direction Tips for High CTR:**
- Capture a dramatic floodlit night-stadium angle right as the batsman swings through a glowing golden six-hit arc with the red cricket ball prominent in the foreground.
- Use a bold, high-contrast **Cricket Blitz 3D** logo lockup readable even at small thumbnail sizes.
- Avoid tiny UI text, fake "PLAY NOW" buttons, browser chrome, watermarks, or cluttered borders.
- Export crisp PNG or high-quality JPG files with clean safe margins around the logo and key focal silhouette.

### 2. Preview Videos (Mandatory)

| Format | Resolution | Aspect Ratio | Max Duration | Max File Size | Audio |
| --- | --- | --- | --- | --- | --- |
| **Landscape Preview** | **1080p** (`1920 × 1080`) | `16:9` | **20 seconds** | **50 MB** | **No audio (muted)** |
| **Portrait Preview** | **1080p** (`1080 × 1620` or matching `2:3`) | `2:3` | **20 seconds** | **50 MB** | **No audio (muted)** |

**Recommended Video Shot List (12–18 seconds):**
1. **0–3s**: Floodlit stadium reveal behind the batsman as the bowler begins running in.
2. **3–8s**: Fast delivery + `PERFECT` Cover Drive racing into the LED boards (`FOUR`).
3. **8–14s**: Short/good-length delivery smashed high with **Loft** + brief slow-motion **Six Replay**.
4. **14–18s**: Clean bowled timber shatter or scoreboard victory celebration with crisp end frame.

---

## Packaging Command

```bash
npm run lint && npm run build
```

Zip the **contents** of `dist/` (so `index.html` and `assets/` sit at the root of the `.zip`, not nested inside a `dist/` folder) for upload to CrazyGames.
