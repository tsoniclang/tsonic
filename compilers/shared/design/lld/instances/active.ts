/** [lld]
 * If an earlier test restricts the place, retain the full closed answer independently.
 * Only the local answer controls the branch and the proof of its successors.
 * On replay, read only the recorded type tests by whole stamp and operation. Leave number terms open.
 * At an application, propagate constant scalar inputs through pure operations and
 * immutable transfers. Feed their comparisons into the same truth and choice walk
 * as a static boolean. A fault, overflow or unknown input supplies no answer. Keep
 * the deciding operation for its own checks. Never demand a call to decide an arm.
 * Owns: Walk the blocks of a template with the closed types: which operations can run
 * Excludes: Asking about a type, writing rows, joining paths
 * Follow the only inhabited edge of a closed constant test, otherwise both. Keep evaluation of the
 * subject, loans, moves and ends on all retained paths. A failure while observing the subject
 * precedes either branch.
 * At a retained call with observed operands capture their live members in the same place walk as
 * the enclosing test, before taking the inputs or invalidating a loan. At a join include every
 * feasible incoming arm. An unreachable occurrence contributes no request. Preserve the occurrence
 * across compaction. Do not select a callee here.
 */

import { design } from "../design.js";
import type { Arena } from "../base/identity/arena.js";
import type { Body } from "../core/bodies/body.js";
import { type Constant } from "../core/storage/constant.js";
import type { Ways } from "../core/bodies/ways.js";
import type { Reports } from "../diagnostics/reports.js";
import { type mut } from "../platform/core.js";
import { Kept } from "./retention/kept.js";
import { type Question } from "./question.js";

/**
 * [lld] At each decided Choose, record the answer on Kept and enter its own list, including for an empty
 * block. An undecided test keeps the fork. A restarted loop forgets the previous round's answers. Keep the existing
 * silence and unwrap decisions for protected regions. Dropping a dead answer does not drop its operand effects.
 * Only this walk decides reachability. A link or a source span cannot decide which branch ran.
 */
export function active<Q extends Question>(
    question: mut<Q>,
    body: Body,
    ways: Ways,
    constants: Arena<Constant>,
    reports: mut<Reports>,
): Kept | null {
    design();
}
