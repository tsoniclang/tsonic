/** [lld]
 * Preserve the declaration site of failed obligations. For a single
 * structural, capability or equality bound relate the parameter declaration.
 * For explicit defaults, nested entry restrictions, individual conjuncts
 * and interface claims point to the relevant written bound.
 * Owns: satisfaction, the only proof entry for a normalized subject and predicate.
 * Start with TypeBounds.conditions(subject). Consult declarations and structural
 * derivations as needed. Equality matches whole types, claim uses the checked
 * implementation, fields use public access, capabilities use their existing laws.
 * Project equal operands through proved equality without altering type identity.
 * Conditions stored under P can discharge a request for P but imply no members.
 * Combine conjunctions consistently. For alternatives inherit only common rights.
 * For a goal disjunction one proven alternative suffices. A demanded binding or supplier must
 * agree across possible successes. Wait when a remaining choice can change it.
 * Check well-formedness of all arms. Invalid work never selects a false branch.
 * Charge an explicit work list by subject, condition, scope and requested projection.
 * Track active keys, reject circular justification and cache completed proofs only
 * within their premises. A blocked circular path cannot be reused after its
 * active premise completes. Inherit lexical equality from the use site unless
 * a more specific proof scope is supplied. Propagate the first blocked dependency to the caller.
 * Excludes: template selection by result, changing a declaration or a global search
 * Prove existence and demand a specific supplier through one work list. A supplier includes its
 * ordered specialization. A proof of a predicate alone need not name a method. An unresolved claim is
 * not evidence of impossibility on an open input. Preserve use sites when reusing a result. At
 * BOUND01 for V extends X where X has value kind, explain that a type parameter after extends asks
 * for the same type.
 * Prove a goal from a stated alternative by proving that goal under every arm of the statement
 * separately. A goal can pick a different proof under each arm. The proof is independent of predicate
 * identity and source order. Preserve order only for findings. A | B entails B | A and A | B | C, but
 * does not entail A or B | C. int32 | float64 entails float64 | int32 | string, but fails int32 |
 * string.
 * Split one stated alternative at a time. Other facts remain usable as wholes. With A | B and C | D,
 * prove (B | A) & (D | C) one conjunct at a time. Refuse a demand for (A & C) | (A & D) | (B & C) |
 * (B & D) requiring a Cartesian product. Lack of such a proof does not prove the negation. Refuse an
 * unproved obligation or defer an open test.
 * This file dispatches, combines answers, tracks dependencies and caches results. Delegate equality
 * and apartness to types/relations/matching, claim records and conformance to contracts/interfaces,
 * unique projections to outputs, public fields to shape-bounds, transfer and plain laws to
 * types/relations/relations, capability classification to types/capabilities, thread laws to
 * types/threads and slot selection to operator-bounds. Re-enter through the same work list for nested
 * obligations. No leaf owns a second solver. With only computed requirements
 * a structural proof demands each slot. Put candidate prerequisites on this
 * same work list. Check its result only after exactly one supplier remains.
 * Candidate obligations belong only to the selected proof. Validate the
 * projected binary slot of a written claim on that same work list. The
 * claim records a method for dependencies, never an extra candidate or
 * a substitute for closing the method arguments on a concrete use.
 */

import { design } from "../../design.js";
import type { Span } from "../../source/span.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { ImplicitlyCopyable, mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Subject } from "../../types/formation/bounds.js";
import type { TypeId, TypeRange } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";

import type { Filled } from "../contracts/applications.js";
import type { BinarySlot } from "./operator-bounds.js";
import type { MethodPair } from "../contracts/interfaces.js";

// [lld] Project the enclosing and local substitutions before asking for each
// declared predicate. The same entry serves written applications and calls.
// Return the first unproved declaration site. Invalid work already has a finding.
export function missingBound(
    bindings: Bindings,
    headers: mut<Headers>,
    filled: Filled,
    site: NodeId,
    reports: mut<Reports>,
): NodeId | null {
    design();
}

// [lld] Entail the implementation's domain from the interface's promises.
// Keep the class substitution and the method renaming distinct.
// Compare both methods at one arbitrary tuple distinct from either
// declaration's written formals. Project the requirement through the claim
// before renaming its method parameters. Assume those premises in a child of
// the implementing class. Never import the candidate's assumptions, including
// its reverse equalities. Entail each candidate demand in that sealed child.
export function admitsMethod(
    bindings: Bindings,
    headers: mut<Headers>,
    pair: MethodPair,
    reports: mut<Reports>,
): boolean {
    design();
}

// [lld] The result promise is a premise only of the applied head. Substitute
// [lld] all missing entries together. Candidate discovery reads the same premise.
export function appliedPromise(headers: mut<Headers>, type: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
    design();
}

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
    request: Question | BinarySlot,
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
