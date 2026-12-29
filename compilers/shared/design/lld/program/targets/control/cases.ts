/** [lld]
 * Owns: Classify retained answers for a region
 * Excludes: Changing the selected answer
 */

import { design } from "../../../design.js";
import { IdList } from "../../../base/identity/list.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import type { Possible, Start, StartId } from "../../../core/bodies/release.js";
import { type mut, type uint32 } from "../../../platform/core.js";
import { type List } from "../../../platform/list.js";

export class Case {
    readonly number: uint32;
    readonly answer: Possible;
    starts: IdList<Start>;

    constructor(number: uint32, answer: Possible) {
        design();
    }
}

export function include(
    cases: mut<List<Case>>,
    index: mut<PairIndex>,
    scope: uint32,
    start: StartId,
    answer: Possible,
): void {
    design();
}
