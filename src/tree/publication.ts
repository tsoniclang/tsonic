import type { Transport } from "./binding.js";

export class Publication {
    readonly module: string;
    readonly method: string;
    readonly owner: string;
    readonly id: uint32;
    readonly result: Transport;
    inputs: Transport[];
    fails: boolean;
    waits: boolean;

    constructor(module: string, method: string, owner: string, id: uint32, result: Transport) {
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
