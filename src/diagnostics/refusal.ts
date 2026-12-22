import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import { move, type owned, type uint32 } from "../platform/core.js";
import type { ByteWidth } from "../platform/input.js";
import type { Dimension, RefusalKind } from "../platform/vocabulary.js";
import type { Charge } from "./charge.js";
import type { Budget } from "./dimensions.js";
import { ChargeSite } from "./site.js";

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

class Refusal {
    readonly reason: RefusalKind;
    readonly usage: Usage;
    readonly requested: ByteWidth;
    readonly site: Charge;

    constructor(reason: RefusalKind, usage: owned<Usage>, requested: ByteWidth, site: owned<Charge>) {
        this.reason = reason;
        this.usage = move(usage);
        this.requested = requested;
        this.site = move(site);
    }
}

export class LimitIssue {
    private readonly slot: PrivateRecord<Refusal>;

    private constructor(refusal: owned<Refusal>) {
        this.slot = storeRecord("LimitIssue", move(refusal));
        this.attach();
    }

    static capacity(usage: owned<Usage>, request: ByteWidth, site: owned<Charge>): LimitIssue {
        return new LimitIssue(new Refusal("capacity", move(usage), request, move(site)));
    }

    static budget(usage: owned<Usage>, request: ByteWidth, site: owned<Charge>): LimitIssue {
        return new LimitIssue(new Refusal("budget", move(usage), request, move(site)));
    }

    private attach(): void { attachRecord(this, this.slot); }

    kind(): RefusalKind { return readRecord(this, this.slot, "LimitIssue").reason; }
    dimension(): Dimension { return readRecord(this, this.slot, "LimitIssue").usage.dimension.name; }
    used(): uint32 { return readRecord(this, this.slot, "LimitIssue").usage.used; }
    requested(): ByteWidth { return readRecord(this, this.slot, "LimitIssue").requested; }
    ceiling(): uint32 { return readRecord(this, this.slot, "LimitIssue").usage.ceiling; }

    site(): ChargeSite {
        const view = readRecord(this, this.slot, "LimitIssue");
        return new ChargeSite(view.site, view.site.depth());
    }
}
