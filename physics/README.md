# Physics rebuild (in progress)

Real Rocket League physics for watched games: RocketSim compiled to WebAssembly, an arena shape of our own, and (next)
bots that drive with controller inputs.

- `build.sh` builds `js/phys/rsweb.js` (RocketSim + `rsweb.cpp`, one script, no separate .wasm) and `js/phys/arena.js`.
- `tools/arenamesh.py` generates the Soccar collision mesh from the field measurements. RocketSim adds the floor,
  ceiling and side walls as planes; the mesh adds back walls, goals, corners and the curved ramps. The shape was fitted
  to 907 free-ball paths from replays (`tools/ballsegs.py`, `validate/valwall.js`): floor ramps radius 256, back-wall
  floor ramps 160, ceiling ramps 512, corners cut 1152 and rounded with radius 950. Ball paths end within 21 uu
  (median) and 75 uu (90%) of the real ones after 1.5 s.
- `validate/valcar.js`: dodge spin (5.5 rad/s for 0.65 s, then the measured decay), dodge float, dodge speed gain and
  air roll all match the replay measurements.

RocketSim: MIT, (c) ZealanL. Bullet Physics: zlib. Licenses in `js/phys/`.

## Phase 3 (in progress): bots

- `js/phys/rlphys.js`: the engine wrapper (state, ball prediction from a ball-only arena, boost pads, controls).
- `js/phys/bots.js`: bots that play only through controller inputs: driving and powerslides, shots from behind the
  ball, dodges into it, jump shots, aerials (re-planned every tick on the ball prediction), recoveries, kickoffs,
  boost pad routing, speed flips, and a three-role rotation (attack / support / last back).
- `validate/match.js` plays headless matches and measures them like the replays; `validate/aerial.js` is an aerial
  bench; `preview/index.html` is a live 3D viewer (cars drawn as hitboxes).
- `js/phys/rlu.js`: RLUtilities' air-turn (Reorient) and Aerial controllers ported to JavaScript (MIT, (c) samuelpmish;
  license in `js/phys/RLUTILITIES-LICENSE.txt`). Air turns settle in 0.6-1.3 s to within ~3 degrees; the aerial bench
  hits 15 of 24 (my own controller: 13); 3v3 flights above 600 uu per player-minute 0.5 -> ~1.0 (1v1 ~1.9, real 2.1).
- `validate/tune.js`: random search over the play-style parameters `RLBots.P` against replay statistics (the matches
  are noisy; it found little, so the parameters stay hand-set).
