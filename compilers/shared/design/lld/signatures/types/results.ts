/** [lld]
 * Owns: which results can be inferred, why others must be written, the inferred callable type
 * Excludes: checking a body, completing a header
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { Routine } from "../../syntax/nodes/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { CallableOrigins } from "../inputs/origins.js";

export class ReturnSource implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly node: NodeId;

    constructor(type: TypeId, node: NodeId) {
        design();
    }
}

export function circularResult(
    bindings: Bindings,
    id: DeclarationId,
    sites: List<Span>,
    reports: mut<Reports>,
): boolean {
    design();
}

export function demandResult(bindings: Bindings, id: DeclarationId, reason: string, reports: mut<Reports>): boolean {
    design();
}

export function inferable(bindings: Bindings, id: DeclarationId, data: Routine, reports: mut<Reports>): boolean {
    design();
}

export function inferred(syntax: Syntax, definition: NodeId): boolean {
    design();
}

export function outcome(syntax: Syntax, signature: NodeId, result: TypeId, types: mut<Types>): TypeId {
    design();
}

export function inferredSignature(
    bindings: Bindings,
    origins: CallableOrigins,
    types: mut<Types>,
    reports: mut<Reports>,
): TypeId | null {
    design();
}
