import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { borrow, owned, uint32 } from "../platform/core.js";
import type { Operation } from "../platform/vocabulary.js";
import type { ModuleKey } from "../source/project.js";
import type { Span } from "../source/span.js";
import type { Charge } from "./charge.js";

class ChargeSiteFields {
    readonly charge: borrow<Charge>;
    readonly position: uint32;

    constructor(charge: Charge, position: owned<uint32>) {
        this.charge = charge;
        this.position = position;
    }
}

export class ChargeSite {
    private readonly slot: PrivateRecord<ChargeSiteFields>;

    constructor(charge: Charge, position: owned<uint32>) {
        this.slot = storeRecord("ChargeSite", new ChargeSiteFields(charge, position));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    key(): ModuleKey | null {
        const view = readRecord(this, this.slot, "ChargeSite");
        return view.charge.key(view.position);
    }

    span(): Span | null {
        const view = readRecord(this, this.slot, "ChargeSite");
        return view.charge.span(view.position);
    }

    request(): ChargeSite | null {
        const view = readRecord(this, this.slot, "ChargeSite");
        return view.position === 0 ? null : new ChargeSite(view.charge, view.position - 1);
    }

    operation(): Operation { return readRecord(this, this.slot, "ChargeSite").charge.operation(); }
}
