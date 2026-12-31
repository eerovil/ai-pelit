#include <emscripten.h>
#include <mgba/core/core.h>
#include <mgba/core/log.h>
#include <mgba/gba/core.h>
#include <mgba/internal/gba/gba.h>
#include <mgba-util/vfs.h>

static void silent(struct mLogger *logger, int category, enum mLogLevel level, const char *format, va_list args) {}
static struct mLogger logger = { .log = silent };

static struct mCore *game;
static unsigned char rom[0x1000000], flash[0x20000], state[0x61000];
static mColor screen[240 * 160];

EMSCRIPTEN_KEEPALIVE void *cartridge(void) { return rom; }
EMSCRIPTEN_KEEPALIVE void *battery(void) { return flash; }
EMSCRIPTEN_KEEPALIVE void *snapshot(void) { return state; }
EMSCRIPTEN_KEEPALIVE void *picture(void) { return screen; }

EMSCRIPTEN_KEEPALIVE int boot(void) {
    if (game) return 0;
    mLogSetDefaultLogger(&logger);
    game = GBACoreCreate();
    if (!game || !game->init(game)) return 0;
    mCoreInitConfig(game, NULL);
    if (!game->loadROM(game, VFileFromConstMemory(rom, sizeof rom)) ||
        !game->loadSave(game, VFileFromMemory(flash, sizeof flash)) ||
        game->stateSize(game) != sizeof state) return 0;
    game->setVideoBuffer(game, screen, 240);
    game->reset(game);
    return 1;
}

EMSCRIPTEN_KEEPALIVE void *region(int id, size_t length) {
    size_t size = 0;
    void *data = game->getMemoryBlock(game, id, &size);
    return size == length ? data : NULL;
}

EMSCRIPTEN_KEEPALIVE unsigned tick(unsigned buttons, int draw) {
    static int drawn;
    // Skipped steps leave stale rows behind; setting the buffer marks them all for drawing.
    if (draw && !drawn) game->setVideoBuffer(game, screen, 240);
    drawn = draw;
    ((struct GBA *) game->board)->video.frameskipCounter = !draw;
    game->setKeys(game, buttons);
    game->runFrame(game);
    game->setKeys(game, 0);
    return game->frameCounter(game);
}

EMSCRIPTEN_KEEPALIVE int freeze(void) { return game->saveState(game, state); }
EMSCRIPTEN_KEEPALIVE int restore(void) { return game->loadState(game, state); }
