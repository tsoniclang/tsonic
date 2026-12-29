import { Atomic } from "../atomic";
import { Rc } from "../rc";
import { executor, slot } from "../threads";
import { defaultAttemptLimit } from "./connection";

class Defaults {
    readonly automatic: Atomic<boolean>;
    readonly limit: Atomic<uint32>;

    constructor() {
        this.automatic = new Atomic<boolean>(true);
        this.limit = new Atomic<uint32>(defaultAttemptLimit);
    }
}

function defaults(): Rc<Defaults> {
    return slot<Defaults>(executor, () => new Defaults());
}

export function defaultFamily(): boolean {
    return defaults().value.automatic.load();
}
export function selectFamily(value: boolean): void {
    defaults().value.automatic.store(value);
}
export function defaultTimeout(): uint32 {
    return defaults().value.limit.load();
}
export function setLimit(value: uint32): void {
    defaults().value.limit.store(value);
}

export function timeout(limit: uint32): uint32 {
    if (limit === 0) {
        throw new Error("ERR_OUT_OF_RANGE: The autoSelectFamilyAttemptTimeout must be at least 1");
    }
    return limit < 10 ? 10 : limit;
}
