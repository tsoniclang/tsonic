/** [lld]
 * Owns: Numeric contexts supplied to literal-only arithmetic
 * Excludes: Operation evaluation
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type NumericDomain } from "../../names/declarations/standard.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";

export class Peers {
    constructor() {
        design();
    }

    at(node: NodeId): NumericDomain | null {
        design();
    }

    inspect(this: mut<Peers>, syntax: Syntax, root: NodeId, reports: mut<Reports>): NumericDomain | null {
        design();
    }
}
