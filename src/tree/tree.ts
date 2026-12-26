import type { Routine, Variable } from "./routine.js";
import type { Type } from "./type.js";

export class Dispatch {
    readonly id: uint32;
    readonly result: Type;
    inputs: Variable[];
    targets: uint32[];
    environments: Set<uint32>;

    constructor(id: uint32, result: Type) {
        this.id = id;
        this.result = result;
        this.inputs = [];
        this.targets = [];
        this.environments = new Set<uint32>();
    }
}

export class Tree {
    methods: Routine[];
    dispatches: Dispatch[];
    constructor() { this.methods = []; this.dispatches = []; }
}
