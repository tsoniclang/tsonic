import { operators } from "lang:arithmetic";
import { Clone } from "lang:capabilities";
import { Bell, arm as open, changed as notify, ring, watch, sleep, unfinished } from "platform:turns";
import { slot } from "../threads/slot";
import { executor } from "platform:loop";
import { Loop, create, run, posted as register } from "./loop";
import { enter } from "./entry";
import { once } from "lang:ownership";
import type { Posted } from "./posts";

export { timeNow } from "platform:turns";

// A library starts a watch only when an operation publishes work on an idle executor.
export function changed(): void {
    if (notify()) {
        watch(libraryTurn);
    }
}

export class Wake implements Clone {
    private readonly bell: Bell;

    private constructor(bell: Bell) {
        this.bell = bell;
    }

    static arm(): Wake {
        return new Wake(open());
    }

    static posted(): Posted {
        return register();
    }

    [operators.clone](this: Wake): Wake {
        return new Wake(this.bell);
    }

    signal(): void {
        ring(this.bell);
    }
}

// Node polls its descriptors before entering the turn.
export function poll(depth: uint32): void {}

function libraryTurn(idle: boolean): boolean {
    return turn(idle, true);
}

function programTurn(idle: boolean): boolean {
    return turn(idle, false);
}

function turn(idle: boolean, library: boolean): boolean {
    let atExit = idle;
    const owner = slot<Loop>(executor, create);
    const loop: borrow<Loop> = owner.value;
    while (true) {
        try {
            if (loop.ready()) {
                atExit = false;
                continue;
            }
            if (!loop.failed()) {
                const delay = loop.timeout(true);
                if (loop.port.pending() || (delay !== null && delay === 0)) {
                    continue;
                }
                if (delay !== null && (delay > 0 || !atExit)) {
                    let timeout = delay;
                    if (delay < 0) {
                        // A referenced producer can have no deadline. Keep its watch alive
                        // for the largest Node timer interval, then ask again.
                        let guard = loop.state.lock();
                        if (guard.value.producer()) {
                            timeout = 2147483647;
                        }
                    }
                    sleep(timeout, true);
                    return true;
                }
                // Promise reactions can still publish a ready result.
                if (!atExit) {
                    sleep(loop.deadline(), false);
                    return true;
                }
            }
            if (!loop.retireOne() && (library || loop.port.retire(loop.failed()))) {
                break;
            }
        } catch (error) {
            loop.report(move(error), true);
        }
    }
    {
        let guard = loop.state.lock();
        if (guard.value.holdingMain && guard.value.failure === null) {
            unfinished();
        }
    }
    if (!library) {
        loop.ended();
    }
    loop.checkFailure();
    return false;
}

// Node owns process.exitCode. The watch continues after entry returns.
export function start(body: owned<once<() => void>>): void {
    enter(
        move((): void => {
            body();
            run();
        }),
    );
}

export function drive(loop: Loop): int32 {
    watch(programTurn);
    return 0;
}
