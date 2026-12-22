import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import { move, type borrow, type owned, type uint32 } from "../platform/core.js";
import { rowAt, rowCount, type List } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { Finding } from "./finding.js";
import type { Location, SourceIndex } from "./location.js";
import type { ModuleKey } from "../source/project.js";
import type { Production, SourceCode } from "../platform/vocabulary.js";
import { actualValue, diagnosticCode, expectedValue, productionName, writtenName,
    type Actual, type Detail, type Expected } from "./detail.js";
import { RelatedSites } from "./related.js";

class DiagnosticFields {
    readonly detail: Detail;
    readonly primary: Location;
    readonly related: RelatedSites;

    constructor(finding: Finding, lines: SourceIndex, requests: List<Span> | null) {
        this.detail = finding.detail;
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

    code(): SourceCode { return diagnosticCode(readRecord(this, this.slot, "Diagnostic").detail).name; }
    key(): ModuleKey { return readRecord(this, this.slot, "Diagnostic").primary.key(); }
    diagnosticPath(): string { return readRecord(this, this.slot, "Diagnostic").primary.diagnosticPath(); }
    span(): Span { return readRecord(this, this.slot, "Diagnostic").primary.span(); }
    line(): uint32 { return readRecord(this, this.slot, "Diagnostic").primary.line(); }
    column(): uint32 { return readRecord(this, this.slot, "Diagnostic").primary.column(); }
    related(): borrow<RelatedSites> { return readRecord(this, this.slot, "Diagnostic").related; }
    expected(): Expected | null { return expectedValue(readRecord(this, this.slot, "Diagnostic").detail); }
    actual(): Actual | null { return actualValue(readRecord(this, this.slot, "Diagnostic").detail); }
    production(): Production | null { return productionName(readRecord(this, this.slot, "Diagnostic").detail); }
    spelling(): string | null { return writtenName(readRecord(this, this.slot, "Diagnostic").detail); }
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
