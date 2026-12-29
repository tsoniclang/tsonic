import { AbortSignal } from "js:abort";
import { console } from "js:console";
import { setTimeout, setImmediate, queueMicrotask } from "js:timers";

export function main(): void {
    const zero = AbortSignal.timeout(0);
    let timeout = AbortSignal.timeout(2147483648);
    const timed = timeout.clone();
    const keepAlive = setTimeout((): void => {
        throw new Error("timeout missing");
    }, 1000);
    timeout.onAbort(
        move((): void => {
            if (!zero.aborted()) {
                throw new Error("zero timeout");
            }
            if ((timed.reason() ?? "") !== "TimeoutError") {
                throw new Error("timeout reason");
            }
            keepAlive.cancel();
        }),
    );
    setTimeout((): void => {
        console.log("unref");
    }, 3000).unref();
    setImmediate((): void => {
        console.log("immediate");
    });
    queueMicrotask((): void => {
        console.log("microtask");
    });
}
