import { idle as idleTime } from "../executor/broker";
import { executor, slot } from "../threads";
import { now } from "platform:clock";

class Origin {
    readonly start: int64;
    readonly epoch: int64;
    readonly waiting: int64;

    constructor() {
        this.start = now(false);
        this.epoch = now(true);
        this.waiting = idleTime();
    }
}

function create(): Origin {
    return new Origin();
}

export function nativeNow(): float64 {
    const origin = slot<Origin>(executor, create);
    return float64(now(false) - origin.value.start) / 1000000.0;
}

export function nativeTimeOrigin(): float64 {
    return float64(slot<Origin>(executor, create).value.epoch) / 1000000.0;
}

export type Usage = { active: float64; idle: float64 };

export function sampleUsage(): Usage {
    const origin = slot<Origin>(executor, create);
    const elapsed = now(false) - origin.value.start;
    const waited = idleTime() - origin.value.waiting;
    const inactive = waited > elapsed ? elapsed : waited;
    return { active: float64(elapsed - inactive) / 1000000.0, idle: float64(inactive) / 1000000.0 };
}
