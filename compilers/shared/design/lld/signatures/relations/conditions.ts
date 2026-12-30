/** [lld]
 * Owns: satisfaction, the only proof entry for a normalized subject and predicate.
 * Start with TypeBounds.conditions(subject). Consult declarations and structural
 * derivations as needed. Equality matches whole types, claim uses the checked
 * implementation, fields use public access, capabilities use their existing laws.
 * Project equal operands through proved equality without altering type identity.
 * Conditions stored under P can discharge a request for P but imply no members.
 * Combine conjunctions consistently. For alternatives inherit only common rights.
 * A proof in one arm suffices for existence. A demanded binding or supplier must
 * agree across possible successes. Wait when a remaining choice can change it.
 * Check well-formedness of all arms. Invalid work never selects a false branch.
 * Charge an explicit work list by subject, condition, scope and requested projection.
 * Track active keys, reject circular justification and cache completed proofs only
 * within their premises. Propagate the first blocked dependency to the caller.
 * Excludes: template selection by result, changing a declaration or a global search
 * Prove existence and demand a specific supplier through one work list. A supplier includes its
 * ordered specialization. A proof of a predicate alone need not name a method. An unresolved claim is
 * not evidence of impossibility on an open input. Preserve use sites when reusing a result. At
 * BOUND01 for V extends X where X has value kind, explain that a type parameter after extends asks
 * for the same type.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { ImplicitlyCopyable, mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Subject } from "../../types/formation/bounds.js";
import type { TypeId, TypeRange } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";

export class Question implements ImplicitlyCopyable {
    readonly subject: Subject;
    readonly predicate: TypeId;
    readonly captures: TypeRange;
    readonly site: NodeId;

    constructor(subject: Subject, predicate: TypeId, captures: TypeRange, site: NodeId) {
        design();
    }
}

export class Proven implements ImplicitlyCopyable {
    readonly bindings: TypeRange;
    readonly supplier: NodeId | null;
    readonly specialization: TypeRange;

    constructor(bindings: TypeRange, supplier: NodeId | null, specialization: TypeRange) {
        design();
    }
}

export class Impossible implements ImplicitlyCopyable {}

export class Undecided implements ImplicitlyCopyable {
    readonly dependency: TypeId;

    constructor(dependency: TypeId) {
        design();
    }
}

export class Invalid implements ImplicitlyCopyable {}

export type Answer = Proven | Impossible | Undecided | Invalid;

// [lld] Use this at a demand for a specific member. The same proof also
// checks all cases for a common usable signature. No tie break by output.
export function supplier(
    bindings: Bindings,
    headers: mut<Headers>,
    request: Question,
    member: NodeId,
    reports: mut<Reports>,
): Answer {
    design();
}

// [lld] Invalid has a finding at this use. Undecided is legal only with a free input
// or pending prerequisite. An unproved universal promise fails at its declaration.
export function prove(bindings: Bindings, headers: mut<Headers>, request: Question, reports: mut<Reports>): Answer {
    design();
}
