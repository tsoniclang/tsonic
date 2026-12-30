/** [lld]
 * Owns: The third walk, for bodies with a suspension. The per-operation heads extend only as far as a recorded
 *   crossing. A missing head means an empty chain. The walk finds values that live across one, and a suspension while
 *   the body is being closed.
 *
 * On a target whose AsyncSequence end can wait, check a permitted wait
 * at the end itself, even in a body with no explicit wait. Follow each
 * reachable guard outcome in release order. Earlier ends have run and
 * the current duty is consumed. Preserve pending results, errors,
 * replacements, later ends and their backing on success and failure.
 * As at an explicit wait, count every combination of possible flags at the end, even when different arms set them.
 * A live MustNotSuspend value here gives SUSPEND03. A skipped end,
 * active close or an immediate protocol adds no crossing.
 * Implicit end crossings check the same backing and follow later reads. They never add
 * survivors to explicit frames or change the suspension classification of a body.
 * Excludes: Loans
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import type { Body } from "../../core/bodies/body.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Facts } from "../../flow/facts.js";
import type { Merge } from "../../flow/paths.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Course } from "../effects/course.js";
import type { Fallible } from "../obligations/fallible.js";
import { Journal } from "../places/journal.js";
import { type Recording } from "../state/recording.js";
import type { Records } from "../places/records.js";
import type { Rule } from "../effects/rule.js";
import type { Suppliers } from "../effects/suppliers.js";
import type { Departing } from "../effects/waiting.js";

class Stored implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

class Crossing implements ImplicitlyCopyable {
    readonly point: uint32;
    readonly earlier: Id<Mark>;

    constructor(point: uint32, earlier: Id<Mark>) {
        design();
    }
}

class Closing implements ImplicitlyCopyable {
    readonly protect: OperationId;

    constructor(protect: OperationId) {
        design();
    }
}

export type Mark = Stored | Crossing | Closing;

export class Survivors {
    constructor(body: Body) {
        design();
    }

    add(this: mut<Survivors>, point: uint32, operation: uint32, slot: SlotId): boolean {
        design();
    }

    firstAt(point: uint32): uint32 {
        design();
    }
    afterAt(entry: uint32): uint32 {
        design();
    }
    slotAt(entry: uint32): SlotId {
        design();
    }

    first(operation: uint32): uint32 {
        design();
    }
    after(entry: uint32): uint32 {
        design();
    }
    slot(entry: uint32): SlotId {
        design();
    }
}

export class Suspension implements Rule<Slot, Mark>, Merge<Slot, Mark> {
    survivors: Survivors;
    journal: Journal;

    constructor(course: Course, records: Records, fallible: Fallible, suppliers: Suppliers) {
        design();
    }

    begin(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>): void {
        design();
    }

    skips(operation: OperationId): boolean {
        design();
    }

    take(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>, operation: OperationId, reports: mut<Reports>): boolean {
        design();
    }

    give(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>, operation: OperationId, reports: mut<Reports>): boolean {
        design();
    }

    leave(
        this: mut<Suspension>,
        facts: mut<Facts<Slot, Mark>>,
        scope: ScopeId,
        edge: Edge,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    spills(scope: ScopeId | null, operation: OperationId): boolean {
        design();
    }

    end(key: SlotId): OperationId | null {
        design();
    }

    quit(
        this: mut<Suspension>,
        facts: mut<Facts<Slot, Mark>>,
        scope: ScopeId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    forget(
        this: mut<Suspension>,
        facts: mut<Facts<Slot, Mark>>,
        scope: ScopeId,
        operation: OperationId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    record(this: mut<Suspension>, recording: Recording): void {
        design();
    }

    arrive(
        this: mut<Suspension>,
        facts: mut<Facts<Slot, Mark>>,
        protect: OperationId,
        waiting: Departing,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    resume(
        this: mut<Suspension>,
        facts: mut<Facts<Slot, Mark>>,
        protect: OperationId,
        waiting: Departing,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    abandon(
        this: mut<Suspension>,
        facts: mut<Facts<Slot, Mark>>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    lose(
        this: mut<Suspension>,
        facts: mut<Facts<Slot, Mark>>,
        scope: ScopeId,
        edge: Edge,
        slot: SlotId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    enter(this: mut<Suspension>, facts: mut<Facts<Slot, Mark>>, choice: OperationId, taken: boolean): void {
        design();
    }

    mark(): uint32 {
        design();
    }
    rewind(this: mut<Suspension>, mark: uint32): void {
        design();
    }

    merge(this: mut<Suspension>, key: SlotId, left: Id<Mark> | null, right: Id<Mark> | null): Id<Mark> | null {
        design();
    }
}

export function waits(body: Body): boolean {
    design();
}
