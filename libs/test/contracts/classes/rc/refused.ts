import { Rc, Weak } from "common:rc";
import { drop } from "lang:classes";
import { Atomic } from "common:atomic";

// Refuse the indicated use. Process storage requires Send and Sync of the closed owner.
import { slot, process } from "common:threads";
export function main(): void {
    slot<Rc<uint32>>(process, () => new Rc<uint32>(0));
}
