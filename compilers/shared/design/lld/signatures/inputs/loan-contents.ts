/** [lld]
 * A copied native handle names storage retained independently of that copy. Its stored arguments remain in the containment graph for escape, suspension, finish and thread checks. They do not give the copy a result loan. Keep pending deliveries and the stored values of owners and by-value aggregates in the loan layout.
 * Start the fixed point with each hidden type parameter whose value can carry
 * a loan and is held by the class, including a result pending delivery. Exposed
 * and absent arguments contribute nothing. Propagate held parameters through
 * aliases and visible fields just like other parameter uses.
 * Data and work: What a value of each class and alias can have inside: a loan, or values of its type parameters
 * Excludes: paths of fields
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { TypeBinder } from "../../names/declarations/symbol.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type OriginLayouts, type ResultMode } from "../../types/rows/origins.js";

export class CertainLoan implements ImplicitlyCopyable {
    readonly access: ResultMode;

    constructor(access: ResultMode) {
        design();
    }
}

export class ParameterUse implements ImplicitlyCopyable {
    readonly binder: TypeBinder;
    readonly applied: boolean;

    constructor(binder: TypeBinder, applied: boolean) {
        design();
    }
}

export class DeclaredUse implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly node: NodeId;

    constructor(owner: DeclarationId, node: NodeId) {
        design();
    }
}

export type Meeting = CertainLoan | ParameterUse | DeclaredUse;

export function meet(
    bindings: Bindings,
    layouts: OriginLayouts,
    node: NodeId,
    parts: mut<IdList<Node>>,
): Meeting | null {
    design();
}

export function fieldMode(bindings: Bindings, annotation: NodeId): ResultMode {
    design();
}

export function insideOf(bindings: Bindings, node: NodeId): NodeId | null {
    design();
}

export class Given implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly omitted: boolean;

    constructor(node: NodeId, omitted: boolean) {
        design();
    }
}

export function givenAt(
    syntax: Syntax,
    layouts: OriginLayouts,
    use: NodeId,
    binder: NodeId,
    slot: uint32,
): Given | null {
    design();
}

export function declareContents(bindings: Bindings, layouts: mut<OriginLayouts>, reports: mut<Reports>): boolean {
    design();
}
