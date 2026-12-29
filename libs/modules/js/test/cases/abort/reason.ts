import { AbortSignal, AbortController } from "js:abort";
import { console } from "js:console";
import { setTimeout } from "js:timers";
import { ReadableStream, ReadableStreamSource, ReadableStreamDefaultController } from "js:streams";

function signalChecks(): void {
    let controller = new AbortController();
    let other = new AbortController();
    const signals: AbortSignal[] = [controller.signal.clone(), other.signal.clone()];
    let combined = AbortSignal.any(signals);
    let sub = combined.onAbort((): void => { console.log("aborted"); });
    if (combined.aborted() || combined.reason() !== null) throw new Error("initial");
    other.abort("reason");
    controller.abort("other");
    const reason = combined.reason();
    if (!combined.aborted() || reason === null || reason !== "reason") throw new Error("wrong reason");
    if (!sub.isClosed()) throw new Error("signal listener still open");
    sub.close();
    sub.close();
    const late = combined.onAbort((): void => { console.log("late"); });
    if (!late.isClosed()) throw new Error("late subscription");
    const zero = AbortSignal.timeout(0);
    if (zero.aborted()) throw new Error("synchronous zero");
    const long = AbortSignal.timeout(2147483648);
    if (long.aborted()) throw new Error("synchronous timeout");
}

export async function main(): Task<void> {
    signalChecks();
    const inputs: AbortSignal[] = [];
    const empty = AbortSignal.any(inputs);
    let detached = AbortSignal.timeout(0);
    let removed = detached.onAbort((): void => { throw new Error("removed listener"); });
    removed.close();
    let source = new ReadableStreamSource();
    source.start = move(async (channel: ReadableStreamDefaultController): Task<void> => {
        const done = channel.clone();
        let timeout = AbortSignal.timeout(2);
        const keepAlive = setTimeout((): void => { throw new Error("timeout missing"); }, 1000);
        const timed = timeout.clone();
        const fired = timeout.onAbort(move((): void => {
            keepAlive.cancel();
            if ((timed.reason() ?? "") !== "TimeoutError") throw new Error("timeout reason");
            console.log("timeout");
            done.close();
        }));
    });
    const stream = new ReadableStream(move(source));
    const reader = stream.getReader();
    const result = await reader.read();
    if (!result.done) throw new Error("unexpected data");
    reader.releaseLock();
    if (empty.aborted() || empty.reason() !== null) throw new Error("empty group aborted");
    if ((detached.reason() ?? "") !== "TimeoutError") throw new Error("listener cancelled timeout");
}
