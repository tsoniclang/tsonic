/** [lld]
 * Data and work: Usage, reason, requested amount and charge of the first refusal
 * Excludes: subsequent failures
 */

import { design } from "../design.js";
import { type owned, type uint32 } from "../platform/core.js";
import type { ByteWidth } from "../platform/input.js";
import type { RefusalKind } from "../platform/vocabulary.js";
import type { Extents } from "../source/catalog.js";
import type { Span } from "../source/span.js";
import type { Charge } from "./charge.js";
import type { Budget } from "./dimensions.js";
import type { MadePlaces } from "./made.js";

export class Usage {
    readonly dimension: Budget;
    readonly used: uint32;
    readonly ceiling: uint32;

    constructor(dimension: Budget, used: uint32, ceiling: uint32) {
        design();
    }
}

export class LimitIssue {
    readonly reason: RefusalKind;
    readonly usage: Usage;
    readonly requested: ByteWidth;
    readonly charge: Charge;

    private constructor(reason: RefusalKind, usage: owned<Usage>, requested: ByteWidth, charge: owned<Charge>) {
        design();
    }

    shown(this: owned<LimitIssue>, place: Span | null, made: MadePlaces, places: Extents): LimitIssue {
        design();
    }

    static capacity(usage: owned<Usage>, request: ByteWidth, charge: owned<Charge>): LimitIssue {
        design();
    }

    static budget(usage: owned<Usage>, request: ByteWidth, charge: owned<Charge>): LimitIssue {
        design();
    }
}
