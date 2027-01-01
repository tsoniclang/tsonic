/** [lld]
 * Owns: What the rounds record: findings, exits, previous values, fills and clears. Cut back at the start of a round
 * Excludes: Its meaning
 */

import { design } from "../../design.js";
import type { Step } from "../../core/storage/place.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { ListId } from "./lists.js";
import type { StateId } from "../state/state.js";
import type { SubjectId } from "../state/subjects.js";

export class NewPlace {
    readonly slot: SlotId;
    readonly steps: List<Step>;
    readonly type: TypeId;

    constructor(slot: SlotId, steps: owned<List<Step>>, type: TypeId) {
        design();
    }
}

export class Misuse implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly site: Span;
    readonly related: Span | null;
    readonly advice: string | null;

    readonly displaced: Edge | null;

    private constructor(
        code: DiagnosticCode,
        site: Span,
        related: Span | null,
        advice: owned<string | null>,
        displaced: Edge | null,
    ) {
        design();
    }

    static plain(code: DiagnosticCode, site: Span, related: Span | null): Misuse {
        design();
    }

    static advised(code: DiagnosticCode, site: Span, related: Span | null, advice: string | null): Misuse {
        design();
    }

    static unfinished(code: DiagnosticCode, site: Span, related: Span, edge: Edge | null): Misuse {
        design();
    }
}

export class Departure implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly edge: Edge;
    readonly releases: ListId;

    readonly log: uint32 | null;
    readonly waited: ListId;

    constructor(scope: ScopeId, edge: Edge, releases: ListId, log: uint32 | null, waited: ListId) {
        design();
    }
}

export class Replacement implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly releases: ListId;
    readonly before: StateId;
    readonly subject: SubjectId | null;

    constructor(operation: OperationId, releases: ListId, before: StateId, subject: SubjectId | null) {
        design();
    }
}

export class Fill implements ImplicitlyCopyable {
    readonly subject: SubjectId;
    readonly operation: OperationId;
    readonly before: StateId;

    constructor(subject: SubjectId, operation: OperationId, before: StateId) {
        design();
    }
}

export class Drain implements ImplicitlyCopyable {
    readonly subject: SubjectId;
    readonly operation: OperationId;

    constructor(subject: SubjectId, operation: OperationId) {
        design();
    }
}

export class Pause implements ImplicitlyCopyable {
    readonly protect: OperationId;
    readonly edge: Edge;
    readonly slot: SlotId | null;

    constructor(protect: OperationId, edge: Edge, slot: SlotId | null) {
        design();
    }
}

/** [lld]
 * Bind a field installation to its after-operation point. Like any journal row
 * it is rewound with the loop visit that supplied it.
 */
export class ReceiverInstall implements ImplicitlyCopyable {
    /** [lld] Preserve the joined field state before the write, including both absent and present. */
    readonly before: StateId;
    /** [lld] The receiver is usable as a whole after installation on this visit. */
    readonly whole: boolean;

    constructor(before: StateId, whole: boolean) {
        design();
    }
}

/** [lld] One entry to the written finalizer. Loop rewinds remove provisional entries with the rest of the journal. */
export class FinalizerEntry implements ImplicitlyCopyable {
    readonly protect: OperationId;
    readonly log: uint32;

    constructor(protect: OperationId, log: uint32) {
        design();
    }
}

export type Entry = Misuse | Departure | Replacement | Fill | Drain | Pause | ReceiverInstall | FinalizerEntry;

export class Journal {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): Entry {
        design();
    }

    pointAt(position: uint32): uint32 {
        design();
    }

    add(this: mut<Journal>, finding: Misuse): void {
        design();
    }

    note(this: mut<Journal>, point: uint32, entry: owned<Entry>): void {
        design();
    }

    rewind(this: mut<Journal>, count: uint32): void {
        design();
    }
}
