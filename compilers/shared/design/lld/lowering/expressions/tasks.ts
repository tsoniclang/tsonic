/** [lld]
 * Owns: Pending evaluations, projected transfers, branch destinations and incoming values, including scheduling nested
 *   indices
 * Excludes: Selecting grants
 */

import { design } from "../../design.js";
import type { CopyTarget } from "../../core/operations/call.js";
import type { InstanceId } from "../../core/storage/key.js";
import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import type { Point } from "../../core/bodies/structure.js";
import type { Taken } from "../../core/storage/place.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { Element, Transfer, Choice, type ExpressionId } from "../../typing/rows/expressions.js";
import { type Fill, Snapshot } from "./arrays.js";
import { ArrayPin } from "../places/pins.js";
import { Segment } from "../places/places.js";
import { type ArmResult, Fork } from "../values/conditions.js";
import type { Frame } from "../frame/frame.js";

/** [lld]
 * A queued visit has no identity until it actually starts. A test visit
 * reserves a decision immediately before closing its evaluating occurrence.
 */
export class Visit implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly mode: PassingMode | null;

    readonly statement: boolean;
    readonly invoked: boolean;
    /** [lld] Whether a controlling use needs a decision at this evaluation. */
    readonly tested: boolean;

    /** [lld]
     * Request a boolean result that controls one choice, including the
     * left operand of a short circuit and each reached switch key.
     */
    static test(id: ExpressionId): Visit {
        design();
    }

    static value(id: ExpressionId, mode: PassingMode | null): Visit {
        design();
    }

    /** [lld] Evaluate the callee before arguments in the checked invocation mode. A repeatable choice selects the actual receiver by read. A consuming call prepares an owned value even for a choice. */
    static callee(rows: TypedRows, id: ExpressionId, mode: PassingMode): Visit {
        design();
    }

    constructor(id: ExpressionId, mode: PassingMode | null, statement: boolean, invoked: boolean, tested: boolean) {
        design();
    }
}

/** [lld]
 * Resume the open occurrence after its direct children. A converted input,
 * retained projection or call receives its own occurrence before completion.
 */
export class Finish implements ImplicitlyCopyable {
    readonly visit: Visit;

    constructor(visit: Visit) {
        design();
    }
}

/** [lld]
 * Finish a coalescing expression whose left operand is always absent.
 * Keep its evaluation before the fallback. Widen the fallback only when
 * the surrounding place has no further projection.
 */
export class Fallback implements ImplicitlyCopyable {
    readonly visit: Visit;
    readonly child: ExpressionId;
    readonly widenTo: TypeId | null;

    constructor(visit: Visit, child: ExpressionId, widenTo: TypeId | null) {
        design();
    }
}

/** [lld]
 * Suspend the parent while evaluating each branch. Preserve the completed
 * test and its decision in the fork across both arms, including empty ones.
 */
export class Arm implements ImplicitlyCopyable {
    readonly visit: Visit;
    readonly fork: Fork;
    /** [lld] Pair this arm's install with the second arm's in predicate order on the resulting expression. */
    readonly yes: ArmResult | null;
    /** [lld] Capture the present transfer before lowering any fallback loan. */
    readonly acquire: Point | null;
    readonly selection: Selection | null;

    constructor(visit: Visit, fork: Fork, yes: ArmResult | null, selection: Selection | null, acquire: Point | null) {
        design();
    }
}

/** [lld]
 * A projection through a choice evaluates its remaining path on the selected
 * arm. The arm starts from path.leaf and closes the outermost projection,
 * including its selector, with the type and origin of the projected result.
 */
export class Project implements ImplicitlyCopyable {
    readonly visit: Visit;
    readonly path: Segment;
    readonly transfer: Transfer | null;

    constructor(visit: Visit, path: Segment, transfer: Transfer | null) {
        design();
    }

    finish(frame: mut<Frame>, rows: TypedRows, root: Taken | null, segments: Arena<Segment>): Taken | null {
        design();
    }
}

export class Selection implements ImplicitlyCopyable {
    readonly project: Project;
    readonly suffix: Id<Segment> | null;
    readonly choice: Choice;

    constructor(project: Project, suffix: Id<Segment> | null, choice: Choice) {
        design();
    }
}

export class Computed implements ImplicitlyCopyable {
    readonly project: Project;

    constructor(project: Project) {
        design();
    }
}

export class ConvertInput implements ImplicitlyCopyable {
    readonly input: ExpressionId;
    readonly to: TypeId;

    readonly mode: PassingMode;

    constructor(input: ExpressionId, to: TypeId, mode: PassingMode) {
        design();
    }
}

export class CopiedInput implements ImplicitlyCopyable {
    readonly input: ExpressionId;
    readonly to: TypeId;

    constructor(input: ExpressionId, to: TypeId) {
        design();
    }

    finish(frame: mut<Frame>, rows: TypedRows, value: Taken | null): Taken | null {
        design();
    }
}

export class IndexInput implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly element: Element;

    constructor(id: ExpressionId, element: Element, pin: ArrayPin | null) {
        design();
    }

    begin(frame: mut<Frame>, rows: TypedRows, segments: Arena<Segment>, values: List<Taken | null>): Snapshot {
        design();
    }
}

/** [lld]
 * Close an inner part of a selected path after its base and any selector.
 * Its enclosing projection then sees one completed child.
 */
export class PathPart implements ImplicitlyCopyable {
    /** [lld] Typed projection, view or element under evaluation. */
    readonly id: ExpressionId;

    constructor(id: ExpressionId) {
        design();
    }
}

/** [lld]
 * Evaluate selectors in source order under the corresponding projection.
 * Retain their checked results across later inputs and separate uses.
 */
export function scheduleIndices(
    frame: mut<Frame>,
    rows: TypedRows,
    segments: mut<Arena<Segment>>,
    path: Segment,
    tasks: mut<List<Task>>,
): void {
    design();
}

/** [lld] Carry the selected clone until its single read input is complete. */
export class CloneInput implements ImplicitlyCopyable {
    readonly visit: Visit;
    readonly target: InstanceId | CopyTarget;

    constructor(visit: Visit, target: InstanceId | CopyTarget) {
        design();
    }
}

/** [lld]
 * A fresh executor input passes through a private identity routine.
 * Record the routine and its argument as a call before the next input.
 */
export class JobInput implements ImplicitlyCopyable {
    readonly input: ExpressionId;
    readonly type: TypeId;
    readonly plain: InstanceId;

    constructor(input: ExpressionId, type: TypeId, plain: InstanceId) {
        design();
    }

    finish(frame: mut<Frame>, rows: TypedRows, value: Taken | null): Taken | null {
        design();
    }
}

export type Task =
    | CloneInput
    | JobInput
    | IndexInput
    | PathPart
    | Snapshot
    | ConvertInput
    | CopiedInput
    | Visit
    | Fill
    | Finish
    | Fallback
    | Arm
    | Project
    | Selection
    | Computed;
