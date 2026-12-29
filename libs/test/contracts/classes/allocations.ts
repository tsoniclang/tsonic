import { Rc } from "common:rc";
import { Arc } from "common:arc";
import { Mutex } from "common:mutex";
import { Map } from "common:collections";

// The measurement stops at return. Keep the actual owner observable to
// the caller. Destroy the returned object outside the counting interval.
export function localOwner(n: uint32): Rc<uint32> {
    return new Rc<uint32>(n);
}
export function sharedOwner(n: uint32): Arc<uint32> {
    return new Arc<uint32>(n);
}
export function mutex(n: uint32): Mutex<uint32> {
    return new Mutex<uint32>(n);
}

export function table(n: uint32): Map<uint32, uint32> {
    let result = new Map<uint32, uint32>();
    result.reserve(1000);
    for (let i: uint32 = 0; i < 1000; i += 1) {
        result.set(i, n + i);
    }
    return move(result);
}
