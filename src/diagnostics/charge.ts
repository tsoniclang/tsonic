import type { Extent } from "../base/units.js";
import { is, move, type borrow, type ImplicitlyCopyable, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Operation } from "../platform/vocabulary.js";
import type { Catalog } from "../source/catalog.js";
import type { ModuleKey } from "../source/project.js";
import type { Span } from "../source/span.js";
import type { Activity } from "./dimensions.js";
import type { DiagnosticCode } from "./detail.js";
import type { TextPlace } from "./location.js";
import type { MadeTexts } from "./made.js";

class Inventory {
    readonly operation: Operation;
    constructor() { this.operation = "inventory"; }
}

class Decode {
    readonly key: ModuleKey;
    constructor(key: ModuleKey) { this.key = key; }
}

// `inside` and `extent`, the place for the caller, are known when the place is shown. The span is the place of the `code` then.
class Site implements ImplicitlyCopyable {
    readonly span: Span;
    readonly inside: TextPlace | null;
    readonly extent: Extent | null;

    constructor(span: Span, inside: TextPlace | null, extent: Extent | null) {
        this.span = span;
        this.inside = inside;
        this.extent = extent;
    }
}

class SourceEvent {
    readonly site: Site;
    readonly operation: Operation;

    constructor(site: Site, operation: Operation) {
        this.site = site;
        this.operation = operation;
    }
}

class Evaluation {
    readonly site: Site;
    readonly requests: List<Site>;
    readonly depth: uint32;

    constructor(site: Site, requests: owned<List<Site>>, depth: uint32) {
        this.site = site;
        this.requests = move(requests);
        this.depth = depth;
    }

    at(position: uint32): Site {
        if (position === this.depth) return this.site;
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

function shownSite(span: Span, place: Span | null, made: MadeTexts, catalog: Catalog): Site {
    const named = place !== null && span.key().language() ? place : span;
    const site = made.site(named);
    return new Site(site, made.inside(named), catalog.extent(site));
}

// Keep the full request chain only on refusal. The common debit path allocates nothing.
export class Charge {
    private readonly event: Event;

    private constructor(event: owned<Event>) { this.event = move(event); }

    static inventory(): Charge { return new Charge(new Inventory()); }
    static decode(key: ModuleKey): Charge { return new Charge(new Decode(key)); }

    static diagnostic(code: DiagnosticCode, span: Span): Charge {
        return new Charge(new SourceEvent(new Site(span, null, null), code.name));
    }

    static at(span: Span, operation: Activity): Charge {
        return new Charge(new SourceEvent(new Site(span, null, null), operation.name));
    }

    static evaluation(span: Span, requests: List<Span>, depth: uint32): Charge {
        let sites = createList<Site>();
        for (let position: uint32 = 0; position < depth; position += 1) appendRow(sites, new Site(rowAt(requests, position), null, null));
        return new Charge(new Evaluation(new Site(span, null, null), move(sites), depth));
    }

    depth(): uint32 {
        const event: borrow<Event> = this.event;
        return is<Evaluation>(event) ? event.depth : 0;
    }
    operation(): Operation { return eventName(this.event); }

    // The first place is where the work stopped. The requests behind it begin with the outermost one.
    shown(place: Span | null, made: MadeTexts, catalog: Catalog): Charge {
        const event: borrow<Event> = this.event;
        if (is<Inventory>(event)) return Charge.inventory();
        if (is<Decode>(event)) return Charge.decode(event.key);
        if (is<SourceEvent>(event)) return new Charge(new SourceEvent(shownSite(event.site.span, place, made, catalog), event.operation));
        let sites = createList<Site>();
        for (let position: uint32 = 0; position <= event.depth; position += 1) {
            const span = event.at(position).span;
            if (place === null || !span.key().language()) appendRow(sites, shownSite(span, null, made, catalog));
        }
        if (place !== null && rowCount(sites) === 0) appendRow(sites, shownSite(place, null, made, catalog));
        const last = popRow(sites);
        const depth = rowCount(sites);
        return new Charge(new Evaluation(last, move(sites), depth));
    }

    key(position: uint32): ModuleKey | null {
        const event: borrow<Event> = this.event;
        if (is<Inventory>(event)) return null;
        if (is<Decode>(event)) return event.key;
        if (is<SourceEvent>(event)) return event.site.span.key();
        return event.at(position).span.key();
    }

    // For the caller. Null until the place is shown.
    extent(position: uint32): Extent | null {
        const event: borrow<Event> = this.event;
        if (is<Inventory>(event)) return null;
        if (is<Decode>(event)) return null;
        if (is<SourceEvent>(event)) return event.site.extent;
        return event.at(position).extent;
    }

    // The place in a text of `code`, if it is in one.
    inside(position: uint32): TextPlace | null {
        const event: borrow<Event> = this.event;
        if (is<Inventory>(event)) return null;
        if (is<Decode>(event)) return null;
        if (is<SourceEvent>(event)) return event.site.inside;
        return event.at(position).inside;
    }
}
