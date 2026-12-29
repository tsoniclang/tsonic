import { operators } from "lang:arithmetic";
import { Clone } from "lang:capabilities";
import { Bell, arm as open, ring, watch, sleep } from "platform:turns";
import { slot } from "../threads/slot";
import { executor } from "platform:loop";
import { Loop, create } from "./loop";

export { timeNow, changed } from "platform:turns";

export class Wake implements Clone {
    private readonly bell: Bell;

    constructor(bell: Bell) {
        this.bell = bell;
    }

    [operators.clone](this: Wake): Wake {
        return new Wake(this.bell);
    }

    signal(): void {
        ring(this.bell);
    }
}

export function arm(): Wake {
    return new Wake(open());
}

// Node polls its descriptors before entering the turn.
export function poll(depth: uint32): void {}

function turn(idle: boolean): boolean {
    const owner = slot<Loop>(executor, create);
    const loop: borrow<Loop> = owner.value;
    while (true) {
        try {
            if (loop.ready()) {
                continue;
            }
            if (!loop.failed()) {
                const delay = loop.timeout(true);
                if (loop.port.pending() || (delay !== null && delay === 0)) {
                    continue;
                }
                if (delay !== null) {
                    sleep(delay, true, idle);
                    return true;
                }
                // Promise reactions can still publish a ready result.
                if (!idle) {
                    sleep(loop.deadline(), false, false);
                    return true;
                }
            }
            if (!loop.retireOne() && loop.port.retire(loop.failed())) {
                break;
            }
        } catch (error) {
            loop.report(move(error), true);
        }
    }
    loop.ended();
    loop.checkFailure();
    return false;
}

export function drive(loop: Loop): int32 {
    watch(turn);
    return 0;
}
