import { move, type owned, type uint32 } from "../platform/core.js";
import type { ByteWidth } from "../platform/input.js";
import type { RefusalKind } from "../platform/vocabulary.js";
import type { Charge } from "./charge.js";
import type { Budget } from "./dimensions.js";

export class Usage {
    readonly dimension: Budget;
    readonly used: uint32;
    readonly ceiling: uint32;

    constructor(dimension: Budget, used: uint32, ceiling: uint32) {
        this.dimension = dimension;
        this.used = used;
        this.ceiling = ceiling;
    }
}

export class LimitIssue {
    readonly reason: RefusalKind;
    readonly usage: Usage;
    readonly requested: ByteWidth;
    readonly charge: Charge;

    private constructor(reason: RefusalKind, usage: owned<Usage>, requested: ByteWidth, charge: owned<Charge>) {
        this.reason = reason;
        this.usage = move(usage);
        this.requested = requested;
        this.charge = move(charge);
    }

    // The target cannot represent the request.
    static capacity(usage: owned<Usage>, request: ByteWidth, charge: owned<Charge>): LimitIssue {
        return new LimitIssue("capacity", move(usage), request, move(charge));
    }

    static budget(usage: owned<Usage>, request: ByteWidth, charge: owned<Charge>): LimitIssue {
        return new LimitIssue("budget", move(usage), request, move(charge));
    }
}
