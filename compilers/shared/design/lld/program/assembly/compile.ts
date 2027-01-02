/** [lld]
 * Index each class hook by its declaration and publish the same method and executor proof
 * used for a declared interface implementation. A missing executor proof remains unknown.
 * Publish the first declaration of the checked clone family once per class, alongside the drop hook. Use the same family as copyKey, even if no open body asks for a clone. Do not request an instance.
 * For each checked lexical winner retain the entire scalar substitution,
 * the applied owner, type arguments, signature and declaration proof.
 * This publication never schedules the body of an unused winner.
 * Intern the declared interface application of each checked implementation before sealing
 * the type table. This records the claim in the receiver's binders without demanding an instance.
 * Keep the declaration name of every proved overload winner, including
 * members used only by an open operation.
 * Publish written binder names by variable identity and generic union
 * alias spellings independently of layout demand. Record a generic
 * routine's binder once at its definition site. Publish the open self
 * and all declared methods of each checked interface in declaration order.
 * Keep their ids, spelling, receiver access and uninstantiated signature.
 * This includes forwarded bounds even without a single call. Never use a
 * closed witness to infer an absent member or create a layout for a bound.
 * After publishing sites and finishing evaluation, keep only the closed calculation
 * answers with the type rows. No queued request or native-unit span goes to a target.
 * Walk the resolved named imports in source order. Map each local spelling to the definition of every selected family member and module constant, and to the declared type name or closed alias target. Skip namespace and non-program sources. Do not follow exports a second time.
 * Apply the same omittedAlias rule as the binder before publishing any alias spelling.
 * Publish nonparametric aliases of closed classes, interface applications and structural types from program modules once per declaration, with visibility from the binder. Keep them separate from library exports. Do not select any new body or layout for a name.
 * Close the proofs of native bounds and checked captures after layout construction and before handing off the program.
 * After evaluation discard all provisional proofs. Own a fresh symbolic Demand alongside the closed
 * Demand through Bodies.finish. Never publish the demands or use either to interpret the other's ids.
 * Publish member effects for the winners of each checked scalar call.
 * Index by lexical call and open signature, retaining unused winners.
 * Owns: Sequence the stages, check every selected body and publish reachable instances
 * Excludes: Admission
 * Publish the name of every declaration printed by a closed type, including
 * the callee of a static calculation even when evaluation erased the call.
 * A closed refinement names its selected predicate even if every call
 * made while checking the alias was open.
 * Publish the names of each retained static contract and member even if
 * there is no interface value and hence no runtime layout for the bound.
 * Publish source origins only for files represented by program sites.
 * Comparison files and type-only language modules can name declarations
 * without making their source positions part of the emitted program.
 */

import type { InspectedHeaders } from "../../signatures/types/publication.js";
import type { Sources } from "../templates/sources.js";
import type { Types } from "../../types/formation/formation.js";
import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import { type Roots } from "../applications/entries.js";
import { Assembly } from "../rows/program.js";

export class Evidence {
    headers: InspectedHeaders;
    sources: Sources | null;
    types: Types | null;
    constructor() {
        design();
    }
}

/** [lld]
 * Allocate one BodyStamps before building any body. Lend it to Bodies for
 * all compilation rounds, generated bodies, proofs and nested evaluations.
 * After checking, prepare the anonymous layouts for overlapping structural
 * records while new type rows may still be interned. A layout never changes
 * a checked source type or a verified substitution.
 * After validation move the advanced counter beside the immutable Program
 * into Assembly. Inspection sources keep no reference to the counter.
 */
export function compile(
    bindings: mut<Bindings>,
    roots: Roots,
    reports: mut<Reports>,
    evidence: mut<Evidence>,
): Assembly | null {
    design();
}
