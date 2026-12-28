import { condition } from "common:threads";
import { Mutex } from "lang:threads";

// LOAN02. Reading a kept loan after wait could use the replaced payload.
export function main(): void {
    const state = new Mutex<uint32[]>([1, 2]);
    const changed = condition<uint32[]>(state);
    using g = state.lock();
    const before = g.value.slice(0);
    changed.wait(g);
    if (before[0] !== 1) throw new Error("stale loan");
}
