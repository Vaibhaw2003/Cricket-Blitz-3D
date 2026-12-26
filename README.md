# Cricket Blitz 3D

A fast-paced 3D cricket batting game built with **Vite**, **Vanilla JavaScript ES Modules**, **Three.js**, **HTML5**, and **CSS3**. Step onto the floodlit stadium pitch, read bowling speeds from **80 to 145 km/h**, time classic cricket shots across a circular night stadium, and chase targets in One-Over, Quick Blitz, or Powerplay matches.

## Features

- **Night Stadium Environment**: Circular stadium bowl, mowed oval outfield, clay pitch with crease markings, 1,200 instanced GPU-animated spectators with twinkling flashes, four floodlight towers, custom night sky shader, boundary rope, fictional LED perimeter boards, and dynamic shadows.
- **Articulated 3D Players**: Procedural batsman (helmet, gloves, pads, bat) and bowler rigs with smooth pose blending for idle stance, backlift, front-foot, back-foot, lofted six-hitting swings, run-up, bowling arm action, release, and return. Supports optional lazy-loaded GLTF/GLB characters via `GLTFLoader`.
- **Realistic Bowling & Ball Physics**: Fixed 120 Hz accumulator with frame-rate independent interpolation, gravity-based ballistic trajectories, pitch/grass bounce restitution, swing, spin, fast/medium/slower variations (80–145 km/h), swept continuous stump hit detection, boundary detection, and gradual difficulty ramp.
- **Responsive Batting Mechanics**: Six authentic shot types (`Straight Drive`, `Cover Drive`, `Pull Shot`, `Hook Shot`, `Square Cut`, `Lofted Shot`), timing feedback (`PERFECT`, `GOOD`, `EARLY`, `LATE`, `EDGE`, `MISS`), hold-to-power charge on touch, and low-latency desktop & mobile input abstraction.
- **Match Formats & Scoring**:
  - **One-Over Match** (`1 over · 6 legal balls · 3 wickets · target 16`)
  - **Quick Blitz** (`2 overs · 5 wickets · target 32`)
  - **Powerplay** (`5 overs · 10 wickets · target 72`)
  - Handles dot balls, singles, twos, threes, fours, sixes, wickets, wides, no-balls (without counting as legal balls), Free Hit protection, ball-by-ball commentary, match summary, and instant restart.
- **Broadcast Feedback & Deterministic Replay**: Procedural Web Audio API stadium ambience and SFX (bat impact, bounce, crowd cheer, celebrations, wicket timber), deterministic slow-motion six replays from recorded ball/camera states, dynamic camera presets, subtle impact shake, floating score pop-ups, and mute/unmute controls.
- **Mobile, Tablet & CrazyGames Ready**: Responsive portrait and landscape layouts, device-tiered `Auto / Low / Medium / High` graphics presets, scroll/pull-to-refresh guards, focus/blur pause & resume, lazy-loaded engine and `GLTFLoader` chunks, relative `./` production bundle, and safe CrazyGames SDK v3 integration (`CrazyGamesAdapter.js`).

## Project Structure

