# Rebuilding the browser core

The site ships a precompiled GBA core. The phone owns the clock and draws the known screens itself; a step draws the original picture only when asked (`_tick(buttons, 1)`, then `_picture()`).
No emulator window, file system persistence, network, audio output or threads are needed.
Use Emscripten 4.0.10, CMake 3.31.6 and Ninja in a scratch directory with bridge.c.

```sh
curl -fsSL https://codeload.github.com/thenick775/mgba/tar.gz/86d74811c72a87ac3312b39f6ecca6c3cf97844f | tar xz
mv mgba-86d74811c72a87ac3312b39f6ecca6c3cf97844f engine
emcmake cmake -S engine -B obj -G Ninja -DLIBMGBA_ONLY=ON -DM_CORE_GB=OFF -DMINIMAL_CORE=ON -DCMAKE_C_FLAGS="-DMINIMAL_CORE -DDISABLE_THREADING" -DCMAKE_BUILD_TYPE=Release
ninja -C obj -j 4 mgba
emcc -O3 -DMINIMAL_CORE -DDISABLE_THREADING -Iengine/include -Iobj/include $(sed -n 's/^  DEFINES = //p' obj/build.ninja | head -1) bridge.c obj/libmgba.a -o core.mjs -sMODULARIZE -sEXPORT_ES6 -sENVIRONMENT=web -sINITIAL_MEMORY=67108864 -sEXPORTED_RUNTIME_METHODS=HEAPU8 -sFILESYSTEM=0
```

Copy core.mjs and core.wasm into a new version of public/lib/mgba with updated notices.
