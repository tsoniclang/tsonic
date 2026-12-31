/** [lld]
 * Owns: The one answer to an explicit copy of a closed type: representation, instance of the hook, or a made body that
 *   is reserved once (part 26)
 * Excludes: The steps of the made body
 * On the true edge of a mixed test clone only admitted arms. If two admitted arms have different
 * clone implementations, use the ordinary union clone and its checked arm switch. Rejoin the result
 * using the narrowed type. The false edge demands no clone and receives no evidence.
 */

import { design } from "../../design.js";
import type { Span } from "../../source/span.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type TypedExpression } from "../../typing/rows/expressions.js";
import { type InstanceId, InstanceKey } from "../../core/storage/key.js";
import { Origin } from "../../core/storage/origin.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { type TypeId } from "../../types/rows/type-rows.js";

export class Clones {
    constructor() {
        design();
    }

    has(type: TypeId, converting: boolean): boolean {
        design();
    }

    record(this: mut<Clones>, type: TypeId, converting: boolean, target: InstanceId | null, node: NodeId): void {
        design();
    }

    at(type: TypeId, converting: boolean): InstanceId | null {
        design();
    }

    origin(position: uint32): Origin {
        design();
    }
}

export function requestedCopy(headers: Headers, row: TypedExpression): TypeId | null {
    design();
}

export function copyKey(
    bindings: Bindings,
    headers: Headers,
    type: TypeId,
    site: Span,
    reports: mut<Reports>,
): InstanceKey | null {
    design();
}
