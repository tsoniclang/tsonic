import { End, Storage, StorageEnd } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";

// Storage ends have no user hook. The same empty representation covers partial construction and a moved owner.
export function openStorage(routine: mut<Routine>, scope: uint32): boolean {
    for (let i: uint32 = 0; i < routine.slots.count; i += 1) {
        if (!routine.omitted.has(i) && routine.slots[i].storage(scope)) {
            routine.statements.add(new Storage());
            return true;
        }
    }
    return false;
}

export function closeStorage(routine: mut<Routine>, scope: uint32): void {
    let ends = new StorageEnd();
    let count = routine.slots.count;
    while (count !== 0) {
        count -= 1;
        if (!routine.omitted.has(count) && routine.slots[count].storage(scope)) ends.slots.add(count);
    }
    routine.statements.add(move(ends));
    routine.statements.add(new End());
}
