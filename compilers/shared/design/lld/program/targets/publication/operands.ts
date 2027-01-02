/** [lld]
 * An explicit clone reads its sole operand. Its signature slot names the subject and supplies no formal parameter list.
 * The published use of one child: access, mode, points, home, backing and activation. Each answer has one owner. The
 * access comes from the verified transfer, the mode of a call input from the called signature, and the home from
 * saving.ts. This file combines them and adds the order between operands.
 * An immediate consumer may receive a freshly computed operand even if the verifier introduced a place for its address. Choose a save when the operand must survive a later saved child or a deferred use.
 */

import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Child } from "../../../core/bodies/links.js";
import type { BindingRef, Point } from "../../../core/bodies/structure.js";
import type { mut, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { PassingMode } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import type { InputHome, Invocation } from "../control/bodies.js";
import type { ItemDelivery, Use } from "../control/events.js";
import type { Observations } from "./observations.js";

/** [lld]
 * Before publication require a supplier for every binding that an end or an installation uses. Entry inputs are
 * suppliers, and so is each use that names the binding as its home. An index that reads its unchanged variable has
 * that variable as its home and needs none. Report the first binding without one.
 */
export function missingSupply(view: Observations, inputs: List<InputHome>): BindingRef | null {
    design();
}

/** [lld]
 * The home of the old value of an update. Null unless it lives in a frame across a pause. The update holds its place for
 * change from the read of the old value to the write, and the checker refuses a right side that changes the place
 * (ACCESS03). So the computation can read the place itself.
 */
export function heldUpdate(view: Observations, saved: BindingRef | null): BindingRef | null {
    design();
}

/** [lld]
 * At the recorded delivery bind the verified item access separately from the source use. Prove stability over the whole
 * traversal, including back edges, writes through aliases, selected calls, ends and suspension. Advancing a separate
 * cursor is not a write to the collection. Withhold the permission on uncertainty. Reject missing item evidence.
 */
export function itemDelivery(view: Observations, deliver: Point): ItemDelivery {
    design();
}

/** [lld]
 * Combine the answers for one child.
 *
 * The observation is the point at which the value is complete. For a discarded result with a home it is the point that
 * fills the home, because its end can come before a later observation. Discarded are the operand of Evaluate and each
 * effect of a Prefix. The result of a Prefix inherits the role of its parent.
 *
 * Support lists each backing of the value with its rights at this use. A base that is only selected and waits in a home
 * with a loan has the rights of that home. `last` needs every backing at its last reached use, including later rounds of a
 * loop, cleanup and resumption. A moved place without a supporting loan is at its last use.
 *
 * A lent receiver or argument is activated with the call, after a later argument, or together with others, as
 * jointActivation proves. Every other use is immediate.
 *
 * A lent literal needs lasting backing when any loan of it leaves this step.
 */
export function useOf(view: Observations, child: Child): Use {
    design();
}

/** [lld]
 * The same use as an operand with later siblings. A later operand that is saved becomes a statement of its own. An
 * earlier operand that is copied or moved and can call or fail then has to finish before it, so it gets the temporary
 * that holds its result. Null if no verified temporary exists: publication stops. `formal` is the mode of the called
 * signature and decides how the callee takes the value, also for a constant, which no verified use describes.
 */
export function orderedUse(view: Observations, child: Child, later: boolean, formal: PassingMode | null): Use | null {
    design();
}

/** [lld]
 * A subsequent strict operand may materialize a value before its outer
 * result. Include every nested observation saved by the ordinary use
 * decision. A further save required solely by ordering already has such
 * a witness. Cache answers by occurrence in this body, starting with a
 * zero vector. Keep the operands inside conditional arms.
 */
export function savesWithin(view: Observations, known: mut<Uint32Vector>, use: Use): boolean {
    design();
}

/** [lld]
 * How the called signature takes an input. The position counts the receiver of the call, if it has one. A receiver
 * that the signature does not declare has no answer. Null also for a machine operation, whose signature states only
 * the type of its result. For a declared invocation use the receiver mode of the declaration or
 * interface requirement. Its function type counts ordinary inputs only.
 */
export function formalMode(
    program: Program,
    call: Invocation,
    position: uint32,
    received: boolean,
): PassingMode | null {
    design();
}

/** [lld]
 * Visit strict inputs from last to first, giving orderedUse
 * the saves within all later inputs. Preserve source order in the result.
 * Return null when an earlier effect requires unavailable storage.
 */
export function strictOperands(
    view: Observations,
    known: mut<Uint32Vector>,
    children: List<Child>,
    call: Invocation | null,
    offset: uint32,
): List<Use> | null {
    design();
}
