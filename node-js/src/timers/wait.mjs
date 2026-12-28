import { setTimeout, setImmediate, setInterval } from "node:timers/promises";

export function timeoutWait(delay, ref) {
    return setTimeout(delay, undefined, { ref });
}

export function immediateWait(ref) {
    return setImmediate(undefined, { ref });
}

export function startInterval(delay, ref) {
    const stop = new AbortController();
    const ticks = setInterval(delay, undefined, { ref, signal: stop.signal });
    return { stop, ticks };
}

export async function intervalWait(handle) {
    await handle.ticks.next();
}

export function clearInterval(handle) {
    handle.stop.abort();
    handle.ticks.return().catch(() => {});
}
