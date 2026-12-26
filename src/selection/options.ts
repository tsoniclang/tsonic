import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import type { Entry } from "@program/rows/boundary";

// What the caller selects. For an application the list of entries is empty.
export class RustOptions {
    entries: IdList<Entry>;

    constructor() {
        this.entries = new IdList<Entry>();
    }

    select(this: mut<RustOptions>, entry: uint32): void { this.entries.append(new Id<Entry>(entry)); }
}
