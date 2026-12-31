import type { ExpressionId } from "../frame/expression.js";
import type { Binding } from "../../tree/binding.js";
import type { Point } from "@core/bodies/structure";
import type { TypeId } from "@types/rows/type-rows";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { IdList } from "@base/identity/list";
import type { Statement } from "../../tree/statement.js";
import type { Stored } from "../frame/address.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Use, Event } from "@program/targets/control/events";
/** [lld] Allocate a result for two native branches or a protected evaluation. Pair a returned base with its key. */
export function temporary(frame: mut<Frame>, keyed: boolean, name: Binding): Stored {
    design();
}
/** [lld] Save the delivered result, including its key, in this branch before leaving it. */
export function assign(frame: mut<Frame>, items: mut<IdList<Statement>>, result: Stored, value: Stored): void {
    design();
}
/** [lld] Check delivery and complete only the successful outcome. A call is protected at invocation and completed once its result is in the selected home. A wait completes before resumption. Hold any outstanding native expression before explicit work. */
export function delivery(frame: mut<Frame>, source: Source, event: Event, value: Stored): Stored {
    design();
}
/** [lld] Whether protectedOperation puts the operation into a block: replacement work, failure work or a rejection that is received. */
export function enclosed(frame: Frame, source: Source, event: Event): boolean {
    design();
}

/** [lld] Put the invocation of a consumed function value into a `try` whose `finally` ends the environment that a repeatable body leaves. A value from a consuming body has ended its captures already, and its own flag makes this end empty. */
export function consumed(frame: mut<Frame>, source: Source, type: TypeId, callee: ExpressionId, value: Stored): Stored {
    design();
}

/** [lld] Finish the open operation. Convert foreign rejections at the wait before its failure route. Apply replacement at this point even without direct failure. Supply the prepared invocation to EndRange, whose own failed-end route governs removed contents. Protect an ordinary operation with its direct failure. Its caller handles success at the selected observation or delivery. */
export function protectedOperation(
    frame: mut<Frame>,
    source: Source,
    event: Event,
    value: Stored,
    effect: boolean,
): Stored {
    design();
}

/** [lld] Read a native branch or operand result. Follow its selected field companion or returned key, otherwise use the expression itself. */
export function load(frame: mut<Frame>, value: Stored): ExpressionId {
    design();
}

/** [lld] Deliver an evaluated value at the supplied completion. Keep it and any key before explicit work. With an absent or silent point the native expression already suffices. */
export function completedValue(frame: mut<Frame>, source: Source, point: Point | null, value: Stored): Stored {
    design();
}

/** [lld] Materialize a tested operand or traversal source before its distinct handoff. The observation and the decision already own coincident points. A type test can have an acquisition even when its input has no decision. */
export function testInput(frame: mut<Frame>, source: Source, use: Use, value: Stored): Stored {
    design();
}

/** [lld] Read the two named decision outcomes in context. Return the only possible choice if the other is Impossible, otherwise null. */
export function knownDecision(frame: Frame, source: Source, point: Point | null): boolean | null {
    design();
}

/** [lld] For a tested use complete a distinct handoff installation before deciding. For a store use its point directly. Keep the test value across explicit changes and yes or no work, selecting by presence for coalescing. With silent paths keep the native conditional. This operation consumes yes and no only. The caller consumes completed upon normal rejoining. */
export function decision(
    frame: mut<Frame>,
    source: Source,
    test: Use | Point,
    result: Stored,
    presence: boolean,
): Stored {
    design();
}

/** [lld] Emit the required bound check at its selected reachable point using the supplied site. */
export function bounds(frame: mut<Frame>, source: Source, point: Point, base: ExpressionId | null): void {
    design();
}