```text
index.html                  # HTML entry point & CrazyGames SDK v3 async script
vite.config.ts              # Vite production build configuration (relative base ./)
src/
├── main.js                 # Lightweight bootstrapper & lazy engine loader
├── styles/
│   └── main.css            # Responsive desktop, tablet & mobile portrait/landscape styles
├── core/
│   ├── constants.js        # Shared physics, stadium, camera, mode & quality presets
│   ├── CricketEngine.js    # Main engine orchestrator & render loop
│   ├── CameraController.js # Broadcast, Helmet Cam & Pavilion views + shake/zoom
│   ├── ErrorHandler.js     # Filtered global error & WebGL error handling
│   ├── EventBus.js         # Decoupled pub/sub messaging bus
│   ├── GameStateManager.js # Finite state machine for match/screen lifecycle
│   ├── PerformanceMonitor.js # FPS tracking & auto quality step-down
│   ├── RendererSetup.js    # WebGLRenderer configuration & GPU tier detection
│   ├── SceneManager.js     # Lighting, sky, shadows & stadium lifecycle
│   ├── StadiumBuilder.js   # Procedural circular stadium & instanced crowd
│   └── TextureFactory.js   # Memoized procedural canvas textures (mobile-scaled)
├── players/
│   ├── Batsman.js          # Batsman animations & bat sweet-spot tracking
│   ├── Bowler.js           # Run-up, release sync & return animations
│   ├── CharacterAssetLoader.js # Optional lazy GLTFLoader wrapper
│   ├── FielderManager.js   # Ring & deep boundary fielders
│   ├── PlayerRigBuilder.js # Articulated procedural cricket player geometry
│   ├── PoseBlender.js      # Smooth quaternion/euler animation blending
│   └── WicketSystem.js     # Stumps, bails & animated wicket shatter
├── gameplay/
│   ├── Ball.js             # 3D leather ball, 120 Hz physics & collisions
│   ├── BallPhysics.js      # Re-export alias for Ball
│   ├── BattingSystem.js    # Timing windows, shot selection & exit velocity
│   ├── Bowling.js          # Delivery catalog, difficulty ramp & pitch marker
│   ├── BowlingAI.js        # Bowling AI module
│   ├── CommentaryEngine.js # Ball-by-ball & result commentary generator
│   ├── GameplayController.js # Match loop linking bowler, ball, bat & scoring
│   ├── ParticleFX.js       # Impact, turf & boundary celebration particles
│   ├── ReplaySystem.js     # Zero-GC deterministic slow-motion six replay
│   └── ScoringSystem.js    # Pure cricket scoring, extras, Free Hit & over rules
├── ui/
│   ├── ErrorOverlay.js     # Recoverable error modal
│   ├── HUD.js              # Scoreboard, timing bar, banners & quick controls
│   ├── LoadingScreen.js    # Progress bar shown while lazy engine loads
│   ├── MatchSummary.js     # End-of-match summary & ball log
│   ├── MenuOverlay.js      # Title screen & mode selector
│   ├── PauseOverlay.js     # Pause menu & Auto/Low/Medium/High quality selector
│   └── TouchControls.js    # Mobile/tablet virtual batting buttons
├── audio/
│   └── AudioEngine.js      # Procedural Web Audio ambience & SFX synthesizer
└── platform/
    ├── CrazyGamesAdapter.js # Safe CrazyGames SDK v3 lifecycle, mute & ad adapter
    ├── InputManager.js     # Unified keyboard, mouse, touch swipe & tap handler
    ├── PlatformAdapter.js  # Device detection, GPU tier & viewport/orientation hooks
    └── StorageService.js   # Safe localStorage persistence for stats & preferences
```

## Development & Build Commands

```bash
# Install dependencies
npm install

# Start development server (port 3000)
npm run dev

# Typecheck
npm run lint

# Build production HTML5 bundle into dist/
npm run build

# Preview production build locally
npm run preview
```

## QA Status Summary

### Automated Checks Executed
- Node.js unit/integration test suite (`9/9` passed): `EventBus`, `GameStateManager`, `ScoringSystem` (1-over rules, extras, Free Hit, multi-over strip reset regression), `Bowling` (80–145 km/h range, fast/medium/slower variations, ramp), `BallPhysics` (fixed-timestep gravity, pitch bounce, anti-tunneling), `BattingSystem` (timing grades, all 6 shot types, outward velocity), `CommentaryEngine` (all ball/match outcomes), and `ReplaySystem` (deterministic playback completion).
- Production bundle compilation (`npm run build`) and static typecheck (`npm run lint`).
- Static code audit for missing imports, disposal/timer leaks, duplicate textures, and cross-origin error guards.

### Recommended Manual Verification (Not Executed in Headless Environment)
- Real Android & iOS phones/tablets (portrait & landscape touch feel, hold-to-power, swipe responsiveness, safe-area insets, sustained FPS).
- Visual WebGL inspection across desktop Chrome/Firefox/Safari/Edge (shadows, crowd shader, night sky, replays).
- Live audio playback & browser autoplay unlock behavior after first user interaction.
- CrazyGames QA sandbox verification using `?useLocalSdk=true` and after uploading the production `dist/` archive to the CrazyGames Developer Portal.
