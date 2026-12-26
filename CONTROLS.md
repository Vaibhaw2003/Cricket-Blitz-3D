# Cricket Blitz 3D — Controls Documentation

All desktop and mobile inputs route through a single unified `InputManager` into semantic game actions so gameplay timing and physics stay identical across devices.

## Desktop Controls (Keyboard & Mouse)

| Action | Keys / Input | Notes |
| --- | --- | --- |
| **Swing / Play Shot** | `Space`, `Enter`, or **Left Mouse Click** | Left-click triggers immediately on press for minimal latency |
| **Aim Leg-Side (Left)** | `A` or `←` (Left Arrow) | Plays Pull / Hook shots depending on delivery height |
| **Aim Straight** | `W` or `↑` (Up Arrow) | Plays Straight Drive / Lofted Drive |
| **Aim Off-Side (Right)** | `D` or `→` (Right Arrow) | Plays Cover Drive / Square Cut depending on length |
| **Toggle Loft (Six Attempt)** | `L` or `Shift` (Left / Right) | Aims upward for lofted drives, pulls, hooks, and cuts |
| **Next Ball** | `N` | Advances promptly when waiting on the next delivery |
| **Cycle Camera Angle** | `C` | Cycles between `Broadcast`, `Helmet Cam`, and `Pavilion` |
| **Mute / Unmute Audio** | `M` | Toggles SFX & stadium ambience (respects CrazyGames platform mute lock) |
| **Toggle FPS Counter** | `F` | Shows or hides the compact performance readout |
| **Pause / Resume** | `P` or `Escape` | Opens Pause menu with graphics quality selector |

## Mobile & Tablet Controls (Touch & Gestures)

### On-Screen Virtual Controls
- **Large BAT Button**: Tap to swing immediately, or **press & hold** briefly before releasing to charge extra shot power. (Overcharging beyond maximum slightly tightens the sweet-spot window.)
- **Direction Pads (`LEG` / `STR` / `OFF`)**: Select shot direction before or during the bowler's run-up.
- **LOFT Toggle**: Enable elevated trajectory to clear the boundary rope for sixes.

### Canvas Touch Gestures
- **Tap on Pitch / Canvas**: Plays a shot with the currently selected direction and loft state.
- **Swipe Left / Right**: Switches aim direction (`Leg` / `Off`) in real time (20px deadzone) and swings on release.
- **Swipe Up**: Automatically arms **Loft** intent for a six-hitting shot.

### Touch & Scroll Guards
- Pull-to-refresh, pinch-zoom panning, and accidental page scrolling are disabled during gameplay via `touch-action: none` and non-passive `touchmove` guards.
- Scrolling remains enabled inside post-match commentary lists.

## Reading the Pitch Marker & Timing Bar

- **Gold / Amber Ring**: Medium pace delivery (105–129 km/h)
- **Vivid Orange Ring**: Fast delivery (130–145 km/h)
- **Crimson Ring**: Express Yorker
- **Electric Sky Ring**: Short Bouncer
- **Violet Ring**: Slower / Spin variation (80–104 km/h)
- **Cool Slate Ring**: Wide ball (outside tramline)
- **Bright Rose Ring**: No-Ball (Free Hit follows on the next legal delivery)

Watch the timing indicator bar near the bottom edge and swing as the marker enters the center sweet spot for `PERFECT` timing and maximum exit velocity.
