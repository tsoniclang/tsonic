/** [lld]
 * Owns: What one edge out of the root scope lets out
 * Excludes: Whether the edge is reached
 */

import { design } from "../../design.js";
import { Arena } from "../../base/identity/arena.js";
import { FailurePaths, FailureStep } from "../../core/bodies/verified.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { failedEnd, type Points } from "../state/recording.js";
import type { Body } from "../../core/bodies/body.js";
import { type Edge } from "../../core/bodies/edge.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import type { Course } from "./course.js";
import { type Effects, Escaped } from "./effects.js";

export class EndReasons {
    count: uint32;

    constructor(tracing: boolean) {
        design();
    }

    /** [lld] Intern each whole local separately from end reasons shared by type. */
    local(this: mut<EndReasons>, slot: SlotId): uint32 {
        design();
    }

    type(this: mut<EndReasons>, type: TypeId): uint32 {
        design();
    }

    either(this: mut<EndReasons>, first: uint32, second: uint32): uint32 {
        design();
    }

    note(this: mut<EndReasons>, point: uint32, scope: uint32, reason: uint32): void {
        design();
    }

    at(points: Points, point: uint32, scope: uint32): uint32 | null {
        design();
    }

    append(steps: mut<Arena<FailureStep>>): void {
        design();
    }
}

export class Escapes {
    private readonly body: borrow<Body, course>;
    private readonly effects: borrow<Effects, course>;

    constructor(course: Course) {
        design();
    }

    leave(
        this: mut<Escapes>,
        edge: Edge,
        failedEnd: boolean,
        closing: boolean,
        point: uint32 | null,
        reason: uint32 | null,
    ): void {
        design();
    }

    /** [lld] Direct root escapes distinguish ordinary failures from failures while closing. */
    finish(): Escaped {
        design();
    }

    paths(points: Points, reasons: EndReasons): FailurePaths | null {
        design();
    }
}
