import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { process, scope, slot } from "common:threads";
class Stamp {
    readonly value: uint32;
    constructor(value: uint32) {
        this.value = value;
    }
}

function compete(ready: Atomic<uint32>, starts: Arc<Atomic<uint32>>): void {
    ready.fetchAdd(1);
    while (ready.load() !== 4) {}
    const counter = starts.clone();
    const stamp = slot<Stamp>(
        process,
        move(() => new Stamp(counter.value.fetchAdd(1) + 1)),
    );
    if (stamp.value.value !== 1) {
        throw new Error("conflicting process publications");
    }
}

export function main(): void {
    const ready = new Atomic<uint32>(0);
    const starts = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    scope(group => {
        group.spawn(() => compete(ready, starts));
        group.spawn(() => compete(ready, starts));
        group.spawn(() => compete(ready, starts));
        group.spawn(() => compete(ready, starts));
    });
    const saved = slot<Stamp>(process, () => new Stamp(9));
    if (starts.value.load() !== 1 || saved.value.value !== 1) {
        throw new Error("factory count");
    }
}
