/** [lld]
 * Owns: from an application to its made function, for the search and for the program
 * Must not: make one
 */

import { design } from "../../design.js";
import type { InstanceKey } from "../../core/storage/key.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId, NodeList } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";

export class MadeFunction implements ImplicitlyCopyable {
    readonly key: InstanceKey;
    readonly form: TypeId;

    constructor(key: InstanceKey, form: TypeId) {
        design();
    }
}

export class Made {
    constructor() {
        design();
    }

    add(this: mut<Made>, site: NodeId, owner: InstanceKey | null, made: MadeFunction): void {
        design();
    }

    find(site: NodeId, owner: InstanceKey | null): MadeFunction | null {
        design();
    }

    places(): NodeList {
        design();
    }
}
