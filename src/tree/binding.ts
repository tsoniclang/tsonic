import type { Variable } from "./routine.js";
import type { Type } from "./type.js";

// A single closed adapter. Its parameters use the same ABI as generated bodies.
export class Adapter {
    readonly id: uint32;
    readonly name: string;
    readonly result: Type;
    readonly fails: boolean;
    inputs: Variable[];
    constructor(id: uint32, name: string, result: Type, fails: boolean) {
        this.id = id;
        this.name = name;
        this.result = result;
        this.fails = fails;
        this.inputs = [];
    }
}
