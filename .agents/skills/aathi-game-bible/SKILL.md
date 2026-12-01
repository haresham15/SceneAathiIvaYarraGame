---
name: aathi-game-bible
description: Canonical game design bible and technical specifications for Aathi Iva Yarra (runner + beat-'em-up). Enforces simulation-render separation, character contracts, exact beat-drop cutscene millisecond timings, scoring formulas, audio loudness targets, and iPhone 60fps/Capacitor standards.
---

# Aathi Iva Yarra: Master Game Bible & Technical Architecture

## 1. Project Pillars & Core Stack

- **Game Genre**: Fast-paced 3D Highway Runner transitioning seamlessly into Car-Roof Beat-'Em-Up Combat.
- **Visual Target**: Locked 60 FPS WebGL on modern desktop browsers and mobile Safari / iPhone WebViews (`viewport-fit=cover`).
- **Architectural Imperative (OpenAI Game Studio Pattern)**:
  - **Simulation State**: Pure TypeScript/JavaScript simulation loop operating at a fixed tick rate (60Hz or independent delta accumulator). Owns player distance, lane indices, speed vectors, hit detection, combos, and health.
  - **Render Layer**: Three.js / React Three Fiber acts strictly as a presentation slave. Reads interpolated simulation states; never writes or modifies game logic inside `useFrame` or `requestAnimationFrame`.
  - **HUD / UI Layer**: Rendered as a crisp DOM overlay (HTML5 / Tailwind / GSAP / Rive) layered cleanly over the WebGL canvas, isolating text rendering and interactive widgets from canvas redraw costs.

---

## 2. Character Roles & Narrative Contracts

### Inbaraj (The Pursuer / Playable Protagonist)

- **Role**: Relentless street brawler executing a high-speed vehicle pursuit on foot/skating before leaping onto the getaway car roof.
- **Attributes**: Fast acceleration, rapid multi-lane dodging, high-cadence punch combinations.
- **Visual Identity**: Rugged, street-smart posture, dynamic leaning transforms during lane switches.

### Easwaran (The Mark / Boss Antagonist)

- **Role**: Fleeing syndicate rival piloting the lead vehicle, transitioning to desperate close-quarters rooftop combat.
- **Attributes**: Predictable high-speed evasive maneuvering during the chase; reactive counter-attacks, block states, and telegraphed heavy swings on the car roof.

### Maya (Tactical Comms / HUD Lifeline)

- **Role**: Remote surveillance coordinator feeding Inbaraj real-time directional telemetry, obstacle alerts, and psychological anchoring.
- **Interface Expression**:
  - Live animated vector portrait with reactive audio waveform meter (Rive state machine or GSAP-driven SVG).
  - Voice-over subtitles and kinetic callouts across top/side DOM safe zones.

---

## 3. Mechanic 1: 60 FPS Highway Runner

### Lane & Traffic Simulation

- **Lane Model**: 3 primary lanes (`Lane -1: Left`, `Lane 0: Center`, `Lane 1: Right`) with clamped offsets:
  $$x = \text{laneIndex} \times 2.8\text{m}$$
- **Lane Switching**: Smooth damped spring interpolation (0.12s transition time) preventing instantaneous snapping while preserving instant input registration.
- **Procedural Obstacle Stream**:
  - Obstacles spawned deterministically outside the camera frustum (+120m ahead of player Z).
  - Types: Slow civilian vehicles, barricades, oil slicks, construction dividers.
  - Minimum clearance distance between obstacles scaled linearly with current speed:
    $$D_{\min} = 15.0\text{m} + (\text{Speed}_{\text{sim}} \times 0.65)$$
- **Mobile Input Contract**:
  - Touch event listeners with `{ passive: false }` and CSS `touch-action: manipulation; touch-action: none;` on canvas.
  - Horizontal swipe threshold: 30px swipe distance or swipe velocity $> 0.35\text{px/ms}$.
  - Arrow Keys (`ArrowLeft`, `ArrowRight`, `A`, `D`) for keyboard input.

---

## 4. Mechanic 2: Car-Roof Transition & Beat-Drop Sequence (Locked Millisecond Timeline)

When the distance between Inbaraj and Easwaran's car shrinks to $< 3.0\text{m}$, the chase simulation locks into the pre-fight cinematic cutscene transition.

| Timestamp   | Phase                        | Choreography & Technical Action                                                                                               | Audio & VFX                                                                                        |
| :---------- | :--------------------------- | :---------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------- |
| **0 ms**    | **Proximity Trigger**        | Simulation locks runner controls. Camera drops to dynamic low-angle chase bumper cam ($y=0.45\text{m}, z=-2.2\text{m}$).      | Music stem switches to high-tension rising snare roll; low-pass filter sweeps open.                |
| **850 ms**  | **Inbaraj Leap**             | Inbaraj launches forward in slow-motion trajectory ($0.4\times$ timescale). Vehicle roof shadow aligns.                       | Whoosh riser SFX; wind ambient volume peaks.                                                       |
| **1400 ms** | **Touchdown Impact**         | Inbaraj lands on vehicle roof. Timescale returns to $1.0\times$. Physics hitstop (80ms frame freeze).                         | Heavy roof metallic thud SFX (-14 LUFS); camera micro-shake (amplitude 0.18); dust particle burst. |
| **1800 ms** | **Title Slam**               | GSAP kinetic typography slams across screen center: **"AATHIRAM"** with chromatic aberration glitch pass.                     | Massive sub-bass boom drop; title slam hit SFX.                                                    |
| **2400 ms** | **Maya Comms Squelch**       | Maya's comms panel expands in upper DOM HUD with live audio waveform pulses: _"avan inga than irukan I feel it"_.             | Radio-static squelch cue; dialogue playback (-14 LUFS); music ducks -6 dB.                         |
| **3100 ms** | **Gesture Callout**          | Rive / vector animated hand indicator triggers with the _"I see you"_ visual callout pointing toward Easwaran.                | Subtle HUD telemetry confirmation ping; haptic vibration trigger (`impactMedium`).                 |
| **3600 ms** | **Beat Drop & Combat Start** | Camera whip-pans ($180^\circ$ swing) to face Easwaran. Full rhythm track drops with hard percussion. Combat combo UI engages. | Full-frequency beat drop explosion; combat music stems engage; combat input unlocked.              |

---

## 5. Mechanic 3: Fast-Tap Beat-'Em-Up Rooftop Combat

### Combat Flow & Input

- **Tap Strikes**: Multi-touch active zones on screen (Left/Right tap zones or dynamic target reticles). Zero delay, no double-tap zoom interference.
- **Combo Meter**: Consecutive strikes within 450ms increase the combo multiplier ($1\times \to 2\times \to 3\times \to 5\times \text{MAX}$). Missing or taking a hit resets combo.
- **Block & Dodge Windows**: Telegraphed rival swings provide 220ms reaction windows for directional dodges or parries.

### Speed-Based Catch & Combat Scoring Formula

Final encounter score calculated deterministically:

$$Score = (BasePoints \times SpeedMultiplier) + \left(\sum_{i=1}^{N} ComboHits_i \times PrecisionBonus\right) - (DamageTaken \times PenaltyRatio)$$

Where:

- $BasePoints = 10,000$
- $SpeedMultiplier = \max\left(1.0, \frac{\text{TargetChaseTimeSeconds}}{\text{ActualChaseTimeSeconds}} \times 2.0\right)$
- $PrecisionBonus = 250$ (Perfect tap within 60ms of target ring alignment)
- $PenaltyRatio = 15$

---

## 6. Audio Architecture & Mixing Standards

- **Target Integrated Loudness**: Strict **-14 LUFS** standard across all master audio outputs.
- **Ducking & Priority Management**:
  1. _Priority 1 (Highest)_: Maya Voice-Over & Critical Narrative Cues $\to$ Ducks background music by -6 dB to -8 dB.
  2. _Priority 2_: Heavy Impact SFX (Roof Thud, Critical Hits, Beat Drop Bass) $\to$ Ducks runner engine loops by -4 dB.
  3. _Priority 3_: Ambient wind, tire skids, crowd foley.
  4. _Priority 4_: Background rhythm stems.
- **Concurrency Safeguard**: Maximum 3 concurrent sound instances in any SFX category (e.g. rapid punches cannot spawn $>3$ active WebAudio nodes) to prevent mobile browser buffer crackle.
- **Silent Mode / Muted iPhone Fallback**: When audio is muted or blocked by iOS autoplay policies, Maya comms subtitles and Rive audio visualizer waveforms provide 100% visual parity.

---

## 7. iOS WebApp & Capacitor Native Packaging

- **Safe Area Insets**:
  ```css
  padding-top: env(safe-area-inset-top, 20px);
  padding-bottom: env(safe-area-inset-bottom, 20px);
  padding-left: env(safe-area-inset-left, 16px);
  padding-right: env(safe-area-inset-right, 16px);
  ```
- **PWA Manifest & Full-Screen Policy**:
  - `display: standalone`
  - `orientation: landscape` (or portrait with dynamic UI flow)
  - Pre-cached 3D models (`.glb`) and audio stems (`.m4a` / `.mp3`) via Service Worker Cache API.
- **Native Capacitor Haptics**:
  - Rooftop touchdown $\to$ `Haptics.impact({ style: ImpactStyle.Heavy })`
  - Punch hits $\to$ `Haptics.impact({ style: ImpactStyle.Medium })`
  - Maya alert $\to$ `Haptics.notification({ type: NotificationType.Warning })`

---

## 8. Verification & Autonomous QA Gate

Before any release or PR:

1. **Chrome DevTools MCP iPhone Emulation**: Emulate iPhone 15 Pro (393 x 852, DPR 3, Touch enabled).
2. **Frame Rate Benchmark**: Run automated 30-second playtest with `game-playtest`. Average FPS must be $\ge 58.5$ FPS with zero 3-frame drops during obstacle spawner bursts.
3. **Visual Regression QA**: Screenshot verified at `1400ms` (roof contact) and `1800ms` (title slam) to ensure exact visual alignment.
