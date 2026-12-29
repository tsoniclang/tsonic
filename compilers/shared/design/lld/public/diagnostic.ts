/** [lld]
 * Owns: `DiagnosticRow`, `SiteRow`, `TextRow`, `ApplicationRow`
 * Excludes: choosing or sorting findings
 */

import { design } from "../design.js";
import { actualSource, expectedSource } from "../diagnostics/detail.js";
import type { Diagnostic, Diagnostics } from "../diagnostics/diagnostics.js";
import type { Location, TextPlace } from "../diagnostics/location.js";
import type { LocatedApplication } from "../diagnostics/made.js";
import { type uint32 } from "../platform/core.js";
import { type List } from "../platform/list.js";
import type { ActualText, ExpectedText } from "../platform/vocabulary.js";

export class TextRow {
    readonly text: string;
    readonly start: uint32;
    readonly end: uint32;

    constructor(place: TextPlace) {
        design();
    }
}

export class SiteRow {
    readonly instance: string;
    readonly module: string;
    readonly path: string;
    readonly line: uint32 | null;
    readonly column: uint32 | null;
    readonly start: uint32;
    readonly end: uint32;
    readonly text: TextRow | null;

    constructor(location: Location) {
        design();
    }
}

export class ApplicationRow {
    readonly name: string;
    readonly site: SiteRow;

    constructor(application: LocatedApplication) {
        design();
    }
}

export class DiagnosticRow {
    readonly code: string;
    readonly site: SiteRow;
    readonly spelling: string | null;
    readonly production: string | null;
    readonly expected: ExpectedText | uint32 | null;
    readonly expectedSource: string | null;
    readonly actual: ActualText | uint32 | null;
    readonly actualSource: string | null;
    readonly reason: string | null;
    readonly related: List<SiteRow>;
    readonly applications: List<ApplicationRow>;

    constructor(diagnostic: Diagnostic) {
        design();
    }
}

export function diagnosticRows(diagnostics: Diagnostics): List<DiagnosticRow> {
    design();
}
