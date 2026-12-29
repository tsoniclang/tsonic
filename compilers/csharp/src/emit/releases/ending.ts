import { Storage } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";

// Only slots with a physical home in this scope can require a finally.
export function openStorage(routine: mut<Routine>, scope: uint32): boolean {
    let slots: uint32[] = [];
    let count = routine.slots.len();
    while (count !== 0) {
        count -= 1;
        const home = routine.slots[count];
        if (!routine.omitted.contains(count) && home.storage(scope) && !home.type.plainCollection()) {
            slots.push(count);
        }
    }
    if (slots.len() === 0) {
        return false;
    }
    const body = routine.child();
    let storage = new Storage(body);
    storage.slots = move(slots);
    routine.add(move(storage));
    routine.enter(body);
    return true;
}
