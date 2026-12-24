import { is, move, type borrow, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Operation } from "../platform/vocabulary.js";
import type { ModuleKey } from "../source/project.js";
import type { Span } from "../source/span.js";
import type { Activity } from "./dimensions.js";
import type { DiagnosticCode } from "./detail.js";
import type { MadeTexts } from "./made.js";

class Inventory {
    readonly operation: Operation;
    constructor() { this.operation = "inventory"; }
}

class Decode {
    readonly key: ModuleKey;
    constructor(key: ModuleKey) { this.key = key; }
}

class SourceEvent {
    readonly span: Span;
    readonly operation: Operation;

    constructor(span: Span, operation: Operation) {
        this.span = span;
        this.operation = operation;
    }
}

class Evaluation {
    readonly span: Span;
    readonly requests: List<Span>;
    readonly depth: uint32;

    constructor(span: Span, requests: owned<List<Span>>, depth: uint32) {
        this.span = span;
        this.requests = move(requests);
        this.depth = depth;
    }

    at(position: uint32): Span {
        if (position === this.depth) return this.span;
        return rowAt(this.requests, position);
    }
}

type Event = Inventory | Decode | SourceEvent | Evaluation;

function eventName(event: Event): Operation {
    if (is<Inventory>(event)) return event.operation;
    if (is<Decode>(event)) return "decode";
    if (is<SourceEvent>(event)) return event.operation;
    return evaluationName(event);
}

function evaluationName(_event: Evaluation): Operation { return "constant"; }

function shownPlace(span: Span, place: Span | null, made: MadeTexts): Span {
    return place !== null && span.key().language() ? place : made.site(span);
}

// Keep the full request chain only on refusal. The common debit path allocates nothing.
export class Charge {
    private readonly event: Event;

    private constructor(event: owned<Event>) { this.event = move(event); }

    static inventory(): Charge { return new Charge(new Inventory()); }
    static decode(key: ModuleKey): Charge { return new Charge(new Decode(key)); }

    static diagnostic(code: DiagnosticCode, span: Span): Charge {
        return new Charge(new SourceEvent(span, code.name));
    }

    static at(span: Span, operation: Activity): Charge {
        return new Charge(new SourceEvent(span, operation.name));
    }

    static evaluation(span: Span, requests: owned<List<Span>>, depth: uint32): Charge {
        return new Charge(new Evaluation(span, move(requests), depth));
    }

    depth(): uint32 {
        const event: borrow<Event> = this.event;
        return is<Evaluation>(event) ? event.depth : 0;
    }
    operation(): Operation { return eventName(this.event); }

    // The first place is where the work stopped. The requests behind it begin with the outermost one.
    shown(place: Span | null, made: MadeTexts): Charge {
        const event: borrow<Event> = this.event;
        if (is<Inventory>(event)) return Charge.inventory();
        if (is<Decode>(event)) return Charge.decode(event.key);
        if (is<SourceEvent>(event)) return new Charge(new SourceEvent(shownPlace(event.span, place, made), event.operation));
        let spans = createList<Span>();
        for (let position: uint32 = 0; position <= event.depth; position += 1) {
            const span = event.at(position);
            if (place === null || !span.key().language()) appendRow(spans, made.site(span));
        }
        if (place !== null && rowCount(spans) === 0) appendRow(spans, place);
        const last = popRow(spans);
        const depth = rowCount(spans);
        return Charge.evaluation(last, move(spans), depth);
    }

    key(position: uint32): ModuleKey | null {
        const event: borrow<Event> = this.event;
        if (is<Inventory>(event)) return null;
        if (is<Decode>(event)) return event.key;
        if (is<SourceEvent>(event)) return event.span.key();
        return event.at(position).key();
    }

    span(position: uint32): Span | null {
        const event: borrow<Event> = this.event;
        if (is<Inventory>(event)) return null;
        if (is<Decode>(event)) return null;
        if (is<SourceEvent>(event)) return event.span;
        return event.at(position);
    }
}
