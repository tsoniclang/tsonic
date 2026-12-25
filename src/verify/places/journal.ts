import type { ScopeId } from "../../core/storage/marks.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { ListId } from "./lists.js";
import type { StateId } from "../state/state.js";
import type { SubjectId } from "../state/subjects.js";

export class Misuse implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly site: Span;
    readonly related: Span | null;
    // What to write instead, if the code alone does not say it.
    readonly advice: string | null;

    private constructor(code: DiagnosticCode, site: Span, related: Span | null, advice: string | null) {
        this.code = code;
        this.site = site;
        this.related = related;
        this.advice = advice;
    }

    static plain(code: DiagnosticCode, site: Span, related: Span | null): Misuse { return new Misuse(code, site, related, null); }

    static advised(code: DiagnosticCode, site: Span, related: Span | null, advice: string | null): Misuse {
        return new Misuse(code, site, related, advice);
    }
}

// Control goes out of the scope by this edge.
export class Departure implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly edge: Edge;
    readonly releases: ListId;

    constructor(scope: ScopeId, edge: Edge, releases: ListId) {
        this.scope = scope;
        this.edge = edge;
        this.releases = releases;
    }
}

// What a write releases before it stores.
export class Replacement implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly releases: ListId;

    constructor(operation: OperationId, releases: ListId) {
        this.operation = operation;
        this.releases = releases;
    }
}

// The operation has filled the subject, which was in this state before.
export class Fill implements ImplicitlyCopyable {
    readonly subject: SubjectId;
    readonly operation: OperationId;
    readonly before: StateId;

    constructor(subject: SubjectId, operation: OperationId, before: StateId) {
        this.subject = subject;
        this.operation = operation;
        this.before = before;
    }
}

// The operation has taken the subject away.
export class Drain implements ImplicitlyCopyable {
    readonly subject: SubjectId;
    readonly operation: OperationId;

    constructor(subject: SubjectId, operation: OperationId) {
        this.subject = subject;
        this.operation = operation;
    }
}

// The edge waits for the finalizer of the protected region, with its value in this slot.
export class Pause implements ImplicitlyCopyable {
    readonly protect: OperationId;
    readonly edge: Edge;
    readonly slot: SlotId | null;

    constructor(protect: OperationId, edge: Edge, slot: SlotId | null) {
        this.protect = protect;
        this.edge = edge;
        this.slot = slot;
    }
}

export type Entry = Misuse | Departure | Replacement | Fill | Drain | Pause;

// What the walk finds out. A round of a loop cuts it back to its start, so each entry comes from the last round.
export class Journal {
    private entries: List<Entry>;

    constructor() { this.entries = createList<Entry>(); }

    count(): uint32 { return rowCount(this.entries); }
    at(position: uint32): Entry { return rowAt(this.entries, position); }
    add(this: mut<Journal>, entry: Entry): void { appendRow(this.entries, entry); }
    rewind(this: mut<Journal>, count: uint32): void { while (rowCount(this.entries) > count) popRow(this.entries); }
}
