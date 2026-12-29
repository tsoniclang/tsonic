/** [lld]
 * Data and work: Ordered uses through intervening arrows and lexical receivers
 * Excludes: deciding copy, borrow or escape
 */

import { design } from "../../design.js";
import { type NodeList } from "../../syntax/nodes/node.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { type Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Syntax } from "../../syntax/tree/tree.js";

export class CaptureUse implements ImplicitlyCopyable {
    readonly occurrence: NodeId;
    readonly root: NodeId;

    constructor(occurrence: NodeId, root: NodeId) {
        design();
    }
}

export class Captures {
    constructor() {
        design();
    }

    count(arrow: NodeId): uint32 {
        design();
    }

    at(arrow: NodeId, position: uint32): CaptureUse {
        design();
    }

    record(
        this: mut<Captures>,
        syntax: Syntax,
        arrows: NodeList,
        occurrence: NodeId,
        root: NodeId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
