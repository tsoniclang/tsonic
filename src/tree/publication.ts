import type { Transport } from "./binding.js";

export class Publication {
    readonly module: string;
    readonly method: string;
    native: string;
    readonly owner: string;
    readonly id: uint32;
    readonly result: Transport;
    inputs: Transport[];
    parameters: string[];
    types: PublicType[];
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
        this.parameters = [];
        this.types = [];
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

export class PublicType {
    readonly name: string;
    readonly category: string;
    readonly code: string;
    readonly extended: boolean;
    source: string | null;
    instance: string;
    start: uint32;
    parts: string[];
    aliases: string[];
    constructor(name: string, category: string, code: string, extended: boolean) {
        this.name = name;
        this.category = category;
        this.code = code;
        this.extended = extended;
        this.source = null;
        this.instance = "";
        this.start = 0;
        this.parts = [];
        this.aliases = [];
    }
    copy(): PublicType {
        let row = new PublicType(this.name, this.category, this.code, this.extended);
        row.source = this.source;
        row.instance = this.instance;
        row.start = this.start;
        for (const part of this.parts) row.parts.add(part);
        for (const alias of this.aliases) row.aliases.add(alias);
        return move(row);
    }
}
