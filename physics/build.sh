#!/bin/bash
# Builds js/phys/rsweb.js: RocketSim (MIT, github.com/ZealanL/RocketSim) + our C interface (rsweb.cpp), compiled to
# WebAssembly with Emscripten, packed into one script. Needs emsdk on PATH (source emsdk/emsdk_env.sh).
set -e
cd "$(dirname "$0")"
[ -d RocketSim ] || { git clone -q https://github.com/ZealanL/RocketSim.git && git -C RocketSim checkout -q c2baacb8f4b441dd8505e63c2aeb5a1679b60b02; }
mkdir -p obj
FLAGS="-O3 -std=c++20 -DRS_DONT_LOG -DRS_MAX_SPEED -IRocketSim/src -IRocketSim/libsrc -Wno-everything"
{ find RocketSim/src RocketSim/libsrc -name "*.cpp"; echo rsweb.cpp; } | xargs -P 8 -I{} sh -c 'o=obj/$(echo {} | tr "/" "_").o; [ -f "$o" ] && [ "$o" -nt "{}" ] || em++ '"$FLAGS"' -c {} -o "$o"'
em++ $FLAGS obj/*.o -o ../js/phys/rsweb.js \
  -sMODULARIZE=1 -sEXPORT_NAME=RocketSimWasm -sALLOW_MEMORY_GROWTH=1 -sSINGLE_FILE=1 -sSINGLE_FILE_BINARY_ENCODE=0 -sENVIRONMENT=web,node \
  -sEXPORTED_FUNCTIONS=_malloc,_free,_rs_init,_rs_new_arena,_rs_add_car,_rs_controls,_rs_step,_rs_kickoff,_rs_goal,_rs_tick,_rs_state,_rs_set_ball,_rs_set_car,_rs_set_car_ground,_rs_predict,_rs_pads \
  -sEXPORTED_RUNTIME_METHODS=HEAPF32,HEAPU8 -sFILESYSTEM=0
# our arena: generated from the field measurements, fitted to replay ball paths (see tools/arenamesh.py)
python3 -I tools/arenamesh.py arena_soccar.cmf
python3 -c "import base64;open('../js/phys/arena.js','w').write('window.RS_ARENA_B64=\"'+base64.b64encode(open('arena_soccar.cmf','rb').read()).decode()+'\";\n')"
