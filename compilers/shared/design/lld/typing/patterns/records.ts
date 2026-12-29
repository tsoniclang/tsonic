/** [lld]
 * Owns: the record of a rest, and that of the names of a module
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import type { LocalId } from "../rows/locals.js";

export class Gathering {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }

    add(this: mut<Gathering>, rows: mut<TypedRows>, name: string, node: NodeId, local: LocalId): void {
        design();
    }

    record(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, reports: mut<Reports>): ExpressionId | null {
        design();
    }
}
