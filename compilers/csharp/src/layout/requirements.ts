import type { Adapter } from "../tree/binding.js";
import { NativeFields } from "../tree/item.js";
import type { SourceSite } from "@program/rows/program";
import { Runtime } from "../tree/catalog.js";
import { Invoke, Reference, View, type Expression } from "../tree/expression.js";

export class DispatchRequest {
    readonly type: uint32;
    readonly slot: uint32;
    readonly site: SourceSite;
    readonly descriptor: boolean;

    constructor(type: uint32, slot: uint32, site: SourceSite, descriptor: boolean) {
        this.type = type;
        this.slot = slot;
        this.site = site;
        this.descriptor = descriptor;
    }
}

export class Requirements {
    runtime: Runtime;
    boxes: Set<uint32>;
    constants: Set<uint32>;
    dispatches: DispatchRequest[];
    callbacks: DispatchRequest[];
    required: NativeFields;
    retained: Map<uint32, uint32>;
    raw: Set<uint32>;
    loads: Set<uint32>;
    stores: Set<uint32>;

    constructor() {
        this.runtime = new Runtime();
        this.boxes = new Set<uint32>();
        this.constants = new Set<uint32>();
        this.dispatches = [];
        this.callbacks = [];
        this.required = new NativeFields();
        this.retained = new Map<uint32, uint32>();
        this.raw = new Set<uint32>();
        this.loads = new Set<uint32>();
        this.stores = new Set<uint32>();
    }

    record(this: mut<Requirements>, value: Expression, site: SourceSite, descriptor: boolean): void {
        this.runtime.expression(value);
        if (is<Invoke>(value) && value.native) {
            const count: uint32 = this.retained.get(value.method) ?? 0;
            this.retained.set(value.method, count + 1);
        }
        if (is<Reference>(value) && value.constant) {
            this.constants.insert(value.slot);
        } else if (is<View>(value) && value.own && !value.type.view) {
            this.boxes.insert(value.concrete);
        } else if (is<Invoke>(value)) {
            const slot = value.slot;
            if (slot !== null) {
                this.dispatches.push(new DispatchRequest(value.method, slot, site, descriptor));
            }
        }
    }

    adapter(this: mut<Requirements>, row: Adapter, site: SourceSite): void {
        this.runtime.adapter(row);
        if (
            (row.access === "raw" && row.values.len() !== 0) ||
            row.operation === "Pin" ||
            row.operation === "CopyPrefix" ||
            row.operation === "Offset" ||
            row.operation === "Load" ||
            row.operation === "Store"
        ) {
            this.raw.insert(row.values[0]);
            if (row.operation === "Load") {
                this.loads.insert(row.values[0]);
            } else if (row.operation === "Store") {
                this.stores.insert(row.values[0]);
            }
        }
        if (row.impossible) {
            return;
        }
        for (const input of row.inputs) {
            const id = input.callback;
            if (id !== null && input.conversion === "Method") {
                this.callbacks.push(new DispatchRequest(id, 0, site, false));
            }
        }
    }
}
