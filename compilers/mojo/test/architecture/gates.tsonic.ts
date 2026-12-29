import { Id } from "@base/identity/id";
import { kindGuard, kindMutex } from "@types/domains/domains";
import type { TypeRow } from "@types/rows/type-rows";
import { Gates } from "../../src/layout/thread.js";

// Guard is a checked type without a source-level name. Exercise the native layout at its type boundary.
export function gateSpellings(): boolean {
    let gates = new Gates(4);
    const alone = new Id<TypeRow>(0);
    const local = new Id<TypeRow>(1);
    const exported = new Id<TypeRow>(2);
    const mixed = new Id<TypeRow>(3);
    gates.record(kindGuard, alone, true);
    gates.record(kindGuard, local, false);
    gates.record(kindMutex, local, false);
    gates.record(kindMutex, exported, true);
    gates.record(kindGuard, exported, false);
    gates.record(kindGuard, mixed, true);
    gates.record(kindMutex, mixed, false);
    return gates.exposed(alone) && !gates.exposed(local) && gates.exposed(exported) && gates.exposed(mixed);
}
