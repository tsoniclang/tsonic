import { Storage } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";

// Only slots with a physical home in this scope can require a finally.
export function openStorage(routine: mut<Routine>, scope: uint32): boolean {
    let slots: uint32[] = [];
    let count = routine.slots.count;
    while (count !== 0) {
        count -= 1;
        if (!routine.omitted.has(count) && routine.slots[count].storage(scope)) slots.add(count);
    }
    if (slots.count === 0) return false;
    const body = routine.child();
    let storage = new Storage(body);
    storage.slots = move(slots);
    routine.add(move(storage));
    routine.enter(body);
    return true;
}
