import { IdList } from "../../../base/identity/list.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import type { Possible, Start, StartId } from "../../../core/bodies/release.js";
import { type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, editRow, type List, rowCount } from "../../../platform/list.js";

// A route id includes the destination and its arrival, even for empty work.
export class Case {
    readonly number: uint32;
    readonly answer: Possible;
    starts: IdList<Start>;

    constructor(number: uint32, answer: Possible) {
        this.number = number;
        this.answer = answer;
        this.starts = new IdList<Start>();
    }
}

export function include(
    cases: mut<List<Case>>,
    index: mut<PairIndex>,
    scope: uint32,
    start: StartId,
    answer: Possible,
): void {
    const at = rowCount(cases);
    const saved = index.insert(scope, answer.route.position, at);
    if (saved === null) {
        appendRow(cases, new Case(at, answer));
    }
    editRow(cases, saved ?? at).starts.append(start);
}
