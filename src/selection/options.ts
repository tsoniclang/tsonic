import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import type { Entry } from "@program/rows/boundary";
import { SuppliedLinks } from "./links.js";

// What the caller selects. For an application the list of entries is empty.
export class MojoOptions {
    entries: IdList<Entry>;
    links: SuppliedLinks;
    test: boolean;

    constructor() {
        this.entries = new IdList<Entry>();
        this.links = new SuppliedLinks();
        this.test = false;
    }

    select(this: mut<MojoOptions>, entry: uint32): void { this.entries.append(new Id<Entry>(entry)); }
}
