/** [lld]
 * Owns: `LimitRow`, `TrailRow`
 * Excludes: charging
 */

import { design } from "../design.js";
import type { Extent } from "../base/text/units.js";
import type { TextPlace } from "../diagnostics/location.js";
import type { LimitIssue } from "../diagnostics/refusal.js";
import { type uint32 } from "../platform/core.js";
import type { ByteWidth } from "../platform/input.js";
import type { RefusalKind } from "../platform/vocabulary.js";
import { type List } from "../platform/list.js";
import type { ModuleKey } from "../source/project.js";
import { TextRow } from "./diagnostic.js";

export class TrailRow {
    readonly instance: string | null;
    readonly module: string | null;
    readonly start: uint32 | null;
    readonly end: uint32 | null;
    readonly text: TextRow | null;

    constructor(key: ModuleKey | null, extent: Extent | null, inside: TextPlace | null) {
        design();
    }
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
        design();
    }
}
