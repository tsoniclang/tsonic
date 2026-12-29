import { Atomic } from "common:atomic";
import { slot, thread } from "common:threads";

class Caller {
    readonly marked: Atomic<int32>;

    constructor() {
        this.marked = new Atomic<int32>(0);
    }
}

function fresh(): Caller {
    return new Caller();
}

export function markCaller(): void {
    const local = slot<Caller>(thread, fresh);
    local.value.marked.store(1);
}

export function checkWorker(): void {
    const local = slot<Caller>(thread, fresh);
    if (local.value.marked.load() !== 0) {
        throw new Error("work stayed on the caller");
    }
}
