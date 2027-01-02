/** [lld]
 * A use of a separate field other than pure selection observes the field, as does a projection through it.
 * Moving an owned optional field with release work takes the field itself, including a move of all arms.
 * Owns: The observation of a place and the consumption of a value at its use.
 * When saving a loan, reborrow a changing source. Convert to the saved form at the selected observation.
 * Reserve a lent arm's saved owner outside its choice even when its native end needs no guard.
 * Use.sourceUnchanged lets a final MoveValue supply a call read without taking the source out of an earlier loan.
 * At a permitted initializer consume all observation events but retain the place instead of making its implicit copy. Honor explicit copies and later deliveries.
 * A copy of an open parameter requires the trait of its selected Rust operation. A move or loan imposes no bound.
 * Record an observation of a separate field before completion. A receiver with an observed intermediate part needs its storage.
 * For CopyValue through a loan, the base still owns the referent even without a separate location. A saved non-bitwise value must acquire a copy.
 * A read save for a whole union retains the shared address. An owned save retains its own value.
 * Keep the selected home. A deferred address is formed at activation. A growth plan represents the
 * write itself. A captured list view is formed inside its future so the owner and a loan of it never move together.
 * Excludes: The selection of the place itself.
 * A loan of a fresh temporary can be immediate but Rust may need to consume its storage explicitly.
 * Use its shared whole backing for that storage. Bind before borrowing and consume it at its selected end.
 * Do not create a second owner for an existing read, a conversion or an already saved input.
 * A fresh expression can itself name its whole backing. Distinguish it from a read of an existing owner.
 * A fixed slice copied into owned storage uses to_owned. A varying parameter uses the common copy operation of all selected members.
 */

import { design } from "../../../design.js";
import type { Start } from "@core/bodies/expressions";
import { Point } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] At observe choose a copy, move, loan or pure selection. Read a message through its error for an immediate read. For storage, select to_owned while the error is live. Keep an owned save intact until delivery. Mark the snapshot home as a value even when delivery needs a loan. For a direct mutable read without a place use wholeBacking to mark an owned root mutable. The last use of a reader does not consume its backing storage. Respect the receiving mode of an unsaved copy and retain any saved observation before addressing it. */
export function observe(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Separate a lend at its activation from a copy or move at its observation. Never run the observation event again when selecting the native home. */
/** [lld] Observe, convert, save and hand off one evaluated use, each at its own event. With an owner the caller continues that event itself. When handing a saved operand to its native consumer, its existing save supplies the installation. Execute the selected replacement with its guard snapshot and completion even when the delivery needs no second store. */
export function finishUse(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    child: ExpressionId | null,
    owner: Point | null,
): ExpressionId | null {
    design();
}

/** [lld] Match only a disposal Choice at this use's exact handoff.
 * Register its saved binding even when all supplied ends are native. The handoff consumes it before the next statement. */
export function startValue(
    frame: mut<Frame>,
    page: Source,
    node: Start<Use>,
    child: ExpressionId | null,
): ExpressionId | null {
    design();
}
