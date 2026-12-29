import { design } from "../../design.js";
/** [lld] Collect requests at native node construction, before moving the value into its routine. */
import type { SourceSite } from "@program/rows/program";
import type { Adapter } from "../tree/binding.js";
import { NativeFields } from "../tree/item.js";
import { Runtime } from "../tree/catalog.js";
import { Invoke, Reference, View, type Expression } from "../tree/expression.js";

export class DispatchRequest {
    readonly type: uint32;
    readonly slot: uint32 | null;
    readonly site: SourceSite;

    constructor(type: uint32, slot: uint32 | null, site: SourceSite) {
        design();
    }
}

export class Requirements {
    runtime: Runtime;
    boxes: Set<uint32>;
    constants: Set<uint32>;
    dispatches: DispatchRequest[];
    callbacks: DispatchRequest[];
    imported: Set<uint32>;
    required: NativeFields;

    /** [lld] Register the adapter's runtime, callback dispatch and imported delegate requirements at the binding site. */
    adapter(this: mut<Requirements>, row: Adapter, site: SourceSite): void {
        design();
    }

    constructor() {
        this.runtime = new Runtime();
        this.boxes = new Set<uint32>();
        this.constants = new Set<uint32>();
        this.dispatches = [];
    }

    record(this: mut<Requirements>, value: Expression, site: SourceSite): void {
        design();
    }
}
