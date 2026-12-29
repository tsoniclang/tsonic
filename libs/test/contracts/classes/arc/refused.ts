import { Arc, Weak } from "common:arc";
import { drop } from "lang:classes";
import { Atomic } from "common:atomic";

// Refuse the indicated use. Process storage requires Send and Sync of the closed owner.
import { slot, process } from "common:threads";
import { Cell } from "common:cell";
export function main(): void {
    slot<Arc<Cell<uint32>>>(process, () => new Arc<Cell<uint32>>(new Cell<uint32>(0)));
}
