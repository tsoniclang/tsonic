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
    readonly descriptor: boolean;

    constructor(type: uint32, slot: uint32 | null, site: SourceSite, descriptor: boolean) {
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
    /** [lld] Count native invocations by adapter id when recording expressions. Discount a call-local use once. Only raw View and Edit consume the remaining count. */
    retained: Map<uint32, uint32>;
    /** [lld] Element types needed by native operations and their actual load or store directions. */
    raw: Set<uint32>;
    loads: Set<uint32>;
    stores: Set<uint32>;

    /** [lld] Register the adapter's runtime, callback dispatch and imported delegate requirements at the binding site. */
    adapter(this: mut<Requirements>, row: Adapter, site: SourceSite): void {
        design();
    }

    constructor() {
        design();
    }

    /** [lld] Forward the selected descriptor bit of the native invocation result on the dispatch request. The written call and table share one result convention. The built-in executor callbacks have fixed value results. */
    record(this: mut<Requirements>, value: Expression, site: SourceSite, descriptor: boolean): void {
        design();
    }
}
