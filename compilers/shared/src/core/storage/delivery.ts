import type { TypeId } from "../../types/rows/type-rows.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { InstanceKey } from "./key.js";
import type { Run, ProgramPool } from "./run.js";

// A class that is seen through an interface: one function for each position of the interface.
export class Delivery implements ImplicitlyCopyable {
    readonly concrete: TypeId;
    readonly seen: TypeId;
    readonly functions: Run<InstanceKey, ProgramPool>;

    constructor(concrete: TypeId, seen: TypeId, functions: Run<InstanceKey, ProgramPool>) {
        this.concrete = concrete;
        this.seen = seen;
        this.functions = functions;
    }
}
