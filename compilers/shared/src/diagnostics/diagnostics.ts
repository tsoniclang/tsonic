import { move, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { compareSpans, type Span } from "../source/span.js";
import type { Detail } from "./detail.js";
import type { Finding } from "./finding.js";
import type { Location, SourceIndex } from "./location.js";
import type { LocatedApplication, MadePlaces } from "./made.js";

// The related span, then the trail, then the requests that led to this instance.
function relatedLocations(
    finding: Finding,
    lines: SourceIndex,
    made: MadePlaces,
    requests: List<Span> | null,
): List<Location> {
    let result = createList<Location>();
    const related = finding.related();
    if (related !== null) {
        appendRow(result, made.locate(related, lines));
    }
    for (let position: uint32 = 0; position < finding.trailCount(); position += 1) {
        appendRow(result, made.locate(finding.trailAt(position), lines));
    }
    if (requests === null) {
        return move(result);
    }
    const request = rowAt(requests, 0);
    const first: uint32 =
        compareSpans(finding.span, request) === 0 || (related !== null && compareSpans(related, request) === 0) ? 1 : 0;
    for (let position: uint32 = first; position < rowCount(requests); position += 1) {
        appendRow(result, made.locate(rowAt(requests, position), lines));
    }
    return move(result);
}

export class Diagnostic {
    readonly detail: Detail;
    readonly primary: Location;
    readonly related: List<Location>;
    // Those that lead to the text with the finding. Empty for a finding in a source.
    readonly applications: List<LocatedApplication>;

    constructor(finding: Finding, lines: SourceIndex, made: MadePlaces, requests: List<Span> | null) {
        this.detail = finding.detail;
        this.primary = made.locate(finding.span, lines);
        this.related = relatedLocations(finding, lines, made, requests);
        this.applications = made.applications(finding.span, lines, finding.applications);
    }
}

// In the order in which they are shown. There is at least one.
export class Diagnostics {
    readonly rows: List<Diagnostic>;

    constructor(rows: owned<List<Diagnostic>>) {
        this.rows = move(rows);
    }
}
