/** [lld]
 * Data and work: Claims, groups and bound entailment
 * For an operator claim on a class, take the class with its own parameters as the left type.
 * Check the operator for the full declared domain, including unused claims. A claim promises
 * the selected slot and contributes no declaration to either operand family. Require a result
 * type with no loan paths in every application, including generic forwarding. Keep exact
 * read modes, result rights and origins. Reject an unsupported claim at its declaration.
 * Retain the inferred environment for each matching generic static method. Only a candidate
 * whose inferred arguments meet the declared constraints can prove a claim. Completed headers
 * check applicability before choosing a unique operation. The result never breaks a tie.
 * Excludes: implicit structural opt-in
 */

import type { OperatorBound } from "../../types/formation/bounds.js";
import type { NumericOperator } from "../../syntax/tokens/operators.js";
import type { List } from "../../platform/list.js";
import { design } from "../../design.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type TypeId, type TypeList } from "../../types/rows/type-rows.js";
import { IdList } from "../../base/identity/list.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { type NodeId, type Node } from "../../syntax/nodes/node.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { type Environment } from "../../types/rows/environments.js";
import type { Types } from "../../types/formation/formation.js";
import { type Substitutions } from "../../types/relations/substitution.js";
import type { SignatureFormation } from "../types/annotations.js";

export class OperatorEvidence implements ImplicitlyCopyable {
    readonly result: TypeId;
    readonly method: DeclarationId | null;
    readonly scope: Environment | null;

    constructor(result: TypeId, method: DeclarationId | null, scope: Environment | null) {
        design();
    }
}

export class Contract implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly head: NodeId;
    readonly receiver: TypeId;
    readonly environment: Environment;

    constructor(site: NodeId, head: NodeId, receiver: TypeId, environment: Environment) {
        design();
    }
}

class ClaimGroup {
    constructor(first: uint32) {
        design();
    }

    count(): uint32 {
        design();
    }

    position(slot: uint32): uint32 {
        design();
    }

    append(this: mut<ClaimGroup>, position: uint32, limit: uint32): void {
        design();
    }
}

export function requiredOperator(
    types: Types,
    left: TypeId,
    operator: NumericOperator,
    right: TypeId,
): OperatorBound | null {
    design();
}

// Look up the two operand families once for each ordered pair. The expected result
// never breaks a tie. A requirement can supply evidence only for an open parameter.
export function operatorCandidates(
    bindings: Bindings,
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    operator: NumericOperator,
    left: TypeId,
    right: TypeId,
    site: Span,
    reports: mut<Reports>,
): List<OperatorEvidence> {
    design();
}

export function projectOperator(
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    bound: OperatorBound,
    actual: TypeId,
    enclosing: Environment | null,
    scope: Environment | null,
    site: Span,
    reports: mut<Reports>,
): OperatorBound | null {
    design();
}

export class Contracts {
    constructor() {
        design();
    }

    atHead(head: NodeId): Contract {
        design();
    }

    groupCount(): uint32 {
        design();
    }

    group(index: owned<uint32>): borrow<ClaimGroup> {
        design();
    }

    inGroup(group: ClaimGroup, slot: uint32): Contract {
        design();
    }

    groupIndex(type: TypeId): uint32 | null {
        design();
    }

    operatorClaim(index: uint32): OperatorBound | null {
        design();
    }

    collect(
        this: mut<Contracts>,
        bindings: Bindings,
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        index: uint32,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}

export class Offered {
    types: TypeList;
    sites: IdList<Node>;

    constructor() {
        design();
    }

    add(this: mut<Offered>, type: TypeId, site: NodeId): void {
        design();
    }
}

export class ClaimSearch {
    constructor(
        types: mut<Types>,
        substitutions: mut<Substitutions>,
        claims: Contracts,
        reports: mut<Reports>,
        site: Span,
    ) {
        design();
    }

    find(
        this: mut<ClaimSearch>,
        receiver: TypeId,
        actual: TypeId,
        required: Contract,
        enclosing: Environment | null,
        context: Environment | null,
    ): NodeId | null {
        design();
    }

    matching(
        this: mut<ClaimSearch>,
        receiver: TypeId,
        actual: TypeId,
        owner: DeclarationId,
        argumentsList: TypeList,
        patterns: boolean,
    ): NodeId | null {
        design();
    }

    offered(this: mut<ClaimSearch>, receiver: TypeId, actual: TypeId, owner: DeclarationId): Offered {
        design();
    }

    acceptsRestrictions(
        this: mut<ClaimSearch>,
        required: TypeId,
        candidate: TypeId,
        parent: Environment,
        rename: Environment,
    ): boolean {
        design();
    }
}
