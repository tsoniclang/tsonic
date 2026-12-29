import { Mutex, Condvar } from "common:mutex";
// LOAN02. Reading a kept loan after wait could use the replaced payload.
export function main(): void {
    const state = new Mutex<uint32[]>([1, 2]);
    const changed = new Condvar();
    let g = state.lock();
    const before = g.value.slice(0);
    changed.wait(g);
    if (before[0] !== 1) {
        throw new Error("stale loan");
    }
}
