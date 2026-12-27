import type { FieldName } from "../layout/class.js";
import { createList, type List } from "@platform/list";
import { Bounds } from "./arguments.js";
import { Markers } from "../layout/attributes.js";
import { Links } from "./links.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import type { Entry } from "@program/rows/boundary";

// What the caller selects. For an application the list of entries is empty.
export class RustOptions {
    entries: IdList<Entry>;
    bounds: Bounds;
    loops: List<uint32>;
    fields: List<FieldName>;
    classes: Links;
    links: Links;
    markers: Markers;
    test: boolean;

    constructor() {
        this.bounds = new Bounds();
        this.test = false;
        this.markers = new Markers();
        this.loops = createList<uint32>();
        this.fields = createList<FieldName>();
        this.classes = new Links();
        this.links = new Links();
        this.entries = new IdList<Entry>();
    }

    select(this: mut<RustOptions>, entry: uint32): void { this.entries.append(new Id<Entry>(entry)); }
}
