import type { SourceSite } from "@program/rows/program";
import { Runtime } from "../tree/catalog.js";
import { Invoke, Reference, View, type Expression } from "../tree/expression.js";

export class DispatchRequest {
    readonly type: uint32;
    readonly slot: uint32 | null;
    readonly site: SourceSite;

    constructor(type: uint32, slot: uint32 | null, site: SourceSite) {
        this.type = type;
        this.slot = slot;
        this.site = site;
    }
}

export class Requirements {
    runtime: Runtime;
    boxes: Set<uint32>;
    constants: Set<uint32>;
    dispatches: DispatchRequest[];

    constructor() {
        this.runtime = new Runtime();
        this.boxes = new Set<uint32>();
        this.constants = new Set<uint32>();
        this.dispatches = [];
    }

    record(this: mut<Requirements>, value: Expression, site: SourceSite): void {
        this.runtime.expression(value);
        if (is<Reference>(value) && value.constant) {
            this.constants.insert(value.slot);
        } else if (is<View>(value) && value.own && !value.type.view) {
            this.boxes.insert(value.concrete);
        } else if (is<Invoke>(value) && !value.direct) {
            this.dispatches.push(new DispatchRequest(value.method, value.slot, site));
        }
    }
}
