/** [lld]
 * For a quotation call include the complete interned argument sequence in the family.
 * Owns: Intern a declaration, owner, ordered arguments and the place of an `ast` argument by value
 * Excludes: Reachability
 */

import { design } from "../design.js";
import { type InstanceId, InstanceKey } from "../core/storage/key.js";
import { type borrow, type mut, type uint32 } from "../platform/core.js";

export class Keys {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }

    at(position: uint32): borrow<InstanceKey, this> {
        design();
    }

    lookup(key: InstanceKey): InstanceId | null {
        design();
    }

    fragment(this: mut<Keys>, key: InstanceKey): InstanceId {
        design();
    }

    intern(this: mut<Keys>, key: InstanceKey): InstanceId {
        design();
    }
}
