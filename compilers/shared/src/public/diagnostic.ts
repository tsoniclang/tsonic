import {
    actualSource,
    actualValue,
    diagnosticCode,
    expectedSource,
    expectedValue,
    productionName,
    suppliedReason,
    writtenName,
} from "../diagnostics/detail.js";
import type { Diagnostic, Diagnostics } from "../diagnostics/diagnostics.js";
import type { Location, TextPlace } from "../diagnostics/location.js";
import type { LocatedApplication } from "../diagnostics/made.js";
import { move, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import type { ActualText, ExpectedText } from "../platform/vocabulary.js";

// A place in a text of `code`, with the whole text. The positions count units of UTF-16, as every offset and
// every column here does.
export class TextRow {
    readonly text: string;
    readonly start: uint32;
    readonly end: uint32;

    constructor(place: TextPlace) {
        this.text = place.text;
        this.start = place.start;
        this.end = place.end;
    }
}

// A place in a source text. Lines and columns begin with 0. They are null for a place in the settings of a package.
export class SiteRow {
    readonly instance: string;
    readonly module: string;
    readonly path: string;
    readonly line: uint32 | null;
    readonly column: uint32 | null;
    readonly start: uint32;
    readonly end: uint32;
    // For a place in a text of `code`. The others are the place of the `code`.
    readonly text: TextRow | null;

    constructor(location: Location) {
        const key = location.span.key();
        this.instance = key.instance;
        this.module = key.module;
        this.path = location.path;
        const point = location.point;
        this.line = point === null ? null : point.line;
        this.column = point === null ? null : point.column;
        this.start = location.extent.start;
        this.end = location.extent.end;
        const inside = location.inside;
        this.text = inside === null ? null : new TextRow(inside);
    }
}

function siteRows(locations: List<Location>): List<SiteRow> {
    let result = createList<SiteRow>();
    for (let position: uint32 = 0; position < rowCount(locations); position += 1) {
        appendRow(result, new SiteRow(rowAt(locations, position)));
    }
    return move(result);
}

// An application of a generic function that leads to a text of `code`.
export class ApplicationRow {
    // The function with its closed types.
    readonly name: string;
    // The call that asked for it first.
    readonly site: SiteRow;

    constructor(application: LocatedApplication) {
        this.name = application.name;
        this.site = new SiteRow(application.site);
    }
}

function applicationRows(applications: List<LocatedApplication>): List<ApplicationRow> {
    let result = createList<ApplicationRow>();
    for (let position: uint32 = 0; position < rowCount(applications); position += 1) {
        appendRow(result, new ApplicationRow(rowAt(applications, position)));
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
    // For a finding in a text of `code`: what leads to the text, the innermost first.
    readonly applications: List<ApplicationRow>;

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
        this.applications = applicationRows(diagnostic.applications);
    }
}

export function diagnosticRows(diagnostics: Diagnostics): List<DiagnosticRow> {
    let result = createList<DiagnosticRow>();
    for (let position: uint32 = 0; position < rowCount(diagnostics.rows); position += 1) {
        appendRow(result, new DiagnosticRow(rowAt(diagnostics.rows, position)));
    }
    return move(result);
}
