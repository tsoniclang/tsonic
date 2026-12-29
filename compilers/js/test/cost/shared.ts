import { Arc } from "common:arc";
import { Atomic } from "common:atomic";

function closeCopy(s: owned<Arc<Atomic<int32>>>): int32 {
    return s.value.load();
}

export function retain(n: uint32): int32 {
    const handle = new Arc<Atomic<int32>>(new Atomic<int32>(1));
    let sum: int32 = 0;
    for (let i: uint32 = 0; i < n; i += 1) {
        sum += closeCopy(handle.clone());
    }
    return sum;
}

export function upgrade(n: uint32): int32 {
    const handle = new Arc<Atomic<int32>>(new Atomic<int32>(1));
    const weak = handle.downgrade();
    let sum: int32 = 0;
    for (let i: uint32 = 0; i < n; i += 1) {
        const live = weak.upgrade();
        if (live !== null) {
            sum += live.value.load();
        }
    }
    return sum;
}
