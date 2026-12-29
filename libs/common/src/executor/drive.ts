import { now } from "platform:clock";
import { eventOwner } from "../events/program";
import { notifyEnding } from "../process/status";
import { wait, shutdown } from "./broker";
import type { Loop } from "./loop";

export { Wake, arm } from "./broker";

export function timeNow(): int64 {
    return now(false);
}

// A local change is already on the stack of the blocking driver.
export function changed(): void {}

export function poll(depth: uint32): void {
    wait(0, depth);
}

function drain(loop: Loop): void {
    let notified = false;
    while (true) {
        try {
            if (loop.ready()) {
                notified = false;
                continue;
            }
            if (!loop.failed()) {
                const delay = loop.timeout(false);
                if (loop.port.pending()) {
                    continue;
                }
                if (delay !== null) {
                    if (delay !== 0) {
                        wait(delay, 0);
                    }
                    continue;
                }
                if (!notified) {
                    notified = true;
                    try {
                        notifyEnding(eventOwner(), true, 0);
                    } catch (error) {
                        loop.report(move(error), false);
                    }
                    continue;
                }
            }
            if (loop.retireOne()) {
                continue;
            }
            if (loop.port.retire(loop.failed())) {
                return;
            }
        } catch (error) {
            loop.report(move(error), true);
        }
    }
}

export function drive(loop: Loop): int32 {
    drain(loop);
    loop.ended();
    try {
        shutdown();
    } catch (error) {
        loop.report(move(error), true);
    }
    const code = notifyEnding(eventOwner(), false, loop.failed() ? 1 : 0);
    loop.checkFailure();
    return code;
}
