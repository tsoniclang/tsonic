import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Transport } from "./binding.js";

export class PublicRoot implements ImplicitlyCopyable {
    readonly instance: string;
    readonly module: string;
    constructor(instance: string, module: string) {
        design();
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
        design();
    }
}

export class Projection {
    slot: Transport;
    fields: Transport[];
    names: string[];
    tags: uint32[];
    absent: boolean;
    /** [lld] The public conversion has disjoint by-value payloads. */
    unionPattern: boolean;
    constructor(slot: Transport) {
        design();
    }
}

export class PublicAlias implements ImplicitlyCopyable {
    readonly root: PublicRoot;
    readonly name: string;
    constructor(root: PublicRoot, name: string) {
        design();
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
        design();
    }
    copy(): PublicType {
        design();
    }
}
