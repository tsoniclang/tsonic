import { Arc, Weak } from "common:arc";
import { drop } from "lang:classes";
import { Atomic } from "common:atomic";

export function sample(n: uint32): uint32 {
    const root = new Arc<uint32>(1);
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        const owner = root.clone();
        const observer = owner.downgrade();
        const strong = observer.upgrade();
        if (strong === null) {
            throw new Error("Closed");
        }
        sum += strong.value * i;
    }
    return sum;
}

export function main(): void {
    const observed = sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}
