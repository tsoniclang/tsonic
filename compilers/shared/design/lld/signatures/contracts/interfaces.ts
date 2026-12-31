/** [lld]
 * Data and work: Required and supplied member pairs, receiver convention, inputs and result after substitution
 * Excludes: overload selection at a call
 * A nonempty interface whose full inherited requirements are recognized slots admits an implicit
 * supplier. A named method, including a static one, requires a declared claim. Validate unused claims
 * too. Erase the initial this: void receiver on static requirements, retain result this and check
 * generic domains, modes, rights, origins, failure and cleanup after substitution. Index and deref
 * pairs must satisfy the existing read and exclusive access rules.
 * For an explicit binary claim require the operator family to be ready and
 * return the projected slot signature to the header driver. Do not compare
 * the method's own binder list with the interface's two operand types.
 * Pair the ordered checks on a requirement and its supplier after projecting
 * the enclosing types and pairing the method binders. Compare selected
 * declarations, receivers, generic arguments and ordered typed operands by
 * the existing term comparison. Preserve the order of checks even though
 * ordinary proof conjuncts can commute. Neither evaluate nor infer implication.
 * Apply the same comparison to inherited and overriding requirements.
 */

import { design } from "../../design.js";
import { type borrow, type mut, type owned, type uint32, type ImplicitlyCopyable } from "../../platform/core.js";
import { type Declarations, MemberEvidence } from "../types/publication.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { ValueRequirements } from "../../types/relations/requirements.js";
import type { Syntax } from "../../syntax/tree/tree.js";

import type { Types } from "../../types/formation/formation.js";
import type { SignatureFormation } from "../types/annotations.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { type Contract } from "./contracts.js";

// [lld] Check the full inherited requirement set. Empty is nominal.
export function slotsOnly(bindings: Bindings, owner: DeclarationId): boolean {
    design();
}

// [lld] Once the signature uniquely selects a generic implementation, check
// its domain in the relation pass under the claim's enclosing substitution.
// Input equality determines the candidate independently of bounds.
export class MethodPair implements ImplicitlyCopyable {
    readonly head: NodeId;
    readonly required: DeclarationId;
    readonly candidate: DeclarationId;
    constructor(head: NodeId, required: DeclarationId, candidate: DeclarationId) {
        design();
    }
}

export class Conformance {
    evidence: MemberEvidence;

    constructor() {
        design();
    }

    answered(head: NodeId, required: DeclarationId): boolean {
        design();
    }

    finished(): borrow<MemberEvidence> {
        design();
    }

    refuse(
        this: mut<Conformance>,
        head: NodeId,
        required: DeclarationId,
        finding: owned<Finding>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    implement(
        this: mut<Conformance>,
        head: NodeId,
        required: DeclarationId,
        candidate: DeclarationId,
        generic: boolean,
    ): void {
        design();
    }

    count(): uint32 {
        design();
    }

    pair(index: uint32): MethodPair {
        design();
    }

    checkDomains(
        this: mut<Conformance>,
        syntax: Syntax,
        types: mut<Types>,
        values: ValueRequirements,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    domains(syntax: Syntax, types: mut<Types>, values: ValueRequirements, reports: mut<Reports>): boolean {
        design();
    }
}

export class Witnesses {
    constructor(bindings: Bindings, results: mut<Conformance>) {
        design();
    }

    member(
        this: mut<Witnesses>,
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        contract: Contract,
        required: DeclarationId,
        reports: mut<Reports>,
    ): boolean | DeclarationId | TypeId {
        design();
    }
}

export function checkSuppliers(
    bindings: Bindings,
    evidence: MemberEvidence,
    rows: Declarations,
    reports: mut<Reports>,
): boolean {
    design();
}
