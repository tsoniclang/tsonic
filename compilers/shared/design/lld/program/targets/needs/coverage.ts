/** [lld]
 * The evidence for a checked clone must be an explicit copy of its subject.
 * An implicit copy elsewhere in the same expression cannot discharge it.
 * When a result binding needs projection, check both ends of the same callable:
 * the declaration's provider paths and the exact binding of this application from
 * header specialization. A subtree or common path may expand to zero or many paths.
 * A binding that needs no projection must still be identical.
 * At a checked copy site compare the same mapped input and the Copy subject. Admit only a checked direct call or a projection through the loan without another acquisition. Retain all comparisons of failure and order for both.
 * The table that lets an application use the joined body. For each site of the joined body, by its
 * place in the source and the step there, and for each property record what the application does.
 * Properties: target and suppliers, modes, loans and origins, failure and its continuation, waiting,
 * executor, domain, run-time check, work and order of ends.
 * An equal property needs nothing. For an unequal one find the need of this site that carries exactly this
 * property, and then its answer: Native or Parameter with the supplier that the callers pass for this
 * application. An excluded site requires the checked exclusion. A need without a supplier covers nothing.
 * A constructed operation requires exactly one supplier at its own site, checked through all parts.
 * An end without work is supplied by an operation that does nothing. A whole value may
 * reduce to storage release. A range end can reduce only to physical work on that range,
 * never the release of the collection. The location, action site,
 * successors and any retained failure path still have to match. The converse is invalid.
 * `not reached` is allowed only if the closed body of the application has no such site. The reason is the
 * number or the choice that dropped it. Everywhere else a missing entry is a gap.
 * Keep the table as views on the sealed rows. A point maps by its original phase. A binding maps
 * by its declaration or, for a generated home, its original slot. Every reachable suspension or resumption of the application
 * needs a reachable phase of its own kind at the corresponding point of the written body.
 * The proof that a native finally can resume an unchanged continuation is independent of suspension.
 * A closed ordinary result omits its mixed task handoff. At that exact completed
 * edge compare the call followed by the handoff's ordinary completion, including
 * the work on its temporary. Require the non-task answer, matching continuation
 * and all original end comparisons. No failed call enters the handoff.
 * Skip entries reduced to installations on both sides. An installation
 * starts no end and cannot consume the next end in the same scope.
 * Compare cleanup for the same source point, outcome and continuation. Follow each entry to its
 * own start and its next entry. Compare lexical entry points, guards and the initial state of the
 * sampled flags. Compare the root of each surviving suffix, even when another start of the same
 * region has an identical end. Cleanup work maps by its source site, place and selectors. The verifier
 * publishes tails before their users. Compare tails first, keeping the possible correspondences for
 * each pair of steps. Follow success, both guard arms and their join. A guard disappears only if
 * both arms become the same tail. Skip installations in the end comparison.
 * A binary requirement keeps the declared call. At its own site a closed
 * member can instead have a verified binary operation or string join. Require
 * the same two inputs, operation and contract before accepting that answer.
 * A whole-place end can specialize to storage release on the same
 * binding. A suffix end needs the same bounds point and never maps to
 * release of the collection.
 * Every end, including an added home for a temporary, must have a corresponding end.
 * A failure retains its own pending mode, arrival and continuation.
 * No copy of the facts of a closed body is needed. Check the signature, declared places, operations
 * and endings in that order. Property numbers are 1 for correspondence, 2 for a mode, 3 for loans,
 * 4 for a target, 5 for failure and continuation, 6 for suspension, 7 for executor, 8 for domain,
 * 9 for a run-time check, 10 for a supplier and 11 for work or ordering of ends.
 * Return the first uncovered property with its site.
 */
import { design } from "../../../design.js";
import type { BindingRef } from "../../../core/bodies/structure.js";
import type { End } from "../control/cleanup.js";
import type { BodyId } from "../../../core/storage/key.js";
import type { ImplicitlyCopyable, uint32 } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";
import type { SelectedBody } from "../control/bodies.js";
import type { Selection } from "../publication/select.js";
import type { Requirements } from "./carry.js";
import type { Site } from "./need.js";

/** [lld] The source binding whose value, range, offer or storage ends. */
export function endBinding(work: End): BindingRef | null {
    design();
}

export class Gap implements ImplicitlyCopyable {
    readonly application: BodyId;
    readonly site: Site;
    readonly property: uint32;
    constructor(application: BodyId, site: Site, property: uint32) {
        design();
    }
}

/** [lld] Null if the joined body covers the application. */
export function uncovered(
    program: Program,
    selected: Selection,
    requirements: Requirements,
    joined: SelectedBody,
    application: BodyId,
): Gap | null {
    design();
}
