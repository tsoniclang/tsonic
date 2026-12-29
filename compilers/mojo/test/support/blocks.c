// Intercept the two Mojo allocation hooks for block counts or for the Darwin thread checker.
#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdatomic.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

#ifdef TSONIC_THREAD_CHECK
// KGEN normally allocates through TCMalloc. Use the system hooks so the checker sees each lifetime.
void *KGEN_CompilerRT_AlignedAlloc(size_t alignment, size_t size) {
    if (!alignment) alignment = 16;
    if (!size) size = 1;
    void *block;
    if (alignment <= _Alignof(max_align_t)) {
        block = malloc(size);
        if (!block) abort();
    } else if (posix_memalign(&block, alignment, size)) {
        abort();
    }
    return block;
}

void KGEN_CompilerRT_AlignedFree(void *block) { free(block); }
#else
static _Atomic long made, open_blocks;

void *KGEN_CompilerRT_AlignedAlloc(size_t alignment, size_t size) {
    static void *(*next)(size_t, size_t);
    if (!next) next = (void *(*)(size_t, size_t))dlsym(RTLD_NEXT, "KGEN_CompilerRT_AlignedAlloc");
    made++;
    open_blocks++;
    return next(alignment, size);
}

void KGEN_CompilerRT_AlignedFree(void *block) {
    static void (*next)(void *);
    if (!next) next = (void (*)(void *))dlsym(RTLD_NEXT, "KGEN_CompilerRT_AlignedFree");
    if (block) open_blocks--;
    next(block);
}

// The waiting comparisons run on one loop. Count only proven pending returns.
static long pending_turns;
void tsonic_pending_turn(void) { pending_turns++; }
long tsonic_pending_turns(void) { return pending_turns; }

long tsonic_blocks_made(void) { return made; }
long tsonic_blocks_open(void) { return open_blocks; }

static long nanos(void) {
    struct timespec now;
    if (clock_gettime(CLOCK_MONOTONIC, &now) != 0) abort();
    return now.tv_sec * 1000000000L + now.tv_nsec;
}

// A detached worker may still be releasing its share of the pool. Only the test waits.
__attribute__((destructor)) static void report(void) {
    if (!getenv("TSONIC_BLOCKS")) return;
    const long until = nanos() + 2000000000L;
    long count;
    while ((count = open_blocks) != 0) {
        long left = until - nanos();
        if (left <= 0) break;
        struct timespec step = {0, left < 1000000L ? left : 1000000L};
        nanosleep(&step, NULL);
    }
    fprintf(stderr, "blocks %ld\n", count);
}

// The optimizer does not know that this is the same number.
long tsonic_unknown(long value) { return value; }
#endif
