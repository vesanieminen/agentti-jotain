# VÄISTÄ!

[Play on GitHub Pages](https://vesanieminen.github.io/agentti-jotain/)

A browser platform fighter set across Helsinki. Choose **Quick fight** for K. Artio vs a CPU Agentti Jotain. **Local play** lets you change fighters by selecting their names, add people or CPUs, switch modes, and set CPU strength, lives and the time limit. Settings include English and Finnish.

- **Free-for-all** supports two to four fighters.
- **Teams** pits A against B with friendly fire disabled. Odd-numbered slots form team A.
- **Co-op** lets one to four people fight together against two CPUs. The game scales enemy lives with party size.

### Arenas and overtime

Select **Arena** from the title screen or the local lobby. Use **Time** to cycle between 30 seconds and 1, 2, 3 or 5 minutes. Choosing a map sets it for both modes. The camera pans with the fighters and zooms out when they spread apart.

| Arena | Terrain |
| --- | --- |
| Pasila | The original compact railway bridge with two suspended platforms |
| Suomenlinna | Twin fortress towers with a lower landing between them |
| Linnanmäki | Two climbing routes to a single high summit |
| Vuosaari | Wide cargo docks and staggered stacks under the northern lights |

When the timer reaches zero, **lava starts rising**. You keep your remaining lives and damage. You have five seconds to get off the main deck. Each burn adds 18% damage and throws you upward. Steer toward the nearest dry platform as you fall. The last fighter or team with lives remaining wins. Simultaneous final knockouts result in a draw.

### Controls

| Player | Move | Jump | Attack | Special | Dodge |
| --- | --- | --- | --- | --- | --- |
| 1 | W A S D | Space | F | G | H |
| 2 | Arrows | M | J | K | L |
| 3 | 2 up, 1 left, 4 down, 3 right | Z | X | C | V |
| 4 | Numpad 8, 4, 5, 6 | Num 0 | Num 1 | Num 2 | Num 3 |
| Standard gamepad | Stick / D-pad | A or Y | X | B | Shoulder |

Press Esc or Start to pause. On a shared keyboard some combinations can be limited by hardware key rollover. Connect gamepads before starting a match and press a button to let the browser recognize each one. The lobby shows assigned controller numbers. Audio begins after an interaction.

### Phones and offline play

Turn your phone sideways for landscape play. If the screen stays upright, tap **Landscape** on the title or pause screen and hold the phone with its top edge on your left. You can turn the phone during a match. P1 uses the touch stick and buttons. Pair gamepads or a keyboard for other players.

Open [VÄISTÄ!](https://vesanieminen.github.io/agentti-jotain/) in your browser to install it.

- On Android, tap the download icon and choose **Install** or follow the browser instructions.
- On iPhone or iPad, open the game in Safari and choose **Share → Add to Home Screen → Add**.

Launch the installed game once while online. When Settings shows **Ready for offline play**, all four arenas, music and sound effects are saved. The installed game starts in landscape. Updates download in the background and take effect after you close all game windows and reopen the game.

### Moves

The higher the damage percentage, the farther a hit sends you. Launch rivals out of the arena to take a life.

Double jump, shorten a jump by releasing early, press down through the side platforms, and dodge on the ground or in the air. Time a dodge just before contact to slow the action. Directional input influences your trajectory when launched. Strike the arrow board above the left platform to turn it. It redirects bullets and launched fighters.

| Input | K. Artio | Agentti Jotain |
| --- | --- | --- |
| Attack | Scythe swing, reflects bullets | Two shots and a brief cooldown |
| Up + attack | Rising slash | Uppercut |
| Down + attack | Slam | Diving kick |
| Special | Spinning slash | Punch and kick combo |
| Up + special | Rising hook, catches the ledge from below | Downward gun boost |
| Down + special | Slam | Smoke dash |
| Dodge | Dash | Slide |

### Development

The game uses Canvas 2D and Web Audio. There are no runtime dependencies or build steps. Serve this directory with any static web server, e.g. `python3 -m http.server 3000`. Use a recent Node.js release for the following commands.

- `node --test tests/*.cjs` runs simulation, app manifest and offline cache tests.
- `node tools/standalone.cjs ../vaista.html` builds an offline HTML edition with embedded art, fonts and sounds.

The simulation runs at a fixed 60 Hz. `stages.js` defines arena layouts, `engine.js` owns combat, lava and CPU decisions, and `game.js` controls menus and the match loop. `render.js` handles the camera, HUD and effects. `fighters.js`, `platform-art.js` and `lava.js` draw the sprites, stage details and animated lava. `input.js` maps devices and `sound.js` handles audio.

`platform.js` manages screen orientation, fullscreen and installation. Test service workers over HTTPS or localhost. Keep the offline asset list in `sw.js` up to date. GitHub Pages uses the commit SHA as the cache version. When testing local changes, bypass the service worker or unregister it in developer tools.

The original soundtrack is **Yövuoro**. Barlow, Barlow Condensed and Tomorrow are distributed under their SIL Open Font Licenses in [licenses](licenses/).
