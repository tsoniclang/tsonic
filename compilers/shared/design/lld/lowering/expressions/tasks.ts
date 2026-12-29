/** [lld]
 * Owns: Pending evaluations, projected transfers, branch destinations and incoming values, including scheduling nested
 *   indices
 * Excludes: Selecting grants
 */

import { design } from "../../design.js";
import type { InstanceId } from "../../core/storage/key.js";
import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import type { Block } from "../../core/storage/block.js";
import type { Taken } from "../../core/storage/place.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { Element, Transfer, Choice, type ExpressionId } from "../../typing/rows/expressions.js";
import { type Fill, Snapshot } from "./arrays.js";
import { ArrayPin } from "../places/pins.js";
import { Segment } from "../places/places.js";
import { Fork } from "../values/conditions.js";
import type { Frame } from "../frame/frame.js";

export class Visit implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly mode: PassingMode | null;

    readonly statement: boolean;
    readonly invoked: boolean;

    static value(id: ExpressionId, mode: PassingMode | null): Visit {
        design();
    }

    static callee(rows: TypedRows, id: ExpressionId, exclusive: boolean): Visit {
        design();
    }

    constructor(id: ExpressionId, mode: PassingMode | null, statement: boolean, invoked: boolean) {
        design();
    }
}

export class Finish implements ImplicitlyCopyable {
    readonly visit: Visit;

    constructor(visit: Visit) {
        design();
    }
}

export class Arm implements ImplicitlyCopyable {
    readonly visit: Visit;
    readonly fork: Fork;
    readonly yes: Block | null;
    readonly selection: Selection | null;

    constructor(visit: Visit, fork: Fork, yes: Block | null, selection: Selection | null) {
        design();
    }
}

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

export function scheduleIndices(
    frame: Frame,
    rows: TypedRows,
    segments: mut<Arena<Segment>>,
    path: Segment,
    tasks: mut<List<Task>>,
): void {
    design();
}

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
    | JobInput
    | IndexInput
    | Snapshot
    | ConvertInput
    | CopiedInput
    | Visit
    | Fill
    | Finish
    | Arm
    | Project
    | Selection
    | Computed;
