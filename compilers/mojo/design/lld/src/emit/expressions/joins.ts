/** [lld] Match the supplying record through a conversion to the optional. A cast of null has no record. The installed value keeps its actual conversion. */
/** [lld] An owned result with a retained read uses the declared result origin for the join place and every nonempty installation. None supplies no loan. */
/** [lld] A conditional supplying an optional interface from a single actual input uses the positions of that input, including when it is read. */
/** [lld] Before either arm writes an owned record or optional record, bind each loan slot to the join of that slot on the supplying inputs. Ignore absence. No branch expression may run to choose this type. */
/** [lld] Use the exact signature origin for the local that joins alternatives of a returned read. Apply the same result projection on each branch as on a direct return. */
/** [lld] The join uses the standard storage form, so a borrowed text selects a descriptor on either branch, including a suspended branch. Do not extract an address from a span. */
import type { Variable } from "../../tree/statement.js";
/** [lld] The selected order supplies the waits of a branch. */
/** [lld]
 * Owns: The variable of a choice, its common mode and the value of each arm.
 * Excludes: The test of a choice and the order of its events.
 */

import type { Id } from "@base/identity/id";
import type { Type } from "../../tree/type.js";
import { design } from "../../../design.js";
import type { BindingRef, ExpressionRef, StatementRef } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import type { Coalesce } from "@core/bodies/expressions";
import type { Block } from "../../tree/block.js";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Reading } from "../frame/source.js";

/** [lld] The mode that both arms can give. A place that can change and one that is only read join as a read. */
export function joinAccess(yes: Use, no: Use): PassingMode {
    design();
}

/** [lld] Declare the variable of the choice in the type of the whole expression and the common mode. For a tagged read convert the arm to the destination carrier first, then bind every arm of that carrier to the exact joined type of the local. For an owned record, prefer the saved native type. If a call produces the record, use the joined read origin of its retained inputs for both the present and the empty arm. A choice without a value has none. A named owned result of an open parameter moves on its next consuming use, including a coalescing result. Where an arm waits, it is a Keep at the start of the step, because Mojo cannot see that every way into the rest has filled it. */
export function joinPlace(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    access: PassingMode,
    owners: Id<Type> | null,
): ExpressionId | null {
    design();
}

/** [lld] Whether a branch of this expression or switch waits, so that the step comes back into it. */
export function pauses(frame: Frame, id: ExpressionRef | StatementRef): boolean {
    design();
}

/** [lld] The variable of one choice, its expression and the common mode of its arms. */
export class Join {
    readonly target: ExpressionId | null;
    /** [lld] Whether the target is a Keep. */
    readonly kept: boolean;
    readonly expression: ExpressionRef;
    readonly access: PassingMode;
    /** [lld] The joined origin of a loan, or null for a value and for the erased origin. */
    readonly owners: Id<Type> | null;
    constructor(
        target: ExpressionId | null,
        kept: boolean,
        expression: ExpressionRef,
        access: PassingMode,
        owners: Id<Type> | null,
    ) {
        design();
    }
    /** [lld] Store the value of one arm. */
    give(frame: mut<Frame>, value: ExpressionId): void {
        design();
    }
    /** [lld] The value behind the join: the variable, or the content that leaves the Keep. */
    result(frame: mut<Frame>): ExpressionId | null {
        design();
    }
}

/** [lld] The arm without a value. Mojo asks for the end of the empty optional. */
export function afterEmpty(frame: mut<Frame>, value: ExpressionId, body: Block): Block {
    design();
}

/** [lld] Convert the value of one arm from its delivered type to the type of the whole expression and assign it to the variable. */
export function joined(reading: Reading, frame: mut<Frame>, join: Join, use: Use, value: ExpressionId): void {
    design();
}

/** [lld] The local without a name of the source whose only arm this use moves out, also behind a cast. */
export function movedArm(reading: Reading, use: Use): BindingRef | null {
    design();
}

/** [lld] One way of the choice has moved the value out of an Optional with a planned release. The other way ends the empty one first. Nothing changes for a local of the source, a loan or a Keep. */
export function endOther(reading: Reading, frame: mut<Frame>, taken: BindingRef | null, other: Block): Block {
    design();
}

/** [lld] When the declaration of a join goes away, use its native optional type on the empty arm. A typed destination can supply the same type and use plain absence. Keep the condition and both operands lazy in either form. */
export function choice(
    frame: mut<Frame>,
    variable: Variable,
    test: ExpressionId,
    yes: ExpressionId,
    no: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] An arm can use an expression only when its entire body assigns the result once. */
export function simpleArm(frame: Frame, body: Block, result: ExpressionId): ExpressionId | null {
    design();
}

/** [lld] For a choice with no reachable fallback, complete the acquisition, present installation and decision in order. */
export function completePresent(reading: Reading, frame: mut<Frame>, node: Coalesce<Use>): void {
    design();
}

/** [lld] Use a native conditional for an immediate scalar, owned text or owned Optional. Both arms must assign only the result through simpleArm. A loan needs its place, a suspended result its Keep, and an arm with cleanup its own block. */
export function inlineResult(reading: Reading, join: Join): boolean {
    design();
}

/** [lld] The joined origin of both sides of ??, or null without a name for each supplier. */
export function coalescedOwners(
    reading: Reading,
    frame: mut<Frame>,
    node: Coalesce<Use>,
    target: TypeId,
    left: TypeId,
): Id<Type> | null {
    design();
}
