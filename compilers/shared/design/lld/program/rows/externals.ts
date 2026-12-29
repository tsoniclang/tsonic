/** [lld]
 * Owns: The external operations that bodies use, each with its type arguments, in the order of first use, and their
 *   rows in the program
 * Excludes: The provider
 */

import { design } from "../../design.js";
import { type ExternalId, type InstanceKey } from "../../core/storage/key.js";
import { type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { CallableHeader } from "../../signatures/types/publication.js";
import type { ExternalRules } from "../../source/external.js";

export class Externals {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    at(id: ExternalId): borrow<InstanceKey, this> {
        design();
    }

    header(id: ExternalId): borrow<CallableHeader, this> {
        design();
    }
    rules(id: owned<ExternalId>): borrow<ExternalRules> {
        design();
    }

    find(key: InstanceKey): ExternalId | null {
        design();
    }

    lookup(key: InstanceKey): ExternalId {
        design();
    }

    intern(this: mut<Externals>, key: InstanceKey, header: CallableHeader, rules: ExternalRules): ExternalId {
        design();
    }
}
