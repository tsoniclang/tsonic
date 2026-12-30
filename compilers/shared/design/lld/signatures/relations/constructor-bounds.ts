/** [lld]
 * Compare arity before domain inclusion. For different arities report the
 * two counts at the argument with the required binder. A supplier whose
 * parameter has the wrong kind fails against the same required binder.
 * An ordinary constructor entry requires a value at the written argument, even for
 * an unconstrained entry. Constructor, condition and static entries keep their own domains.
 * Distinguish an unsatisfied entry bound from an incompatible entry
 * kind or result promise. Relate the restriction that ruled out a tuple.
 * Normalize an argument when a written application demands evidence for it.
 * Preserve the lexical scope of that use through reduction. An unresolved
 * application remains open, including at an unselected alias result.
 * Owns: proof of a constructor domain and of the result promised for every input.
 * Compare the domain of a generic method with the required domain
 * using the same constructor admission as a call. In a constructor
 * position the requirement supplies an arbitrary constructor to the
 * implementation. Each nested input reverses the direction again.
 * Report a failed method comparison at the two method names. A probe
 * returns the failed premise without publishing a call diagnostic.
 * Introduce fresh variables of all entry kinds at once. Fix outer parameters.
 * For each tuple admitted by the expected domain, prove the supplier accepts
 * the tuple, reversing direction again for nested constructor parameters. Then
 * prove the promised predicate of the applied result. Instantiate only at that
 * head. Do not use the conclusion to establish a premise. Different tuples may
 * prove different alternatives. For a constructor static call require the same
 * declaration, specialization, signature and obligations for every tuple. Record
 * the obligation only for such calls and propagate through forwarding uses.
 * For both written and inferred arguments, project each predicate through
 * the enclosing and local substitutions, reduce its equations in the scope
 * of this use, then ask the ordinary proof. Retain the first unproved
 * predicate with its declaration site. A directly required thread capability
 * fails SEND01. Other unmet predicates fail BOUND01. A probe reports neither.
 * A failed projection or reduction already has a finding.
 * Excludes: syntax recognition, sampling a finite subset or guessing an inverse
 * Use the same missing-bound proof for written applications and for closed direct inputs of an observed call. The caller owns the diagnostic at the use.
 */

import type { Assumption } from "../../types/formation/bounds.js";
import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type TypeId, Variable } from "../../types/rows/type-rows.js";
import type { MethodPair } from "../contracts/interfaces.js";
import type { Filled } from "../contracts/applications.js";
import type { Types } from "../../types/formation/formation.js";
import type { Span } from "../../source/span.js";
import type { Question } from "./conditions.js";
import type { Headers } from "../contracts/completed.js";
import { Application, ConstructorUse } from "../inputs/kinds.js";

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

// [lld] Use the enclosing and local actuals of the written application
// [lld] when projecting the promised result on the arbitrary tuple.
export function takesAll(
    bindings: Bindings,
    headers: mut<Headers>,
    use: Filled,
    site: NodeId,
    reports: mut<Reports>,
): boolean {
    design();
}

// [lld] Use the projected claim and the original formal entries. Bind the
// [lld] static member only if the result head fixes a concrete supplier. Never
// [lld] turn a proof about each possible entry into a single supplier for them all.
export function uniformSupplier(
    bindings: Bindings,
    headers: mut<Headers>,
    parameter: Variable,
    request: Question,
    reports: mut<Reports>,
): NodeId | null {
    design();
}

export function arbitraryApplication(types: mut<Types>, formal: TypeId): TypeId {
    design();
}

// [lld] No input, result or nested constructor in the static signature can
// [lld] depend on the missing entries of a constructor-wide call.
export function independent(
    types: Types,
    formal: TypeId,
    signature: TypeId,
    site: Span,
    reports: mut<Reports>,
): boolean {
    design();
}

export function missingBound(
    bindings: Bindings,
    headers: mut<Headers>,
    filled: Filled,
    site: NodeId,
    reports: mut<Reports>,
): Assumption | null {
    design();
}

// [lld] Check one completed argument of a written application or a call.
// [lld] Report at its origin. False stops the traversal.
export function checkArgument(
    bindings: Bindings,
    headers: mut<Headers>,
    filled: Filled,
    site: NodeId,
    reports: mut<Reports>,
): boolean {
    design();
}

// [lld] A rejected argument cannot supply premises for the remaining positions.
// [lld] Continue checking independent applications after the failed one.
// [lld] Check a written application once after completing its omitted arguments.
// [lld] Use the actual argument site, or the application for an omitted argument.
export function checkApplications(
    bindings: Bindings,
    headers: mut<Headers>,
    applications: List<Application | ConstructorUse>,
    reports: mut<Reports>,
): boolean {
    design();
}
