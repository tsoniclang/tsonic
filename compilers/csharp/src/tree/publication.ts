import type { ImplicitlyCopyable } from "@platform/core";
import type { Transport } from "./binding.js";

export class PublicRoot implements ImplicitlyCopyable {
    readonly instance: string;
    readonly module: string;
    constructor(instance: string, module: string) {
        this.instance = instance;
        this.module = module;
    }
}

export class Publication {
    readonly root: PublicRoot;
    readonly method: string;
    native: string;
    executor: string;
    readonly owner: string;
    readonly id: uint32;
    readonly result: Transport;
    inputs: Transport[];
    parameters: string[];
    types: PublicType[];
    shapes: Projection[];
    inlineTask: boolean;
    readResult: boolean;
    descriptorResult: boolean;
    fails: boolean;
    waits: boolean;

    constructor(root: PublicRoot, method: string, owner: string, id: uint32, result: Transport) {
        this.root = root;
        this.method = method;
        this.native = method;
        this.executor = "";
        this.owner = owner;
        this.id = id;
        this.result = result;
        this.inputs = [];
        this.parameters = [];
        this.types = [];
        this.shapes = [];
        this.inlineTask = false;
        this.readResult = false;
        this.descriptorResult = false;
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
    unionPattern: boolean;
    constructor(slot: Transport) {
        this.slot = slot;
        this.fields = [];
        this.names = [];
        this.tags = [];
        this.absent = false;
        this.unionPattern = false;
    }
}

export class PublicAlias implements ImplicitlyCopyable {
    readonly root: PublicRoot;
    readonly name: string;
    constructor(root: PublicRoot, name: string) {
        this.root = root;
        this.name = name;
    }
}

export class PublicType {
    readonly qualified: string;
    readonly name: string;
    readonly category: string;
    readonly code: string;
    readonly collided: boolean;
    source: string | null;
    instance: string;
    start: uint32;
    parts: string[];
    aliases: PublicAlias[];
    constructor(name: string, qualified: string, category: string, code: string, collided: boolean) {
        this.qualified = qualified;
        this.name = name;
        this.category = category;
        this.code = code;
        this.collided = collided;
        this.source = null;
        this.instance = "";
        this.start = 0;
        this.parts = [];
        this.aliases = [];
    }
    copy(): PublicType {
        let row = new PublicType(this.name, this.qualified, this.category, this.code, this.collided);
        row.source = this.source;
        row.instance = this.instance;
        row.start = this.start;
        for (const part of this.parts) {
            row.parts.push(part);
        }
        for (const alias of this.aliases) {
            row.aliases.push(alias);
        }
        return move(row);
    }
}
