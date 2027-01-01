import type { Step } from "../../core/storage/place.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";
import { Error, type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { ListId } from "./lists.js";
import type { StateId } from "../state/state.js";
import type { SubjectId } from "../state/subjects.js";

// A checked projection awaiting allocation after the body walk.
export class NewPlace {
    readonly slot: SlotId;
    readonly steps: List<Step>;
    readonly type: TypeId;

    constructor(slot: SlotId, steps: owned<List<Step>>, type: TypeId) {
        this.slot = slot;
        this.steps = move(steps);
        this.type = type;
    }
}

export class Misuse implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly site: Span;
    readonly related: Span | null;
    // What to write instead, if the code alone does not say it.
    readonly advice: string | null;

    // Different saved returns can lose the one result on the same way out.
    readonly displaced: Edge | null;

    private constructor(
        code: DiagnosticCode,
        site: Span,
        related: Span | null,
        advice: owned<string | null>,
        displaced: Edge | null,
    ) {
        this.displaced = displaced;
        this.code = code;
        this.site = site;
        this.related = related;
        this.advice = advice;
    }

    static plain(code: DiagnosticCode, site: Span, related: Span | null): Misuse {
        return new Misuse(code, site, related, null, null);
    }

    static advised(code: DiagnosticCode, site: Span, related: Span | null, advice: string | null): Misuse {
        return new Misuse(code, site, related, advice, null);
    }

    static unfinished(code: DiagnosticCode, site: Span, related: Span, edge: Edge | null): Misuse {
        return new Misuse(code, site, related, null, edge);
    }
}

// Control goes out of the scope by this edge.
export class Departure implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly edge: Edge;
    readonly releases: ListId;

    // A regular crossing observes the holdings at this log position. A
    // separate loss after a failing end has no ordinary crossing of its own.
    readonly log: uint32 | null;
    readonly waited: ListId;

    constructor(scope: ScopeId, edge: Edge, releases: ListId, log: uint32 | null, waited: ListId) {
        this.log = log;
        this.waited = waited;
        this.scope = scope;
        this.edge = edge;
        this.releases = releases;
    }
}

// Settled presence before replacement is independent of the work of
// ending the old value. An indirect destination has no tracked subject.
export class Replacement implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly releases: ListId;
    readonly before: StateId;
    readonly subject: SubjectId | null;

    constructor(operation: OperationId, releases: ListId, before: StateId, subject: SubjectId | null) {
        this.operation = operation;
        this.releases = releases;
        this.before = before;
        this.subject = subject;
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

export class ReceiverInstall implements ImplicitlyCopyable {
    readonly before: StateId;
    readonly whole: boolean;

    constructor(before: StateId, whole: boolean) {
        this.before = before;
        this.whole = whole;
    }
}

export class FinalizerEntry implements ImplicitlyCopyable {
    readonly protect: OperationId;
    readonly log: uint32;

    constructor(protect: OperationId, log: uint32) {
        this.protect = protect;
        this.log = log;
    }
}

export type Entry = Misuse | Departure | Replacement | Fill | Drain | Pause | ReceiverInstall | FinalizerEntry;

// A diagnostic can be produced outside the walk. Each piece of evidence
// belongs to one concrete point, including its matched finalizer frame.
class Noted implements ImplicitlyCopyable {
    readonly entry: Entry;
    readonly point: uint32 | null;

    constructor(entry: owned<Entry>, point: uint32 | null) {
        this.entry = move(entry);
        this.point = point;
    }
}

export class Journal {
    private entries: List<Noted>;

    constructor() {
        this.entries = createList<Noted>();
    }

    count(): uint32 {
        return rowCount(this.entries);
    }
    at(position: uint32): Entry {
        return rowAt(this.entries, position).entry;
    }

    pointAt(position: uint32): uint32 {
        const point = rowAt(this.entries, position).point;
        if (point === null) {
            throw new Error("A finding has no flow point");
        }
        return point;
    }

    add(this: mut<Journal>, finding: Misuse): void {
        appendRow(this.entries, new Noted(finding, null));
    }

    note(this: mut<Journal>, point: uint32, entry: owned<Entry>): void {
        appendRow(this.entries, new Noted(move(entry), point));
    }

    rewind(this: mut<Journal>, count: uint32): void {
        if (count > this.count()) {
            throw new Error("Invalid journal mark");
        }
        while (this.count() > count) {
            popRow(this.entries);
        }
    }
}
