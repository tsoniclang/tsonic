import type { Extent } from "../base/text/units.js";
import type { Charge } from "../diagnostics/charge.js";
import type { TextPlace } from "../diagnostics/location.js";
import type { LimitIssue } from "../diagnostics/refusal.js";
import { move, type uint32 } from "../platform/core.js";
import type { ByteWidth } from "../platform/input.js";
import type { RefusalKind } from "../platform/vocabulary.js";
import { appendRow, createList, type List } from "../platform/list.js";
import type { ModuleKey } from "../source/project.js";
import { TextRow } from "./diagnostic.js";

// A fact is null if the limit was reached before a module or a place in it was known.
export class TrailRow {
    readonly instance: string | null;
    readonly module: string | null;
    readonly start: uint32 | null;
    readonly end: uint32 | null;
    // For a place in a text of `code`. The others are the place of the `code`.
    readonly text: TextRow | null;

    constructor(key: ModuleKey | null, extent: Extent | null, inside: TextPlace | null) {
        this.instance = key === null ? null : key.instance;
        this.module = key === null ? null : key.module;
        this.start = extent === null ? null : extent.start;
        this.end = extent === null ? null : extent.end;
        this.text = inside === null ? null : new TextRow(inside);
    }
}

// The place itself, then the requests that led there, from the last to the first.
function trailRows(charge: Charge): List<TrailRow> {
    let result = createList<TrailRow>();
    let position = charge.depth();
    appendRow(result, new TrailRow(charge.key(position), charge.extent(position), charge.inside(position)));
    while (position > 0) {
        position -= 1;
        appendRow(result, new TrailRow(charge.key(position), charge.extent(position), charge.inside(position)));
    }
    return move(result);
}

export class LimitRow {
    readonly kind: RefusalKind;
    readonly dimension: string;
    readonly used: uint32;
    readonly requested: ByteWidth;
    readonly ceiling: uint32;
    readonly operation: string;
    readonly trail: List<TrailRow>;

    constructor(issue: LimitIssue) {
        this.kind = issue.reason;
        this.dimension = issue.usage.dimension.name;
        this.used = issue.usage.used;
        this.requested = issue.requested;
        this.ceiling = issue.usage.ceiling;
        this.operation = issue.charge.operation();
        this.trail = trailRows(issue.charge);
    }
}
