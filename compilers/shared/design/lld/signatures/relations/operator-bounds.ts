/** [lld]
 * Owns: selection for an ordered binary operator after its operands are known.
 * Use the same scalar primitive or public static family for a direct expression
 * and for a slot obligation. Consult both operand classes, once per declaration.
 * Check the inferred arguments through prove. Reject a cycle. Select a unique
 * supplier before checking its output, origins, cleanup and failure obligations.
 * Excludes: any list of arithmetic bounds, parameter store or second claim resolver.
 */

import type { TypeId } from "../../types/rows/type-rows.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { ImplicitlyCopyable, mut } from "../../platform/core.js";
import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { OperatorUse, type OperatorEvidence } from "../contracts/contracts.js";
import type { Headers } from "../contracts/completed.js";

// [lld] Project the two operand types and the required result through the
// [lld] interface substitution. Selection sees only the operands. A result
// [lld] check also requires a value unable to carry loans.
export class BinarySlot implements ImplicitlyCopyable {
    readonly use: OperatorUse;
    readonly result: TypeId;
    readonly method: DeclarationId;
    constructor(use: OperatorUse, result: TypeId, method: DeclarationId) {
        design();
    }
}

export function binarySlot(
    bindings: Bindings,
    headers: Headers,
    method: DeclarationId,
    signature: TypeId,
    site: NodeId,
): BinarySlot | null {
    design();
}

// [lld] Select by projected key and receiver. Check the complete signature,
// [lld] including returned access and origins, after finding one supplier.
export function accessSupplier(
    bindings: Bindings,
    headers: mut<Headers>,
    subject: TypeId,
    slot: AccessSlot,
    reports: mut<Reports>,
): DeclarationId | null {
    design();
}

export class AccessSlot implements ImplicitlyCopyable {
    readonly method: DeclarationId;
    readonly signature: TypeId;
    readonly site: NodeId;
    constructor(method: DeclarationId, signature: TypeId, site: NodeId) {
        design();
    }
}

export function independentResult(
    headers: Headers,
    type: TypeId,
    site: NodeId,
    bindings: Bindings,
    reports: mut<Reports>,
): boolean {
    design();
}

export function selectOperator(
    bindings: Bindings,
    headers: mut<Headers>,
    use: OperatorUse,
    reports: mut<Reports>,
): OperatorEvidence | null {
    design();
}
