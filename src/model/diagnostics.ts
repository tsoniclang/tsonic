import { compareSpans } from "./span.js";
import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import { move, Error, invalidRange, type borrow, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { codeName, type SourceCode } from "./limits.js";
import type { ModuleKey, UnitSource } from "./project.js";
import type { LineLookup } from "./source.js";
import { readSpan, type Span } from "./span.js";
import type { Production } from "./token.js";
import { type Actual, type Expected, type Finding, type SourceIndex } from "./issues.js";

class LocationFields {
    readonly path: string;
    readonly span: Span;
    readonly line: uint32;
    readonly column: uint32;

    constructor(span: Span, unit: UnitSource, point: LineLookup) {
        const line = point.ordinal();
        const column = point.column();
        if (span.key().compare(unit.key()) !== 0 || line === null || column === null || !span.within(unit.text().length)) {
            throw new Error("Location outside scanned text");
        }
        this.path = unit.diagnosticPath();
        this.span = span;
        this.line = line;
        this.column = column;
    }
}

export class Location {
    private readonly slot: PrivateRecord<LocationFields>;

    constructor(span: Span, unit: UnitSource, point: LineLookup) {
        this.slot = storeRecord("Location", new LocationFields(span, unit, point));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    key(): ModuleKey { return readRecord(this, this.slot, "Location").span.key(); }
    diagnosticPath(): string { return readRecord(this, this.slot, "Location").path; }
    span(): Span { return readSpan(readRecord(this, this.slot, "Location").span); }
    line(): uint32 { return readRecord(this, this.slot, "Location").line; }
    column(): uint32 { return readRecord(this, this.slot, "Location").column; }
}

class RelatedSitesFields {
    readonly items: List<Location> | null;

    constructor(finding: Finding, lines: SourceIndex, requests: List<Span> | null) {
        const trail: borrow<List<Span> | null> = finding.trail;
        if (finding.related === null && finding.trailCount() === 0 && requests === null) {
            this.items = null;
        } else {
            let items = createList<Location>();
            if (finding.related !== null) appendRow(items, lines.location(finding.related));
            if (trail !== null) {
                for (let index: uint32 = 0; index < rowCount(trail); index += 1) {
                    appendRow(items, lines.location(rowAt(trail, index)));
                }
            }
            if (requests !== null) {
                const first: uint32 = finding.related !== null && compareSpans(finding.related, rowAt(requests, 0)) === 0 ? 1 : 0;
                for (let slot: uint32 = first; slot < rowCount(requests); slot += 1) {
                    appendRow(items, lines.location(rowAt(requests, slot)));
                }
            }
            this.items = move(items);
        }
    }
}

export class RelatedSites {
    private readonly slot: PrivateRecord<RelatedSitesFields>;

    constructor(finding: Finding, lines: SourceIndex, requests: List<Span> | null) {
        this.slot = storeRecord("RelatedSites", new RelatedSitesFields(finding, lines, requests));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    count(): uint32 {
        const view = readRecord(this, this.slot, "RelatedSites");
        return view.items === null ? 0 : rowCount(view.items);
    }

    at(position: owned<uint32>): borrow<Location> {
        const view = readRecord(this, this.slot, "RelatedSites");
        if (view.items === null) invalidRange("Invalid related site");
        return rowAt(view.items, position);
    }
}

class DiagnosticFields {
    readonly code: SourceCode;
    readonly expected: Expected | null;
    readonly actual: Actual | null;
    readonly production: Production | null;
    readonly spelling: string | null;
    readonly primary: Location;
    readonly related: RelatedSites;

    constructor(finding: Finding, lines: SourceIndex, requests: List<Span> | null) {
        this.code = codeName(finding.code);
        this.expected = finding.expected;
        this.actual = finding.actual;
        this.production = finding.production;
        this.spelling = finding.spelling;
        this.primary = lines.location(finding.span);
        this.related = new RelatedSites(finding, lines, requests);
    }
}

export class Diagnostic {
    private readonly slot: PrivateRecord<DiagnosticFields>;

    constructor(finding: Finding, lines: SourceIndex, requests: List<Span> | null) {
        this.slot = storeRecord("Diagnostic", new DiagnosticFields(finding, lines, requests));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    code(): SourceCode { return readRecord(this, this.slot, "Diagnostic").code; }
    key(): ModuleKey { return readRecord(this, this.slot, "Diagnostic").primary.key(); }
    diagnosticPath(): string { return readRecord(this, this.slot, "Diagnostic").primary.diagnosticPath(); }
    span(): Span { return readRecord(this, this.slot, "Diagnostic").primary.span(); }
    line(): uint32 { return readRecord(this, this.slot, "Diagnostic").primary.line(); }
    column(): uint32 { return readRecord(this, this.slot, "Diagnostic").primary.column(); }
    related(): borrow<RelatedSites> { return readRecord(this, this.slot, "Diagnostic").related; }
    expected(): Expected | null { return readRecord(this, this.slot, "Diagnostic").expected; }
    actual(): Actual | null { return readRecord(this, this.slot, "Diagnostic").actual; }
    production(): Production | null { return readRecord(this, this.slot, "Diagnostic").production; }
    spelling(): string | null { return readRecord(this, this.slot, "Diagnostic").spelling; }
}

export class Diagnostics {
    private readonly slot: PrivateRecord<List<Diagnostic>>;

    constructor(items: owned<List<Diagnostic>>) {
        this.slot = storeRecord("Diagnostics", move(items));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    count(): uint32 { return rowCount(readRecord(this, this.slot, "Diagnostics")); }
    at(position: owned<uint32>): borrow<Diagnostic> {
        return rowAt(readRecord(this, this.slot, "Diagnostics"), position);
    }
}
