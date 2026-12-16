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
