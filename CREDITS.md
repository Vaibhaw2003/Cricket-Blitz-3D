# Cricket Blitz 3D — Asset Credits & Licenses

Cricket Blitz 3D uses **zero bundled third-party 3D models, bitmap textures, or audio files**. Every visual texture, stadium mesh, player rig, particle effect, and sound effect is generated procedurally at runtime to eliminate external 404 errors and keep the initial download lean.

## First-Party Procedural Assets (Original Work)

- **3D Stadium, Pitch, Floodlights, Rope, LED Boards, Wickets & Crowd**: Generated procedurally via Three.js geometry and custom GLSL shaders (`src/core/StadiumBuilder.js`, `src/players/WicketSystem.js`).
- **3D Batsman, Bowler & Fielder Rigs**: Generated procedurally via articulated Three.js primitives (`src/players/PlayerRigBuilder.js`). Optional support is included for user-supplied GLTF/GLB assets placed in `public/assets/models/` (none shipped by default).
- **Surface Textures**: Generated dynamically onto HTML5 `<canvas>` elements with mobile resolution scaling and memoized caching (`src/core/TextureFactory.js`) — mowed grass outfield, clay pitch with crease markings, quartered red leather cricket ball (albedo, bump, roughness), LED advertising banners, and soft contact shadows.
- **Audio Effects & Stadium Ambience**: Synthesized procedurally via the Web Audio API (`src/audio/AudioEngine.js`) — willow bat strike, ball bounce, crowd roar/applause, boundary/six chimes, wicket timber clatter, UI clicks, and looping stadium ambience.

## Third-Party Libraries & External Services

| Component | Version / Source | License | Purpose |
| --- | --- | --- | --- |
| **Three.js** | `^0.188.0` (`three`) | MIT License | WebGL 3D rendering engine, math, shaders, and lazy-loaded `GLTFLoader` |
| **Vite** | `^8.3.0` (`vite`) | MIT License | ES module bundler and production build pipeline |
| **Barlow Condensed** | Google Fonts | SIL Open Font License 1.1 | Display headings, scoreboard numerals, and shot callouts |
| **Plus Jakarta Sans** | Google Fonts | SIL Open Font License 1.1 | UI labels, commentary, and body copy |
| **JetBrains Mono** | Google Fonts | SIL Open Font License 1.1 | Monospace overs, speeds, and performance readout |
| **CrazyGames HTML5 SDK v3** | `https://sdk.crazygames.com/crazygames-sdk-v3.js` | CrazyGames SDK Terms | Optional platform lifecycle, mute sync, and official ad hooks |

## Trademarks & Fictional Branding

- All stadium perimeter LED advertisements and match teams/branding inside **Cricket Blitz 3D** are completely fictional. No real-world cricket boards, tournaments, players, stadiums, or sponsor trademarks are depicted.

## Note on Template Dependencies in `package.json`

The workspace container's `package.json` retains template packages (`react`, `react-dom`, `@google/genai`, `dotenv`, `express`, `lucide-react`) required by the host environment. They are **not imported** by `index.html` or `src/main.js` and **zero bytes** from them are included in the production `dist/` bundle.
