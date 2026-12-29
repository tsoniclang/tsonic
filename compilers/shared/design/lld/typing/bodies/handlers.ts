/** [lld]
 * Owns: Check the handler and finalizer of a protected statement with their incoming flow
 * Excludes: Choosing a runtime destination
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type Protected } from "../../syntax/nodes/statement.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Context } from "../context/context.js";
import type { TypedRows } from "../rows/body.js";
import type { LocalId } from "../rows/locals.js";

export class Guard {
    readonly type: TypeId;
    error: LocalId | null;

    constructor(context: mut<Context>, rows: TypedRows, node: NodeId, data: Protected) {
        design();
    }

    handler(
        this: mut<Guard>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        reports: mut<Reports>,
    ): NodeId {
        design();
    }

    finalizer(this: mut<Guard>, context: mut<Context>, rows: TypedRows, node: NodeId, reports: mut<Reports>): NodeId {
        design();
    }

    close(context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): void {
        design();
    }
}
