# SCENE: PURSUIT OF EASWARAN (Aathi Iva Yarraa Edition) — Master PRD, Frame-Accurate Art Bible & Hydrogen Execution Spec

> **Archived Source Document:** [SCENE_Pursuit_of_Easwaran_Master_PRD.pdf](./SCENE_Pursuit_of_Easwaran_Master_PRD.pdf) (31 pages, transcribed verbatim for repository checking alongside local reference screenshots in [`./screenshots/`](./screenshots/)).

---

## 1. Product Vision, Target Platforms & Reference Screenshot Vault

- **Project Concept:** A high-intensity, retro-modern South Indian street arcade game built directly in the visual language of the [Aathi Iva Yarraa Lyric Video | SCENE](http://www.youtube.com/watch?v=bN1t-9ZH-uU) (Music: Sushin Shyam | Lyric Video Animation & Titles: Ambani, ADFX Studio).
- **Playable Fantasy:** Play as **Inbaraj ("Inba")** chasing the film's villain **Easwaran** through a randomized, high-speed South Indian bazaar while **Maya** guides Inba live through his earpiece—culminating in the iconic *Aathiram* car-rooftop beat drop (`"Avan inga than irukan… I feel it"` + the two-finger `"I see you"` hand gesture) and a furious **rapid-click 2D beatdown**.
- **Target Platforms & Rollout:**
  - **a. Phase 1 (Immediate Launch):** 60 FPS Responsive Web App (Desktop browsers + iOS Safari / Android Chrome PWA) built with React + TypeScript + HTML5 Canvas using `npm` (never `bun`), with zero install friction.
  - **b. Phase 2 (Native Mobile):** Wrapped iOS App Store build via Capacitor (`@capacitor/haptics`, `@capacitor/app`) reusing 100% of the deterministic TypeScript engine.
- **Four Core Product Pillars:**
  - **a. 1. 100% Lyric-Video Visual Fidelity:** Dual 16-bit/32-bit arcade pixel art + cel-shaded pop-art comic panels matching every verified HUD icon, storefront, halftone burst, mirrored sign, and cyan glitch flash from the reference frames.
  - **b. 2. Zero-Lag "Live Earpiece Puppeteer" Gameplay:** Instant player inputs fire live Maya comm callouts and Overwatch Intel boosts so steering Inba feels like Maya directing him in real time with `0 ms` artificial delay.
  - **c. 3. Subway-Surfers Longevity (Zero Bloated Marketplace):** Infinite Endless Pursuit wave scaling, 3-slot skill missions that permanently increase the score multiplier (`1x` to `30x`), deterministic Daily Seeded Runs, and skill/password-based unlocks—zero cluttered virtual shop.
  - **d. 4. Lecture-Ready "Class Mode" & Bulletproof Pause:** Instant auto-pause on tab switch/phone lock, `3-2-1` resume countdown, `localStorage` run snapshot resume, 100% visual-playable silent mode, one-handed controls, and `B`/`-` Boss Key curtain.

### 1.1 Master Reference Screenshot Index (Google Drive & Local Repo Copies)

- **Full Reference Folder:** [Open Reference Screenshots Folder](https://drive.google.com/drive/folders/18Cg2VHNbhHzW9FVrNtfYvSIEea2OkEiS) | Local Folder: [`./screenshots/`](./screenshots/)

| Ref # | Screen / Mode | Direct Drive Link & Local File | Locked-In Empirical Visual Specs |
| :--- | :--- | :--- | :--- |
| **Ref 01** | Boot & Title Window (`SCENE`) | [`01_Boot_Title_Screen_SCENE.jpg`](https://drive.google.com/file/d/1EDKfGEodBjD_R-99oeE_TCdYgnUEhDQa/view?usp=drivesdk) · [Local](./screenshots/01_Boot_Title_Screen_SCENE.jpg) | Electric cyan rounded window border with top-right `- □ ×` window icons; top-left segmented cyan `LOADING` bar; slanted 3D brush-stroke golden `SCENE` logo (cyan middle layer, rust-red lower extrusion, white rim); floating 3D golden trophy (mid-left); 3 cyan hearts (mid-right); yellow pixel house + 2.5/5 red-white hearts (bottom-left); chunky 3D magenta-pink `START`, `PLAY`, `ON`, circular white-glyph Power button, `OFF` (center); yellow lightning bolt + white pixel controller (bottom-right). |
| **Ref 02** | Player 01 Comic Splash (`SURIYA`) | [`02_Player01_Suriya_Comic_Splash.jpg`](https://drive.google.com/file/d/1YfLn8OLLMRL956s60hUfgpLUz8zAHCbu/view?usp=drivesdk) · [Local](./screenshots/02_Player01_Suriya_Comic_Splash.jpg) | Cel-shaded close-up of Suriya peering through vertical black bars/blinds with square retro digital wristwatch on raised right wrist, electric cyan lightning slashes, black halftone-dotted wipe blocks, right-side 3D golden pixel `THE ONE` / `SURIYA` / dark-boxed white `PLAYER \| 01`. |
| **Ref 03** | Character Select / Locker (`INBARAJ`) | [`03_Character_Select_Indiraj.jpg`](https://drive.google.com/file/d/1VUrxdmPAjED3hCxcPXCzc1LY6TEG9Lce/view?usp=drivesdk) · [Local (`03_Character_Select_Inbaraj.jpg`)](./screenshots/03_Character_Select_Inbaraj.jpg) | 6 crimson pixel hearts, gold coin + 5-segment stamina bar, gold `SIGN IN` pill + crimson `EXIT` pill + stacked golden `LEVEL UP` & lightning bolt, left rail (`PLAY`, `PAUSE`, `OPTIONS`), inverted striped acid-yellow triangle backdrop, maroon `THE ONE` over 3D purple-to-white beveled `INBARAJ` with white `<- ->` arrows, rear-view Inbaraj turntable sprite (curly hair, speckled navy tee, khaki cargo shorts, flip-flops), cyan 4-way D-pad, diagonal silver `O` & `□` buttons, golden `100000!` score (coin replacing 4th zero), 2 pairs of red-magenta diamond chevrons. |
| **Ref 04** | Character Unlocked Splash (`MAYA`) | [`04_Maya_Character_Unlocked_Splash.jpg`](https://drive.google.com/file/d/1jQDrC6t2WRwgTu7LtxvIKuhN_O3BP0q2/view?usp=drivesdk) · [Local](./screenshots/04_Maya_Character_Unlocked_Splash.jpg) | Cel-shaded Maya portrait in red tee with stray dark hair across nose/eye, small ear stud, bright electric-cyan outer contour aura, slanted dark halftone `MAYA` lettering behind her, crisp white `CHARACTER` (left) and `UNLOCKED` (right) labels over cyan/lime/magenta/purple sunburst with white dust flecks. |
| **Ref 05** | 2D Side-Scroller / Clash Bazaar Arena | [`05_Gameplay_2D_SideScroller_Street.jpg`](https://drive.google.com/file/d/1yzc-WF3O-uhnuv-k_JrnDm4vnPn0Z_8m/view?usp=drivesdk) · [Local](./screenshots/05_Gameplay_2D_SideScroller_Street.jpg) | 6 red hearts + 5-segment stamina bar + yellow `EXIT`; giant spinning golden Bitcoin (`₿`) Coin; floating **angry orange emoji + white thumbs-down** hazard; in-world parallax cyan `AHAHAH` and yellow `AATHI IVA` lyrics rendered behind character/hazards and in front of storefronts; shuttered terracotta building + `ELECTRONICS REPAIR` + crimson-awning sweet shop with marigold flower garlands (torans) & stacked laddoos; horizontal pink/white speed-blur streaks; cyan rim-lit pixel sprite. |
| **Ref 06** | 3D Perspective Chase Corridor | [`06_Gameplay_3D_Perspective_Chase.jpg`](https://drive.google.com/file/d/1anyqNXUBQycsttMR3vD_zoyJP_DAKMoN/view?usp=drivesdk) · [Local](./screenshots/06_Gameplay_3D_Perspective_Chase.jpg) | 1-point perspective purple road rushing toward glowing hot-magenta halftone dot-matrix horizon lights; `...PAIR` & `EXTILE SHOP` on left; **horizontally mirrored `HARDWARE STORE` (`EROTS ERAWDRAH`)** with hanging wrenches & burlap sacks on right; intense diagonal electric-cyan speed beams from vanishing point; rear-view pixel runner with bright cyan contour outline; cel-shaded comic set-piece blockers spanning the lane. |

---

## 2. Core Gameplay Mechanic: "Live Earpiece Puppeteer" (Empirical Spec)

### 2.1 Zero-Lag Input-to-Comms Mirroring

- **Core Rule:** Player steering inputs execute on Inbaraj on the **exact same simulation tick (`0 ms` artificial delay)** for crisp Subway-Surfers feel. Simultaneously, Maya's live comms portrait fires matching voice/text orders so the narrative plays out as Maya guiding Inba through his earpiece.
- **Live Comms Portrait Widget:** Compact cel-shaded comic Maya portrait (anchored upper-left directly beneath the 6 hearts, sized at `12%` viewport width so it never obscures lanes) triggers a 3-frame talking pulse and punchy 1–3 word callouts synced to inputs:
  - **a.** Left -> `"LEFT, INBA!"` + Cyan D-Pad Left highlight (`120 ms`).
  - **b.** Right -> `"CUT RIGHT!"` + Cyan D-Pad Right highlight (`120 ms`).
  - **c.** Jump -> `"VAULT IT!"` / `"JUMP!"` + Cyan D-Pad Up highlight (`120 ms`).
  - **d.** Slide -> `"SLIDE LOW!"` / `"DUCK!"` + Cyan D-Pad Down highlight (`120 ms`).
  - **e.** Overdrive -> `"NOW! FULL SPEED!"` + Gold Stamina Bar ignition pulse.
  - **f. Role-Swap Easter Egg:** When playing as unlocked **Maya**, Inbaraj occupies the Comms Box (`"LEFT, MAYA!"`, `"JUMP!"`).

### 2.2 Maya's Overwatch Intel System & Overdrive Dash

- **No-Coast Chase Law:** Inbaraj's base sprint speed matches Easwaran's base flee speed (`0.0 m/s` net closure). Staying safe keeps you alive, but **you MUST chain Maya Sync Surges and Overdrive Dashes to close the `150.0m` gap**.
- **Overwatch Intel Pings:** Every `3.5s` to `5.5s` (tightening across Tiers 1–3), Maya highlights an optimal upcoming lane with a **glowing electric-cyan holographic chevron path (`#00F0FF`, pulsing at `8 Hz`)** projected onto the road `0.60s–1.00s` before arrival, paired with an alert (`"AUTO CENTER — CUT RIGHT!"`, `"COIN ARC TOP!"`).
- **Sync Surge Reward:** Crossing the pinged lane/action inside the arrival window grants:
  - **a. Gap Closure:** Shaves `6.0m` (Tier 1) to `8.0m` (Tier 3) off Easwaran's lead via a `1.2s` cyan afterimage burst.
  - **b. Stamina Fill:** Adds `+1.0` segment to the 5-segment golden HUD stamina meter.
  - **c. Sync Streak:** Builds a live combo (`x1` to `x5` max) awarding `+500 × Streak` points per ping.
- **Overdrive Dash (5/5 Stamina Full):** Pressing `Shift`/`E` (PC) or tapping the glowing golden stamina bar / quick double-tap (iPhone) triggers a **`3.0s` Overdrive Dash**:
  - **a.** Diagonal cyan speed beams double in density; Inba flashes a cyan+gold double rim outline.
  - **b.** Closes **`+18.0m` total over 3 seconds** (`+6.0 m/s` bonus).
  - **c.** Grants **full obstacle smash invulnerability**, shattering autos, spice sacks, and floating angry-emoji/thumbs-down hazards for `+300 pts` each.

### 2.3 Empirical Movement, Physics & Collision Parameters (60 FPS Fixed Timestep)

| Parameter | Exact Value | Design Purpose |
| :--- | :--- | :--- |
| **Internal Logical Resolution** | `480 × 270 px` (16:9 Landscape) / `270 × 480 px` (9:16 Portrait Mobile) | Strict nearest-neighbor integer scaling; razor-sharp pixel outlines & halftone dots. |
| **Simulation Tick Rate** | `60 Hz` (`16.67 ms` fixed delta, max delta clamp `50 ms`) | Eliminates frame-skip tunneling on low-power laptops or mobile Safari. |
| **Lane Geometry** | 3 discrete lanes: `Lane -1` (Left), `Lane 0` (Center), `Lane +1` (Right) | Classic 3-lane readability mapped to 1-point perspective vanishing center. |
| **Lane Switch Duration** | `110 ms` (Ease-Out Cubic interpolation; 100% cancelable mid-switch) | Crisp, snappy Subway-Surfers lane snapping even during rapid double-swipes. |
| **Jump Physics** | Total airtime `520 ms`; apex at `240 ms`; fast-fall slam via Down input (`140 ms` drop) | Enables high-skill Jump -> Instant Fast-Fall Slide chains on tight Tier 3 patterns. |
| **Input Forgiveness** | Input Buffer: `120 ms` \| Coyote Time: `80 ms` | Makes rapid combos on touchscreens and laptop keyboards feel responsive, never dropped. |
| **Crouch Slide Duration** | `550 ms` (immediately cancelable into Jump or Lane Switch) | Passes cleanly beneath floating mid-air Angry Emoji + Thumbs-Down barriers. |
| **Player Health Pool** | `6.0` Crimson Pixel Hearts (supports `0.5` half-heart increments matching Ref 01) | Glancing lane-edge graze = `-0.5` heart; Direct frontal impact = `-1.0` heart. |
| **Stumble & Anti-Cheese Penalty** | `-1.0` Heart, `-2.0` Stamina segments, Sync Streak reset, `+20.0m` Easwaran escape, `1.2s` blinking i-frames | Prevents brute-forcing obstacles; forces genuinely clean execution to reach `0m`. |

---

## 3. Difficulty Escalation Curve & Procedural Map Randomizer

### 3.1 Three-Tier Chase Difficulty (Per Takedown Wave)

- Every Takedown Wave begins with Easwaran `150.0m` ahead:
  - **a. Tier 1: Street Scatter (`150m -> 90m`):** Scroll Speed: `1.0x` (`24 m/s` visual) | Maya Intel Lead Time: `1.00s` | Single-lane parked autos, spice sacks, standing pedestrians, generous Bitcoin (`₿`) coin trails. Establishes rhythm.
  - **b. Tier 2: Bazaar Ambush (`90m -> 35m`):** Scroll Speed: `1.25x` (`30 m/s` visual) | Maya Intel Lead Time: `0.75s` | Easwaran actively weaves lanes tossing 2-lane floating Angry Emoji + Thumbs-Down pairs and triggering moving auto-rickshaws. Requires Jump-to-Slide transitions.
  - **c. Tier 3: "Signal Jam" Push (`35m -> 0m`):** Scroll Speed: `1.45x` (`35 m/s` visual) | Maya Intel Lead Time: `0.60s` + RGB static flicker | Easwaran jams comms—Maya's cyan lane telegraphs flicker briefly with horizontal glitch bars; high-density 2-lane blockers, moving autos, and rapid Jump -> Fast-Fall Slide gates.
- **Target Completion Times (Wave 1):** First-time players typically take 2–4 runs before clearing Wave 1 in **80–110s**. Skilled speedrunners chaining every Maya Sync Surge and Overdrive Dash can catch him in **45–55s**.

### 3.2 Deterministic Procedural Bazaar Generator (Guaranteed Solvable)

- **Deterministic PRNG:** 32-bit **Mulberry32** seeded generator. Standard runs generate a fresh random seed every game; **Daily Scene** runs lock globally to the `YYYYMMDD` integer seed.
- **Modular 100m Street Chunks:** Each chunk stitches randomized South Indian shopfronts from the Art Bible (`TEXTILE SHOP`, `ELECTRONICS REPAIR`, Marigold Sweet Shop, Tea Stall, Provision Store, mirrored `EROTS ERAWDRAH` Hardware Store) paired with an obstacle blueprint grid (`3 Lanes × 2 Heights: LOW / HIGH`).
- **Automated Solvability Validator (Hard Engine Invariant):** Before committing any obstacle row, the validator verifies:
  - **a. 1.** At least `1` of the `6` lane-height cells is open and reachable from the prior row's open cell(s) within `<= 1` lane switch or `1` Jump/Slide transition.
  - **b. 2.** No tall `FULL` blocker spawns directly at a forced jump landing zone without `>= 110 ms` lane-escape margin.
  - **c. 3.** Enforces minimum recovery spacing between consecutive dense rows (`18m` Tier 1, `15m` Tier 2, `12m` Tier 3).
- **Randomized Run Modifiers (Rolled Per Wave in Endless Pursuit):**
  - **a.** *Rush Hour:* Moving black/yellow auto-rickshaws honk and merge lanes.
  - **b.** *Festival Bazaar:* Extra marigold garlands, tighter pedestrian weaves, `+20%` Bitcoin (`₿`) coin trails.
  - **c.** *Comms Static:* Intermittent RGB glitch slices on Maya's HUD; Sync Surge gap closure boosted to `+10m`.
  - **d.** *Night Neon Surge:* Deeper synthwave purple sky + brighter cyan/magenta bloom and `+10%` base speed.

---

## 4. The Aathiram Car-Rooftop Climax & 2D Rapid-Click Takedown

- When the Gap Meter hits `0.0m`, gameplay transitions immediately into the signature movie climax:

### 4.1 Frame-Accurate Aathiram Beat-Drop Choreography (3.45 Seconds)

- **`0.00s – 0.50s` (Traffic Lock-On):** A 3-lane blockade of vintage Indian cars slams into view, cornering Easwaran. 3D cyan speed lines screech to a halt. Chase loop sweeps down via harsh low-pass filter into deep sub-bass pulse. *(Silent Mode: subtle radial bass ring.)* Lane arrows fade; cyan lock-on reticle snaps onto center car.
- **`0.50s – 1.80s` (Car-Roof Vault):** Pixel Inbaraj vaults onto the hood and roof of the center car, landing in a crouched coil as the camera whips upward into a heroic low angle. *Aathiram* tension riser builds sharply. Horizontal RGB chromatic slice (`60 ms`) transitions pixel sprite into cel-shaded comic art style.
- **`1.80s – 3.35s` ("Avan Inga Than Irukan… I Feel It."):** Full-screen high-contrast cel-shaded comic close-up of Inba atop the car roof (Ref 02 ink-and-halftone style) scanning through jagged cyan lightning bolts. Dialogue & bold yellow/white arcade subtitles punch word-by-word across lower third: **`"AVAN INGA THAN IRUKAN… I FEEL IT."`** Dark purple halftone vignette tightens; converging cyan beat-ring contracts toward screen center to cue the mash.
- **`3.35s – 3.45s` (THE BEAT DROP — "I See You" Gesture):** On the exact downbeat, Inba locks onto Easwaran and snaps the iconic **two-finger "I see you" hand gesture** (two fingers pointed at eyes -> snapped straight forward). Massive *Aathiram* beat drop detonates. *(Silent Mode: high-contrast 50 ms Cyan-White Negative Glitch Flash + double iPhone haptic tap.)* **Full-screen Cyan-White Negative Glitch Flash (`50 ms`)** + expanding radial halftone burst rips into the 2D arena.

### 4.2 The Rapid-Click Takedown ("Glitch-Shift Clash")

- **Mode Shift:** Camera locks into the **2D Side-Scrolling Bazaar Arena** (exact Ref 05 storefront backdrop with marigold sweet shop, `ELECTRONICS REPAIR`, and in-world parallax `AATHI IVA` / `AATHIRAM` lettering behind the fighters).
- **Active Tug-of-War Clash Math:**
  - **a. Clash Gauge:** Ranges `0%` (Easwaran escapes) to `100%` (Knockout), starting at `35%`.
  - **b. Easwaran Active Pushback:** Drains gauge at `-14%/sec` in Wave 1, escalating `+3.5%/sec` per Endless Wave (hard-capped at `-32%/sec` at Wave 6+ so it stays humanly beatable).
  - **c. Player Mash Impulse:** Each rapid `Left-Click` / `Spacebar` / `Enter` press (PC) or 1-/2-thumb tap on the Red Diamond buttons / lower screen (iPhone) adds **`+4.2%`** to the gauge, strictly rate-limited to **`14 CPS` (`71.4 ms` minimum interval)** to prevent autoclicker exploits and keep PC vs. iPhone fair.
  - **d. Maya Comms Hype:** Live portrait shouts dynamically (`"DON'T LET GO!"`, `"FASTER, INBA!"`, `"FINISH HIM!"`).
- **Arcade Combat Juice:**
  - **a.** Every tap alternates crisp Inbaraj punch/elbow/knee frames with a **`2px` pure-white sticker outline**, pixel impact sparks, and `30 ms` micro-screenshake.
  - **b.** Crossing `50%`, `75%`, and `100%` triggers a **12-degree Dutch-angle zoom (`1.2x` scale)**, `50 ms` hit-stop freeze, and a heavy flying kick sending Easwaran skidding across the purple asphalt.
- **Outcome Branches:**
  - **a. Win (`100%` Clash Gauge):** Launches Easwaran crashing through bazaar crates.
    - **i. *In Story Takedown Mode:*** Screen instantly freezes into the **Monochrome Purple Victory Tint** with massive acid-yellow **`MISSION COMPLETED`** text slamming dead center, followed by Speedrun Grade (`S+ THE ONE` to `C`) and Score Breakdown.
    - **ii. *In Endless Pursuit Mode:*** Awards massive Takedown Wave Bonus (`+15,000 × Wave`), restores `+1.0` crimson heart, flashes **`LEVEL UP`** with the golden lightning bolt, and offers a **1.5-second optional Auto-Pause Wave Checkpoint** before Easwaran vanishes in a cyan glitch cloud to start **Wave N+1** at higher speed!
  - **b. Loss (`0%` Clash Gauge):** Easwaran breaks free, knocks `-1.5` hearts off Inba, and bolts **`+65m` ahead** back into the 3D chase (or triggers `GAME OVER — TARGET ESCAPED` if hearts hit `0`).

---

## 5. Subway-Surfers Longevity & Retention Loop (Zero Bloated Marketplace)

- To keep players hooked for weeks without building a complex microtransaction store or cluttered item shop, retention is driven by **four tight, pure-gameplay progression systems**:

### 5.1 Two Complementary Game Modes

1. **TAKEDOWN SPEEDRUN (Single-Boss Arcade Run):** Catch Easwaran across `150m`, hit the *Aathiram* beat drop, and beat him in the fastest possible time. Built for rapid retries (`1–2` minutes) and chasing `S+ (THE ONE)` rank.
2. **ENDLESS PURSUIT (Infinite Subway-Surfers Loop):** Every *Aathiram* knockout pushes you into Wave 2, Wave 3, Wave 4… infinitely. Each new wave remixes the bazaar modifier, bumps speed by `+8%` (up to `1.85x` cap), increases Easwaran's Clash pushback, and multiplies coin/sync scoring—turning every run into an adrenaline-fueled quest for new Personal Best distance, Wave count, and high score.

### 5.2 Permanent Multiplier Mission System (`1x -> 30x` Progression)

- Modeled directly on *Subway Surfers'* addictive mission loop—zero shop menus required:
  - **a.** Players always have **3 Active Skill Missions** visible on the Pause Screen and Post-Run Screen (e.g., *"Follow 12 Maya Overwatch Pings in one run"*, *"Collect 40 Bitcoin (₿) coins without taking damage"*, *"Reach Wave 3 in Endless Pursuit"*, *"Win an Aathiram Clash in under 4.0 seconds"*, *"Execute 10 Fast-Fall Slides"*, *"Smash 6 obstacles in Overdrive Dash"*).
  - **b.** Completing all 3 missions in a set increments your **Permanent Score Multiplier by `+1x` (up to `30x`)** and immediately deals a fresh, slightly harder set of 3 missions.
  - **c.** Directly fuels the iconic golden `100000!` arcade score display on the Locker screen, motivating players to keep pushing past `100,000`, `500,000`, and `1,000,000+`.

### 5.3 Daily Seeded Run ("Daily Scene") & Lightweight Leaderboards

- **Daily Scene Challenge:** Every 24 hours (UTC midnight), a global deterministic seed generates the exact same randomized bazaar, obstacle sequence, and modifier for every player. Players get unlimited practice retries or a **First-Attempt Daily Crown** badge, plus a **Daily Play Streak** tracker.
- **Zero-Friction Leaderboards:** Three clean tabs—*Fastest Takedown Time*, *Endless High Score*, and *Today's Daily Scene*—storing lightweight JSON records (Player Tag, Score/Time, Wave, Character Used, Grade).

### 5.4 Skill & Secret Unlocks (No Virtual Currency Grind)

- Every unlock ties directly back to authentic Easter eggs from the lyric video:
  - **a. Playable Maya (Nazriya Nazim):** Unlocked two ways—either via the **secret password modal** (`ENTER PASSWORD TO UNLOCK` -> typing **`NAZRIYA NAZIM`** -> triggering the `MAYA — CHARACTER UNLOCKED` comic splash from Ref 04), OR automatically earned by **clearing Wave 1 Takedown**! When playing as Maya, Inba takes over the earpiece comms (`"LEFT, MAYA!"`) for a fun role-swap!
  - **b. Toggleable CRT TV Filter Mode:** Unlocked after 3 completed/attempted runs.
  - **c. *Aathiram* Beat-Visualizer HUD Mode:** Unlocked by earning `S` or `S+ (THE ONE)` rank.
  - **d. Mastery Badges:** `WAVE 3 VETERAN`, `ZERO-HIT GHOST`, `100K CLUB`, `7-DAY STREAK`.

---

## 6. Pausable & "Playable During Class" (Stealth, Silent & Micro-Session UX)

### 6.1 Bulletproof Pause, Auto-Pause & Persistent Run Resume

- **Instant Auto-Pause Triggers:** Pressing `P` or `Esc`, tapping the HUD Pause icon or top-right `-` button, switching browser tabs (`visibilitychange`), window `blur`, `pagehide`, or locking/switching apps on iPhone **immediately freezes the simulation accumulator**.
- **3-2-1 Arcade Resume Countdown:** Resuming runs a `1.8s` translucent `3… 2… 1… GO!` countdown over the frozen street so the player re-acquires lane positions safely.
- **Persistent Auto-Save Snapshot (`localStorage`):** Every pause and every Wave Checkpoint writes a versioned `~1.2 KB` JSON snapshot (`RunSnapshot`). Closing the tab during lecture and reopening later shows a prominent **`RESUME RUN (WAVE N — SCORE)`** button on the `SCENE` Boot Screen.

### 6.2 Dedicated "Class Mode" (Stealth, Silent & One-Handed Ergonomics)

- **100% Visual-Playable Silent Mode:** Toggled via `M`, Pause menu, or Boot Screen `ON`/`OFF` buttons. Drives all Maya comms with high-contrast pixel speech bubbles + directional arrows, drives *Aathiram* with arcade subtitles + converging cyan beat-drop ring, and optionally triggers subtle iPhone haptics (`10 ms` micro-ticks).
- **Boss Key / Stealth Collapse:** Pressing `B` or clicking the top-right cyan `-` window button (Ref 01) instantly pauses and overlays a clean, minimal matte-dark stealth screen (`PAUSED — PRESS B TO RESUME`) with zero flashy neon bleed.
- **True One-Handed Play:**
  - **a. *Laptop:*** **Left-Hand-Only** (`WASD` + `Space` + `Left Shift`) and **Right-Hand-Only** (`Arrows` + `Enter` + `Right Shift`) are both active simultaneously without switching modes.
  - **b. *iPhone:*** Full one-thumb swipe steering across the lower 70% of the screen; during *Aathiram* Clashes, the entire bottom half accepts single-thumb rapid taps (or two-thumb tapping on the Red Diamond buttons).

---

## 7. Complete Scoring Formulas & Arcade Grading System

- **Takedown Speedrun Score Formula:**
  - **a.** `FinalScore = Math.round((CatchTimeBonus + CoinAndSyncPoints + ClashSpeedBonus) * HealthMultiplier)`
  - **b.** `CatchTimeBonus = Math.max(10000, 100000 - Math.floor(chaseSeconds * 1000))`
  - **c.** `CoinAndSyncPoints = (coinsCollected * 250) + syncBonusTotal + (overdriveSmashes * 300)`
  - **d.** `ClashSpeedBonus = clashDurationSec < 4.0 ? 15000 : clashDurationSec <= 6.0 ? 10000 : 5000`
  - **e.** `HealthMultiplier = hearts >= 6.0 ? 1.5 : hearts >= 4.0 ? 1.25 : 1.0`
- **Endless Pursuit Live Score Formula:**
  - **a.** `LiveScore = Math.round((distanceMeters * 10 + coins * 250 + syncBonusTotal + waveTakedownBonusTotal) * permanentMultiplier)` where each Wave Takedown adds `15000 * waveNumber`.
- **Takedown Arcade Grades:**
  - **a. `S+` (`THE ONE`):** Catch time `< 55.0s` AND `hearts >= 5.0` (`100,000+ pts`).
  - **b. `S`:** Catch time `< 70.0s`.
  - **c. `A`:** Catch time `< 85.0s`.
  - **d. `B`:** Catch time `< 105.0s`.
  - **e. `C`:** Completed (`>= 105.0s`).

---

## 8. Master Frame-Accurate Visual Art Bible (Palette, HUD & Stage Assets)

### 8.1 Master Color Palette Table

> *(Note from source PDF p. 14: original document includes a duplicate subsection marker `5.4 Skill & Secret Unlocks (Authentic Movie Easter Eggs)` directly above this table and skips `8.2` directly to `8.3`.)*

| Color Role | Exact Hex | Verified Visual Usage |
| :--- | :--- | :--- |
| **Electric Cyan** | `#00F0FF` | `SCENE` window frame, `LOADING` bar, `- □ ×` icons, 3 boot hearts, virtual 4-way D-pad, Maya Overwatch lane pings, runner contour rim glow, diagonal 3D speed beams, `AHAHAH` parallax text, comic lightning bolts, negative glitch flashes. |
| **Acid / Arcade Yellow** | `#FFEE00` | `SCENE` brush title, `THE ONE` / `SURIYA`, `LEVEL UP`, `MISSION COMPLETED`, `PLAYER CHANGE`, inverted locker triangle, Bitcoin (`₿`) coins, 5-segment stamina bar, gameplay `EXIT` button, `SIGN IN` gold pill, `AATHI IVA` parallax text, *Aathiram* subtitles. |
| **Hot Magenta / Arcade Pink** | `#FF00AA` / `#FF2E7E` | Boot 3D buttons (`START`, `PLAY`, `ON`, Power, `OFF`), dot-matrix sky & horizon lights, starburst rays, 2D horizontal speed-blur streaks, bottom-right red-magenta diamond chevrons. |
| **Deep Synthwave Purple** | `#4B0082` / `#6B00D6` / `#2A0845` | Dot-matrix boot backdrop, `ENTER PASSWORD TO UNLOCK` modal, giant slanted `MAYA` halftone text, 3D beveled `INBARAJ` top gradient, perspective asphalt road, `MISSION COMPLETED` purple freeze tint. |
| **Hero Crimson Red** | `#E62020` | Maya's crew-neck tee, 6 persistent HUD hearts, locker `EXIT` pill, sweet-shop scalloped awning, Electronics Repair counter. |
| **Neon Lime Accent** | `#39FF14` | Thin comic starburst trim behind `MAYA — CHARACTER UNLOCKED` and locker rays. |
| **South Indian Bazaar Tones** | `#C86446`, `#4E67B8`, `#D99B52`, `#2A9D8F` | Shuttered terracotta facade, blue-brick Electronics Repair walls, marigold toran garlands & golden laddoos, teal doors, woven burlap grain sacks, lush green roadside tree. |
| **Ink Black & Pure White** | `#0D0A14`, `#FFFFFF` | Chunky `1px–2px` pixel outlines, comic inkwork, `2px` white sticker combat outlines during Clashes, `CHARACTER`/`UNLOCKED`/`PLAYER 01` text, glowing white Trophy Cup. |

### 8.3 Stage Asset Bibles (2D Clash Arena & 3D Bazaar Corridor)

- **Mode 1 — 2D Side-View Bazaar (Clash Arena & Optional Bonus Stage, Ref 05):**
  - **a.** Left-to-right ordered facades: Shuttered Terracotta Building -> `TEXTILE SHOP` (hanging sarees) -> `ELECTRONICS REPAIR` (blue brick, wooden-grid windows, CRT TV on red counter) -> Crimson-awning Indian Sweet Shop (draped with orange/pink marigold flower garlands + stacked laddoo pyramids) -> Roadside Tea/Samovar Stall under green pixelated tree -> Parked black/yellow/red Auto-Rickshaw -> Provision/Spice Store (sachet strips, hanging bananas, burlap sacks, blue water bottles) -> `HARDWARE STORE` (finish landmark with glowing white Trophy Cup).
  - **b.** In-world parallax kinetic pixel lyrics (`AHAHAH` cyan, `AATHI IVA` / `AATHIRAM` yellow) float behind fighters and in front of shopfronts alongside horizontal pink/white speed-blur streaks.
- **Mode 2 — 3D Perspective Chase Corridor (Main Endless Runner, Ref 06):**
  - **a.** 1-point perspective purple asphalt road converging toward glowing hot-magenta halftone dot-matrix horizon lights and dark purple skyline silhouettes.
  - **b.** Left flanking shops: `...PAIR`, `EXTILE SHOP`, repeating `...EPAIR`.
  - **c.** Right flanking shops (Signature Visual Easter Egg): Horizontally mirrored `HARDWARE STORE` (**`EROTS ERAWDRAH`**) with hanging wrenches and burlap sacks outside the entrance.
  - **d.** Intense diagonal electric-cyan speed beams blast from the vanishing point across all four corners.

---

## 9. Master Animation, Transitions & Interactive Items Matrices

### 9.1 Character & Entity Animation Sheet

| Entity | Animation States | Target Frames & FPS | Exact Visual Spec |
| :--- | :--- | :--- | :--- |
| **Inbaraj (Playable Hero — Suriya)** | 360° Turntable Guard (Menu), 3D Rear-View Sprint, Lane-Snap Lean (L/R), Jump/Vault, Low Crouch Slide, Stumble Flash, Car-Roof Vault, 2D Clash Rapid Combo & Dutch-Angle Finisher Kick | `6–12` frames @ `10–14 FPS` | Curly dark hair, full beard, speckled navy tee, khaki cargo shorts, flip-flops; bright electric-cyan contour rim in 3D chase; `2px` pure-white sticker outline popping on every 2D Clash punch/kick. |
| **Easwaran (Pursuit Villain & Boss)** | 3D Rear-View Flee Sprint, Over-Shoulder Taunt + Obstacle Toss, 2D Clash Block / Recoil / Counter-Pushback, Knockout Launch | `6–8` frames @ `12–14 FPS` | Distinct villain silhouette ahead in the 3D lane; flashes red/magenta telegraph before tossing 2-lane hazards; sparks & reels backward on every rapid-click hit during Clashes. |
| **Maya (Comms Co-Pilot & Unlockable Hero — Nazriya)** | Live HUD Comms Portrait (Neutral, Alert/Shouting, Hype Cheer), 360° Turntable Guard, Full 2D/3D Playable Sprite Set (High ponytail, red tee, single white-striped black track pants, chunky white sneakers) | `3`-frame HUD talk loop; `6–8` frame run/kick | Unlocks via `NAZRIYA NAZIM` password or Wave 1 clear; swaps comms role with Inba when selected. |
| **Collectibles & Hazards** | Spinning Golden Bitcoin (`₿`) Coin (6 frames), Bobbing Angry Orange Emoji + White Thumbs-Down pair (4-frame sine bob + 4-frame shatter), Moving Auto-Rickshaw, Bystander Sidewalk NPCs (2–4 frames @ 6 FPS), Giant Comic Set-Piece Obstacles (e.g., comic Maya cameo / Suriya horizon head), White Pixel Trophy Cup | `4–6` frames | Every pickup/smash triggers crisp pixel particles and zero-latency HUD updates. |

### 9.2 Transitions & Shader FX Matrix

| FX Name | Exact Trigger | Timing | Implementation Spec |
| :--- | :--- | :--- | :--- |
| **Cyan-White Negative Glitch Flash** | *Aathiram* beat drop (`"I see you"` -> 2D Clash), 3D/2D mode switches, boot flash | `50 ms` (3 frames) | Full-screen `#00F0FF` / `#FFFFFF` color inversion with halftone dot scatter. |
| **Black Halftone Pixel-Wipe Blocks** | `THE ONE` / `SURIYA` / `PLAYER 01` splash & character reveals | `150–200 ms` | Jagged black rectangular blocks dotted with faint purple halftones snapping from screen edges. |
| **Horizontal RGB Chromatic Glitch Slice** | Tier 3 Comms Static, Stumble hits, `PLAYER CHANGE` banner, car-roof comic snap | `60–100 ms` | Splits horizontal scan bands by `4–12px` with Red/Cyan/Yellow channel offsets. |
| **Dynamic Dutch-Angle Kick Zoom** | Every 25% Clash gauge threshold & Knockout finisher | `200–300 ms` | Camera tilts `12°`, zooms `1.2x` onto impact, triggers `50 ms` hit-stop + white sticker outline. |
| **Monochrome Purple Victory Freeze** | Story Takedown Knockout / `END POINT` Trophy | Instant freeze | Desaturates bazaar through violet/purple LUT shader while massive acid-yellow `MISSION COMPLETED` slams center-screen. |
| **Optional CRT TV Hardware Shader** | Toggleable in `OPTIONS` (unlocked after 3 runs) | Always-on post-process | `18%` opacity horizontal scanlines, subtle barrel curvature, phosphor bloom on `#00F0FF` & `#FFEE00`. |

---

## 10. Unified PC & iPhone Controls + Web-to-Mobile Technical Architecture

### 10.1 Unified Input Mapping Table

| Action | PC (Full / Left-Hand / Right-Hand) | iPhone (Touch / One-Handed) | HUD Feedback |
| :--- | :--- | :--- | :--- |
| **Lane Left / Right** | `A`/`D` or `←`/`→` | Swipe Left/Right anywhere (or tap Cyan D-Pad) | Cyan D-Pad flash + Maya `"LEFT!"` / `"RIGHT!"` |
| **Jump / Vault** | `W` or `↑` | Swipe Up anywhere | Cyan D-Pad Up + Maya `"JUMP!"` |
| **Slide / Fast-Fall** | `S` or `↓` | Swipe Down anywhere | Cyan D-Pad Down + Maya `"SLIDE!"` |
| **Overdrive Dash (5/5 Bars)** | `Left`/`Right Shift` or `E` | Tap golden Stamina Bar or quick double-tap | Stamina burst + max cyan speed lines |
| **Aathiram Clash Mash** | Rapid `Left-Click`, `Spacebar`, or `Enter` | Rapid 1-thumb (lower screen) or 2-thumb tap on Red Diamond buttons | Red Diamonds pulse + white sticker hit outline |
| **Pause / Resume** | `P` or `Esc` | Tap Pause icon (plus auto-pause on app switch) | Instant freeze + `3-2-1` countdown on resume |
| **Class-Mode Boss Key** | `B` or top-right `-` icon | Tap top-right `-` icon | Instant pause + clean stealth curtain |
| **Silent Mode Toggle** | `M` or Boot `ON`/`OFF` | Tap speaker toggle in Pause/Options | Switches to 100% visual cues + subtle haptics |

### 10.2 Recommended Web App -> iOS App Engineering Stack

- **Rendering Engine:** React + TypeScript + HTML5 Canvas 2D / PixiJS (or Three.js orthographic/perspective hybrid) inside a Next.js / Vite web app using `npm`. Canvas `imageSmoothingEnabled = false` and CSS `image-rendering: pixelated` keep every sprite razor-sharp on Retina iPhones and 1080p/4K monitors.
- **Touch & Mobile Safari Optimization:** Set `touch-action: none`, `user-select: none`, and `overscroll-behavior: none` on the viewport; lock `viewport-fit=cover` safe-area insets for iPhone Dynamic Island/home bar; use raw `PointerEvents` (`pointerdown`/`pointermove`) with a `22px` swipe threshold for instantaneous thumb detection.
- **Audio & Beat Sync Engine:** Web Audio API `AudioContext` clock driving Sushin Shyam-style chase loops and the exact `3.35s` *Aathiram* beat-drop cue, seamlessly degrading to pure visual timing clocks when Class Silent Mode is enabled.
- **Persistence & Phase-2 iOS Migration:** Store mission progress, permanent multiplier (`1x–30x`), unlocks, Daily Scene streaks, and auto-pause run snapshots in `localStorage` + `IndexedDB`. Wrap directly into a native iOS app later via **Capacitor** (`@capacitor/haptics` for clash impacts and `@capacitor/app` for native background auto-pause) without rewriting a single line of gameplay code.

### 10.3 Complete Game State Machine

> *(See [Section 7 (Master Transitions, Camera Effects & Shaders Matrix)](#7-master-transitions-camera-effects--shaders-matrix) at the end of this document for the full state transition flow.)*

---

## 11. Hydrogen Orchestrator — Repository Architecture & Strict Engine/UI Boundary

### 11.1 Mandatory Project Directory Tree (Next.js / Vite + TypeScript + npm)

- Instruct Hydrogen to scaffold and maintain this exact separation of concerns:

```text
scene-pursuit/
├── package.json              # npm scripts (dev, build, typecheck, test) — NEVER bun
├── public/
│   └── assets/
│       └── manifest.json     # Optional Tier-B custom PNG/MP3 override manifest
├── src/
│   ├── types/
│   │   └── game.ts           # Canonical immutable TypeScript data contracts
│   ├── engine/               # PURE TYPESCRIPT — ZERO REACT IMPORTS ALLOWED
│   │   ├── GameEngine.ts     # Fixed 60 Hz accumulator (16.67ms), max delta 50ms, state router
│   │   ├── PhysicsController.ts # Lane interpolation, jump/fast-fall, slide, coyote & input buffer
│   │   ├── PerspectiveMath.ts # 1-point 3D projection, painter Z-sort, hitbox AABB & graze math
│   │   ├── BazaarGenerator.ts # Mulberry32 PRNG, 100m chunk builder, solvability validator
│   │   ├── CommsDirector.ts  # Zero-lag callout triggers + Maya Overwatch Intel scheduler
│   │   ├── AathiramSequencer.ts # Exact 3.45s car-rooftop timeline & beat-drop triggers
│   │   ├── ClashController.ts # Tug-of-war gauge, 14 CPS anti-macro limiter, Dutch-angle kicks
│   │   ├── InputManager.ts   # Unified Keyboard (dual-hand), Pointer Swipe (22px), Multi-Touch
│   │   └── Renderer.ts       # Canvas 2D master renderer (3D Chase, 2D Arena, Cutscenes, FX)
│   ├── art/
│   │   ├── Palette.ts        # Verified hex constants & halftone pattern generators
│   │   ├── PixelMatrices.ts  # Crisp pixel-art bitmaps (Inba, Maya, Easwaran, Coins, Hearts, Hazards)
│   │   ├── StorefrontPainter.ts # Procedural bazaar facades (Textile, Electronics, Sweet Shop, Mirrored Hardware)
│   │   ├── ComicPortraitPainter.ts # Cel-shaded Suriya, Maya, Car-Roof & "I See You" comic layers
│   │   └── AtlasBaker.ts     # Pre-boot offscreen canvas compiler + Tier-B override loader
│   ├── audio/
│   │   └── AudioEngine.ts    # Web Audio procedural South Indian synth + SFX + Silent visual clock
│   ├── progression/
│   │   ├── MissionEngine.ts  # 3-slot mission pool, 1x->30x permanent multiplier, unlock rules
│   │   └── ScoringEngine.ts  # Speedrun & Endless formulas + S+ to C grading
│   ├── storage/
│   │   └── Persistence.ts    # Versioned localStorage RunSnapshot, Profile, Daily Seed, Leaderboards
│   ├── state/
│   │   └── useGameStore.ts   # Thin Zustand bridge (throttled HUD snapshots <= 15 Hz)
│   └── components/           # REACT PRESENTATION & ACCESSIBLE OVERLAYS ONLY
│       ├── GameCanvasHost.tsx # Dual-orientation canvas mount, safe-area sizing, visibility auto-pause
│       ├── BootTitleOverlay.tsx # Ref 01 cyan window, LOADING bar, 3D pink buttons, Resume Run CTA
│       ├── CharacterLocker.tsx # Ref 03 INBARAJ/MAYA turntable UI + Password Modal ("NAZRIYA NAZIM")
│       ├── HudOverlay.tsx    # 6 hearts, 5-bar stamina, Maya Comms Box, Distance Tracker, D-Pad, Red Diamonds
│       ├── PauseAndBossCurtain.tsx # 3-2-1 Resume overlay, Active Missions, Class Mode toggles, Boss Key
│       └── ResultsLeaderboard.tsx # Purple MISSION COMPLETED screen, Grade card, 3-Tab Leaderboard
└── tests/
    ├── solvability.test.ts   # 10,000-chunk Mulberry32 solvability & spacing fuzz test
    ├── clash.test.ts         # 14 CPS anti-macro limiter & wave pushback math test
    └── persistence.test.ts   # RunSnapshot serialize/deserialize & auto-pause round-trip test
```

### 11.2 Hard Architectural Invariants (Non-Negotiable)

- **1. Zero React in the Simulation Loop:** `src/engine/*` must have zero React imports. Never call React `setState` inside `requestAnimationFrame`. Push lightweight `HudSnapshot` objects to Zustand only when discrete HUD values change (hearts, stamina, integer meters, comms message, score) or throttled at `<= 15 Hz`.
- **2. Strict Nearest-Neighbor Pixel Discipline:** Every canvas context (main and offscreen) must explicitly set `ctx.imageSmoothingEnabled = false`, and the `<canvas>` element must apply CSS `image-rendering: pixelated; image-rendering: crisp-edges;`.
- **3. Zero Per-Frame Object Allocation Hotspots:** Pre-allocate particle pools (sparks, coin bursts, speed beams) and reuse scratch projection objects inside `Renderer.ts` so frame execution time stays `< 8.0 ms` on mid-tier laptops and iPhones (leaving 50%+ headroom at 60 FPS).

---

## 12. Canonical TypeScript Data Contracts (`src/types/game.ts`)

- Include these exact core schemas so Hydrogen codes against locked interfaces across every module:

```ts
export type GamePhase =
  | 'BOOT_LOADING'
  | 'BOOT_TITLE'
  | 'SPLASH_PLAYER01'
  | 'CHAR_LOCKER'
  | 'PASSWORD_MODAL'
  | 'SPLASH_MAYA_UNLOCKED'
  | 'MODE_SELECT'
  | 'CHASE_3D'
  | 'AATHIRAM_CLIMAX'
  | 'CLASH_2D'
  | 'PAUSED'
  | 'RESUME_COUNTDOWN'
  | 'BOSS_STEALTH'
  | 'WAVE_CHECKPOINT'
  | 'MISSION_COMPLETED'
  | 'GAME_OVER';

export type CharacterId = 'INBARAJ' | 'MAYA';
export type GameMode = 'TAKEDOWN_SPEEDRUN' | 'ENDLESS_PURSUIT' | 'DAILY_SCENE';
export type LaneIndex = -1 | 0 | 1;
export type ObstacleHeight = 'LOW' | 'HIGH' | 'FULL';
export type RunModifier =
  | 'STANDARD'
  | 'RUSH_HOUR'
  | 'FESTIVAL_BAZAAR'
  | 'COMMS_STATIC'
  | 'NIGHT_NEON';

export interface PlayerState {
  character: CharacterId;
  lane: LaneIndex;
  laneVisualX: number; // Smoothly interpolated world X (-2.2 .. +2.2)
  laneSwitchTimerMs: number; // 0..110ms
  y: number; // Vertical meters (0 = ground, 2.2 = jump apex)
  jumpTimerMs: number; // 0..520ms
  isFastFalling: boolean;
  slideTimerMs: number; // 0..550ms
  hearts: number; // 0.0..6.0 in 0.5 increments
  stamina: number; // 0.0..5.0 segments
  overdriveTimerMs: number; // 0..3000ms
  invulnTimerMs: number; // 0..1200ms post-stumble i-frames
  bufferedAction: 'LEFT' | 'RIGHT' | 'JUMP' | 'SLIDE' | 'OVERDRIVE' | null;
  bufferTimerMs: number; // 0..120ms
  coyoteTimerMs: number; // 0..80ms
}

export interface OverwatchPing {
  id: number;
  targetLane: LaneIndex;
  requiredAction: 'LANE' | 'JUMP' | 'SLIDE';
  z: number; // World Z approaching player
  calloutText: string; // e.g., "AUTO CENTER — CUT RIGHT!"
  resolved: boolean;
  glitched: boolean; // True during Tier 3 Signal Jam
}

export interface ClashState {
  gauge: number; // 0..100 (starts at 35)
  pushbackPerSec: number; // 14 + (wave - 1) * 3.5, capped at 32
  elapsedMs: number;
  lastAcceptedTapMs: number; // Enforces >= 71.4ms gap (14 CPS cap)
  hitCount: number;
  dutchAngleTimerMs: number; // Triggers at 50%, 75%, 100%
  hitStopTimerMs: number; // 50ms impact freeze
  whiteOutlineTimerMs: number;
}

export interface RunSnapshot {
  schemaVersion: 1;
  savedAtIso: string;
  mode: GameMode;
  character: CharacterId;
  seed: number;
  prngState: number;
  wave: number;
  modifier: RunModifier;
  distanceRemainingM: number;
  totalDistanceM: number;
  chaseElapsedMs: number;
  hearts: number;
  stamina: number;
  coins: number;
  syncStreak: number;
  syncBonusTotal: number;
  overdriveSmashes: number;
  waveBonusTotal: number;
  score: number;
}
```

---

## 13. Zero-External-Asset Procedural Pixel/Comic Atlas Pipeline & Boot Gate

### 13.1 Two-Tier Asset Architecture (Zero Broken Images Out-of-the-Box)

- **Tier A — Procedural Offscreen Pixel & Comic Baker (`src/art/AtlasBaker.ts`):** Because this web app must look genuinely arcade-accurate on first `npm run dev` without external CDN dependencies, Hydrogen must bake high-craft offscreen `<canvas>` sprite atlases on boot:
  - **a. Character Sprites (`32×48` logical px per frame, `1px–2px` `#0D0A14` outlines + dynamic `#00F0FF` rim-glow pass & `2px` `#FFFFFF` Clash sticker-outline variant):**
    - **i. Inbaraj:** Curly dark hair pixels, beard shading, speckled navy tee, khaki cargo pockets, flip-flops (6 rear-run frames, 6 2D punch/kick frames, 8 turntable angles, vault/slide poses).
    - **ii. Maya:** High bouncy ponytail, crimson red crew-neck tee, black track pants with crisp single white stripe, chunky white sneakers (full 2D/3D/turntable set).
    - **iii. Easwaran:** Sleek high-contrast villain silhouette with crimson/magenta telegraph glow frames.
  - **b. Collectibles & Hazards:**
    - **i.** `24×24` Bitcoin (`₿`) Gold Coin (6 Y-axis perspective rotation frames with specular highlight glint).
    - **ii.** `32×28` Angry Orange Emoji + White Thumbs-Down pair (4-frame sine bob + 4-frame pixel shatter).
    - **iii.** `48×36` Parked & Moving Black/Yellow/Red Auto-Rickshaw, `28×24` Woven Burlap Spice Sacks, `32×44` White Pixel Trophy Cup.
  - **c. Bazaar Storefront Tiles (`120×110` logical px each):** Detailed pixel architectural tiles for Shuttered Terracotta Building, `TEXTILE SHOP` (colorful hanging saree rack), `ELECTRONICS REPAIR` (blue brick, wooden-grid windows, red counter + CRT TV), Crimson-Awning Sweet Shop (orange/pink marigold toran garlands + stacked pink/white/gold laddoo pyramids), Tea/Samovar Stall + Green Tree, Provision Store (sachets, bananas, blue water bottles), and `HARDWARE STORE` (hanging wrenches + burlap sacks — drawn horizontally mirrored via `scale(-1, 1)` on the right wall of Mode 2 to produce exact `EROTS ERAWDRAH` signage!).
  - **d. Cel-Shaded Comic Portraits & Halftone Patterns:** Procedural vector-path cel-shaded portraits rendered to crisp offscreen canvases with pre-baked Ben-Day dot `CanvasPattern` fills, electric-cyan silhouette contour glows, and jagged lightning bolts for: Ref 02 Suriya (`THE ONE` / `PLAYER 01`), Ref 04 Maya (`CHARACTER UNLOCKED`), Maya Live Comms (Neutral/Alert/Hype), Car-Rooftop Inba (`"I feel it"` + `"I see you"` two-finger gesture frame), and Giant Lounging Comic Maya cameo.
- **Tier B — Drop-In Custom Asset Override (`public/assets/manifest.json`):** `AtlasBaker` first checks `manifest.json` for optional user-supplied PNG sprite sheets, comic illustrations, or `.mp3` stems; any missing/null entry cleanly falls back to the Tier A procedural canvas asset with zero console errors.

### 13.2 Mandatory Pre-Dismissal Boot Compilation Gate (Ref 01)

- The Boot Screen (`BOOT_LOADING`) displays the exact Ref 01 cyan-framed `SCENE` window with the top-left segmented cyan `LOADING` bar.
- **Hard Rule:** Do NOT fake the loading bar with a blind `setTimeout`, and do NOT enable `START` / `PLAY` until every compilation promise resolves:
  - **a.** `0% -> 25%`: Pixel webfont (`Press Start 2P` / `Silkscreen` with zero-FOUT fallback) loaded via `document.fonts.ready`.
  - **b.** `25% -> 60%`: All Tier A offscreen pixel sprite sheets and bazaar storefront tiles baked into `ImageBitmap` / offscreen canvases.
  - **c.** `60% -> 85%`: Halftone Ben-Day patterns, comic portraits, and CRT scanline overlay cached.
  - **d.** `85% -> 100%`: Web Audio procedural synth impulse buffers initialized & `Persistence.loadProfile()` / `ResumeSnapshot` hydrated.
- Only at `100%` does `BOOT_LOADING` transition to `BOOT_TITLE`, illuminating the 3D magenta-pink `START` / `PLAY` buttons (and showing `RESUME RUN` if a valid snapshot exists).

---

## 14. Exact 1-Point Perspective 3D Math, Hitboxes & Dual-Orientation Viewport

### 14.1 Exact 3D Corridor Projection Equations (`src/engine/PerspectiveMath.ts`)

- **Landscape (`480 × 270 px`):** `vpX = 240`, `horizonY = 102`, `focalLength = 190`, `camY = 2.6`, `zOffset = 2.2`, `Lane X = [-2.2, 0.0, +2.2]`, `Road Half-Width = 3.6m`, `Wall Offset X = ±4.4m`.
- **Portrait Mobile (`270 × 480 px`):** `vpX = 135`, `horizonY = 164`, `focalLength = 165`, `camY = 3.1`, `zOffset = 2.4`, `Lane X = [-1.8, 0.0, +1.8]`, `Road Half-Width = 3.0m`, `Wall Offset X = ±3.7m`.
- **Projection Formula:**
  - **a.** `scale = focalLength / (z + zOffset)`
  - **b.** `screenX = Math.round(vpX + worldX * scale)`
  - **c.** `screenY = Math.round(horizonY + (camY - worldY) * scale)`
- **Depth Rendering & Painter's Sort:** Render order: Synthwave Magenta/Purple Sky -> Distant Blocky Skyline & Glowing Magenta Halftone Horizon Lights -> Perspective Purple Asphalt & Lane Stripes -> Maya Holographic Cyan Lane Pings (`z = 2..55m`) -> Depth-sorted (`z` descending, `120m` down to `0.2m`) Flanking Shopfronts (right wall `HARDWARE STORE` rendered with `ctx.scale(-1, 1)` for authentic `EROTS ERAWDRAH`), Obstacles, Bitcoin (`₿`) Coins, Easwaran (`z = clamp(distanceRemaining * 0.28, 3.5, 42)`), and Player Sprite (`z = 2.0m`, cyan rim outline) -> Diagonal Cyan Vanishing-Point Speed Beams -> Screen FX.
- **Exact Collision & Graze AABB Slice:**
  - **a.** Player active Z plane sits at `z = 2.0m`; obstacle triggers check when `obs.z >= 1.1m && obs.z <= 3.1m`.
  - **b.** Lateral delta `dx = Math.abs(player.laneVisualX - obs.worldX)`.
  - **c.** Height overlap check: `LOW` obstacle hits if `player.y < 1.05m`; `HIGH` floating Angry Emoji/Thumbs-Down hits if `!isSliding && player.y < 2.0m`; `FULL` obstacle hits at all heights.
  - **d.** If height overlaps and `dx < 0.72m`: **Direct Hit** (unless Overdrive -> Smash `+300 pts`; else `-1.0` heart, `-2.0` stamina, `+20m` Easwaran escape, `1.2s` i-frames, RGB glitch slice).
  - **e.** If height overlaps and `0.72m <= dx < 1.12m` while actively switching lanes: **Glancing Graze** (`-0.5` heart, sparks, `0.4s` micro-i-frames, **no `+20m` escape**).

### 14.2 Dual-Orientation Mobile Safari & Touch Input Spec (`src/engine/InputManager.ts`)

- **Viewport Hardening:** HTML meta `viewport-fit=cover, maximum-scale=1.0, user-scalable=no`; root game container uses `100dvh`, `touch-action: none`, `user-select: none`, `-webkit-user-select: none`, and `overscroll-behavior: none`. Apply `env(safe-area-inset-top/bottom/left/right)` padding to HUD overlays so iPhone Dynamic Island and home indicator never cover the 6 hearts, `EXIT` button, or Cyan D-Pad.
- **Instant Commit Swipe Recognizer:** On `pointerdown`, record `(startX, startY, pointerId, handled = false)`. On every `pointermove`, compute `(dx, dy)`; the exact frame `Math.hypot(dx, dy) >= 22px` and `!handled`, classify dominant axis (`|dx| > |dy|` -> Left/Right; else Up/Down), fire the input command immediately without waiting for `pointerup`, and mark `handled = true`.
- **Multi-Touch Clash Mash:** During `CLASH_2D`, track independent `pointerId` taps so two-thumb alternating taps on the bottom-right Red Diamond buttons (or rapid one-thumb taps anywhere in the lower 55% of the screen) both register cleanly up to the `14 CPS` fairness cap.

---

## 15. Web Audio Procedural Synth & Visual-Fallback Beat Clock (`src/audio/AudioEngine.ts`)

- **Zero-Dependency Procedural Music & SFX Engine:**
  - **a.** Uses Web Audio API (`AudioContext`, `OscillatorNode`, `GainNode`, `BiquadFilterNode`, filtered noise buffers) so the game ships with punchy arcade audio immediately even before custom MP3 stems are dropped in.
  - **b. Dynamic Chase Tempo:** 16-bit synth bass + South Indian percussion kick/dholak pattern + pentatonic sitar-pluck lead scaling smoothly from `132 BPM` (Tier 1) -> `148 BPM` (Tier 2) -> `162 BPM` (Tier 3).
  - **c. *Aathiram* Beat-Drop Cue:** Exact `3.35s` sub-bass tension sweep + snare build erupting into a distorted heavy bass/percussion beat drop at `t = 3.35s` synced with the two-finger `"I see you"` gesture.
  - **d. Arcade SFX Palette:** Crisp lane-zip sweep, Maya comm radio chirp, ascending golden Bitcoin chime, punch/kick impact crunch, cyan glitch white-noise burst, stumble buzz, and 8-bit `LEVEL UP` / `MISSION COMPLETED` fanfare.
- **iOS Safari Unlock & Silent Class-Mode Decoupling:** Call `audioCtx.resume()` inside the very first user `pointerdown`/`keydown` listener. When **Silent Class Mode** is active, mute master gain to `0` while keeping the `AathiramSequencer` anchored to `performance.now()` so every subtitle, converging cyan beat-drop ring, and glitch flash stays frame-accurate with zero audio dependency.

---

## 16. Hydrogen Phased Execution Roadmap, Anti-Slop Guardrails & QA Suite

### 16.1 Six-Phase Execution Plan (Orchestrator Build Order)

- Instruct Hydrogen to execute strictly in this sequence, verifying compilation at the end of every phase before advancing:
  - **a. 1. Phase 0 — Project Scaffold & Data Contracts:** Initialize Vite/Next.js + React + TypeScript (`npm`), configure pixel-art CSS/viewport meta tags, implement `src/types/game.ts`, `src/art/Palette.ts`, and `src/storage/Persistence.ts`. *Gate: `npx tsc --noEmit` passes.*
  - **b. 2. Phase 1 — Procedural Pixel/Comic Atlas Baker & Complete Front-End Flow:** Build `AtlasBaker.ts`, `PixelMatrices.ts`, `StorefrontPainter.ts`, `ComicPortraitPainter.ts`, Boot Compilation Gate (Ref 01), `SPLASH_PLAYER01` (Ref 02), `CHAR_LOCKER` (Ref 03 with 360° turntable, `PLAYER CHANGE` ribbon, and `NAZRIYA NAZIM` password modal), and `SPLASH_MAYA_UNLOCKED` (Ref 04). *Gate: All 4 pre-gameplay screens match Refs 01–04 visually with 100% compiled loading bar.*
  - **c. 3. Phase 2 — 3D Perspective Chase Engine, Solvable Randomizer & Live Maya Comms:** Implement `GameEngine.ts`, `PhysicsController.ts`, `PerspectiveMath.ts`, `BazaarGenerator.ts` (Mulberry32 + solvability validator), `CommsDirector.ts`, `InputManager.ts`, and Mode 2 renderer (Ref 06 including mirrored `EROTS ERAWDRAH`, diagonal cyan speed beams, Bitcoin `₿` coins, Angry Emoji + Thumbs-Down hazards, auto-rickshaws, and Overdrive Dash). *Gate: 10,000-chunk solvability fuzz test passes; 60 FPS locked.*
  - **d. 4. Phase 3 — *Aathiram* Car-Rooftop Climax & 2D Glitch-Shift Clash Arena:** Implement `AathiramSequencer.ts` (exact `3.45s` choreography, car-roof vault, `"Avan inga than irukan… I feel it."`, `"I see you"` gesture + `50 ms` Cyan-White Negative Glitch Flash) and `ClashController.ts` inside the Ref 05 2D Bazaar Arena (marigold sweet shop, parallax `AHAHAH`/`AATHI IVA` lyrics, `14 CPS` cap, `2px` white sticker hit outlines, `12°` Dutch-angle zoom kicks, and monochrome purple `MISSION COMPLETED` freeze). *Gate: Clash math unit tests pass; end-to-end Wave 1 clear playable.*
  - **e. 5. Phase 4 — Subway-Surfers Longevity, Class Mode & Auto-Pause:** Implement `MissionEngine.ts` (3-slot missions, `1x->30x` permanent multiplier), Endless Pursuit Wave `N+1` loop + randomized modifiers, Daily Scene (`YYYYMMDD`), 3-Tab Leaderboards, `visibilitychange`/`blur` auto-pause, `3-2-1` resume countdown, `RunSnapshot` save/resume, Boss Key (`B`/`-`), Silent Mode, and CRT toggle. *Gate: Persistence round-trip tests pass.*
  - **f. 6. Phase 5 — Web Audio Synth, Mobile Safari Hardening & Final Unslop Audit:** Integrate `AudioEngine.ts`, verify iPhone portrait/landscape safe-area layout and `22px` instant swipe feel, run full anti-slop visual audit against Refs 01–06, and verify clean production build. *Gate: `npm run build` + all unit tests green.*

### 16.2 Non-Negotiable Anti-Slop Guardrails for Hydrogen

- **NO untextured placeholder boxes or circles** for characters, buildings, coins, or hazards—every entity must use baked Tier-A pixel matrices or cel-shaded vector portraits with crisp `#0D0A14` outlines.
- **NO missing reference micro-details:** Must include 6 crimson hearts (with `0.5` half-heart rendering), 5 stamina segments, Bitcoin (`₿`) coin emblem, marigold sweet-shop garlands, angry orange emoji + white thumbs-down pair, `100000!` coin-digit score, silver `O`/`□` locker buttons, and right-wall horizontally mirrored `EROTS ERAWDRAH`.
- **NO React state churn in the 60 FPS loop** and **NO blurry canvas scaling** (`imageSmoothingEnabled = false` strictly enforced).
- **NO fake `setTimeout` loading bars**—Boot Screen `LOADING` must reflect genuine atlas/font/audio compilation.
- **NO unsolvable obstacle walls** and **NO broken iOS Safari audio/scroll bounce** (`touch-action: none` + gesture-gated `AudioContext.resume()`).

### 16.3 Mandatory Automated & Manual Acceptance Verification Matrix

| Check / Test | Command or Procedure | Pass Criteria |
| :--- | :--- | :--- |
| **Type & Build Integrity** | `npx tsc --noEmit && npm run build` | `0` TypeScript errors, `0` Vite/Next build warnings on missing assets. |
| **Procedural Solvability Fuzz Test** | `npm test -- tests/solvability.test.ts` | `10,000` consecutive Mulberry32 chunks across Tiers 1–3 produce `0` unsolvable obstacle rows and honor `18m`/`15m`/`12m` spacing. |
| **Clash Fairness & Escalation Test** | `npm test -- tests/clash.test.ts` | Tap bursts `> 14 CPS` clamped cleanly; Wave 1–6 pushback caps at `-32%/sec`; `0%` escape adds `+65m`; `100%` triggers victory/wave clear. |
| **Class Mode & Auto-Pause Round-Trip** | `npm test -- tests/persistence.test.ts` + manual tab-switch test | Tab switch freezes loop immediately; page reload surfaces `RESUME RUN`; resuming runs `3-2-1` countdown with exact seed/wave/hearts/score restored; `B` key engages matte stealth curtain. |
| **Visual Fidelity & Frame-Time Audit** | DevTools Performance trace (Desktop + iOS Safari device emulation) | Frame script+render time `< 8 ms` (locked 60 FPS), crisp nearest-neighbor pixels, Dynamic Island safe-area clearance, and 100% visual playability with audio muted. |

---

## 7. Master Transitions, Camera Effects & Shaders Matrix

> *(Preserved section number `7.` as titled on Page 31 of the source PDF; fulfills Section 10.3 Complete Game State Machine.)*

```text
BOOT_TITLE_SCENE (Resume Run Check)
  └─> SPLASH_PLAYER01_SURIYA
        └─> CHAR_SELECT_LOCKER (INBARAJ / PASSWORD_MODAL "NAZRIYA NAZIM" -> MAYA_UNLOCKED)
              └─> MODE_SELECT (TAKEDOWN SPEEDRUN | ENDLESS PURSUIT | DAILY SCENE)
                    └─> ACTIVE_3D_CHASE (TIER 1 -> TIER 2 -> TIER 3 | AUTO_PAUSE_GUARD)
                          └─> AATHIRAM_CAR_ROOF_CLIMAX ("AVAN INGA THAN IRUKAN... I FEEL IT" + "I SEE YOU" BEAT DROP)
                                └─> CYAN_NEGATIVE_GLITCH
                                      └─> 2D_GLITCH_SHIFT_CLASH (RAPID_MASH)
                                            ├─> (Story Mode) MISSION_COMPLETED_PURPLE_FREEZE -> GRADE & LEADERBOARD
                                            └─> (Endless Mode) WAVE_CLEAR_LEVEL_UP -> OPTIONAL_CHECKPOINT_PAUSE -> NEXT_WAVE_3D_CHASE (N+1)
```
