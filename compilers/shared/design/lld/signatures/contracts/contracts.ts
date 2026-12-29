/** [lld]
 * Data and work: Claims, groups and bound entailment
 * For an operator claim on a class, take the class with its own parameters as the left type.
 * Check the operator for the full declared domain, including unused claims. A claim promises
 * the selected slot and contributes no declaration to either operand family. Require a result
 * type with no loan paths in every application, including generic forwarding. Keep exact
 * read modes, result rights and origins. Reject an unsupported claim at its declaration.
 * Excludes: implicit structural opt-in
 */

import type { OperatorBound } from "../../types/formation/bounds.js";
import type { NumericOperator } from "../../syntax/tokens/operators.js";
import type { TypeRange } from "../../types/rows/type-rows.js";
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
    readonly actuals: TypeRange;

    constructor(result: TypeId, method: DeclarationId | null, actuals: TypeRange) {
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
export function operatorEvidence(
    bindings: Bindings,
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    operator: NumericOperator,
    left: TypeId,
    right: TypeId,
    site: Span,
    reports: mut<Reports>,
): OperatorEvidence | null {
    design();
}

export function missingOperator(
    bindings: Bindings,
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    variable: TypeId,
    actual: TypeId,
    enclosing: Environment | null,
    scope: Environment | null,
    site: Span,
    reports: mut<Reports>,
): NodeId | null {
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

    checkOperators(
        bindings: Bindings,
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        reports: mut<Reports>,
    ): boolean {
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
