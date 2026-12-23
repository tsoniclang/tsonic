import { actualSource, actualValue, diagnosticCode, expectedSource, expectedValue, productionName,
    suppliedReason, writtenName } from "../diagnostics/detail.js";
import type { Diagnostic, Diagnostics } from "../diagnostics/diagnostics.js";
import type { Location } from "../diagnostics/location.js";
import { move, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import type { ActualText, ExpectedText } from "../platform/vocabulary.js";

// A place in a source text. Lines and columns begin with 0. They are null for a place in the settings of a package.
export class SiteRow {
    readonly instance: string;
    readonly module: string;
    readonly path: string;
    readonly line: uint32 | null;
    readonly column: uint32 | null;
    readonly start: uint32;
    readonly end: uint32;

    constructor(location: Location) {
        const key = location.span.key();
        this.instance = key.instance;
        this.module = key.module;
        this.path = location.path;
        this.line = location.line;
        this.column = location.column;
        this.start = location.span.start();
        this.end = location.span.end();
    }
}

function siteRows(locations: List<Location>): List<SiteRow> {
    let result = createList<SiteRow>();
    for (let position: uint32 = 0; position < rowCount(locations); position += 1) {
        appendRow(result, new SiteRow(rowAt(locations, position)));
    }
    return move(result);
}

export class DiagnosticRow {
    readonly code: string;
    readonly site: SiteRow;
    readonly spelling: string | null;
    readonly production: string | null;
    readonly expected: ExpectedText | uint32 | null;
    // The type as the source writes it. Null if the value is no type.
    readonly expectedSource: string | null;
    readonly actual: ActualText | uint32 | null;
    // The type or the token as the source writes it.
    readonly actualSource: string | null;
    readonly reason: string | null;
    readonly related: List<SiteRow>;

    constructor(diagnostic: Diagnostic) {
        const detail = diagnostic.detail;
        this.code = diagnosticCode(detail).name;
        this.site = new SiteRow(diagnostic.primary);
        this.spelling = writtenName(detail);
        this.production = productionName(detail);
        this.expected = expectedValue(detail);
        this.expectedSource = expectedSource(detail);
        this.actual = actualValue(detail);
        this.actualSource = actualSource(detail);
        this.reason = suppliedReason(detail);
        this.related = siteRows(diagnostic.related);
    }
}

export function diagnosticRows(diagnostics: Diagnostics): List<DiagnosticRow> {
    let result = createList<DiagnosticRow>();
    for (let position: uint32 = 0; position < rowCount(diagnostics.rows); position += 1) {
        appendRow(result, new DiagnosticRow(rowAt(diagnostics.rows, position)));
    }
    return move(result);
}
