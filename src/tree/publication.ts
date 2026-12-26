import type { Transport } from "./binding.js";

export class Publication {
    readonly module: string;
    readonly method: string;
    native: string;
    readonly owner: string;
    readonly id: uint32;
    readonly result: Transport;
    inputs: Transport[];
    shapes: Projection[];
    inlineTask: boolean;
    readResult: boolean;
    fails: boolean;
    waits: boolean;

    constructor(module: string, method: string, owner: string, id: uint32, result: Transport) {
        this.module = module;
        this.method = method;
        this.native = method;
        this.owner = owner;
        this.id = id;
        this.result = result;
        this.inputs = [];
        this.shapes = [];
        this.inlineTask = false;
        this.readResult = false;
        this.fails = false;
        this.waits = false;
    }
}

export class Projection {
    slot: Transport;
    fields: Transport[];
    names: string[];
    tags: uint32[];
    absent: boolean;
    constructor(slot: Transport) {
        this.slot = slot;
        this.fields = [];
        this.names = [];
        this.tags = [];
        this.absent = false;
    }
}
