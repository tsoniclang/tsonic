import { AbortController, AbortSignal } from "js:abort";
export function main(): void {
    let c = new AbortController();
    if (c.signal.aborted()) throw new Error("initial");
    c.signal.throwIfAborted();
    c.abort("closed");
    if (!c.signal.aborted() || (c.signal.reason() ?? "") !== "closed") throw new Error("first");
    c.abort();
    if ((c.signal.reason() ?? "") !== "closed" || !AbortSignal.abort().aborted()) throw new Error("second");
}
