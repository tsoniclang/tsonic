import type { Variable } from "./routine.js";
import type { Type } from "./type.js";

export class Publication {
    readonly module: string;
    readonly method: string;
    readonly owner: string;
    readonly id: uint32;
    readonly result: Type;
    inputs: Variable[];
    fails: boolean;
    waits: boolean;

    constructor(module: string, method: string, owner: string, id: uint32, result: Type) {
        this.module = module;
        this.method = method;
        this.owner = owner;
        this.id = id;
        this.result = result;
        this.inputs = [];
        this.fails = false;
        this.waits = false;
    }
}
