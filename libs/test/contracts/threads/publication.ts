import { AcqRel, Acquire, Atomic, Relaxed, Release, SeqCst, fence } from "common:atomic";
import { scope } from "common:threads";
function publish(payload: Atomic<uint32>, ready: Atomic<uint32>, seen: Atomic<uint32>): void {
    for (let n: uint32 = 1; n <= 256; n += 1) {
        while (seen.load(Acquire) !== n - 1) {}
        payload.store(7 * n + 11, Relaxed);
        if (n % 2 === 0) {
            fence(Release);
            ready.store(n, Relaxed);
        } else {
            ready.store(n, Release);
        }
    }
}

function read(payload: Atomic<uint32>, ready: Atomic<uint32>, seen: Atomic<uint32>): void {
    let stale = false;
    for (let n: uint32 = 1; n <= 256; n += 1) {
        if (n % 2 === 0) {
            while (ready.load(Relaxed) !== n) {}
            fence(Acquire);
        } else {
            while (ready.load(Acquire) !== n) {}
        }
        if (payload.load(Relaxed) !== 7 * n + 11) {
            stale = true;
        }
        seen.store(n, Release);
    }
    if (stale) {
        throw new Error("stale payload");
    }
}

export function main(): void {
    const payload = new Atomic<uint32>(0);
    const ready = new Atomic<uint32>(0);
    const seen = new Atomic<uint32>(0);
    fence(AcqRel);
    scope(group => {
        group.spawn(() => publish(payload, ready, seen));
        group.spawn(() => read(payload, ready, seen));
    });
    fence(SeqCst);
    if (seen.load() !== 256 || payload.load() !== 1803) {
        throw new Error("incomplete publication");
    }
}
