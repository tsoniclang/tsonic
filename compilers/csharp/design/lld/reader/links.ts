import { design } from "../design.js";

export class SourceBinding {
    readonly id: string;
    readonly owner: string | null;
    readonly name: string;
    readonly form: string;
    readonly arity: uint32;
    readonly link: Link;
    alternatives: Link[];
    fields: Map<string, string>;
    constructor(owner: string | null, name: string, form: string, arity: uint32, link: owned<Link>) {
        design();
    }
}

export class Fact {
    readonly subject: string;
    readonly position: uint32;
    readonly name: string;
    readonly value: string;
    readonly other: string;
    constructor(subject: string, position: uint32, name: string, value: string, other: string) {
        design();
    }
}

export class Link {
    readonly assembly: string;
    readonly owner: string;
    readonly name: string;
    readonly method: uint32;
    access: string;
    field: uint32;
    sites: uint32;
    references: string[];
    signature: string;
    conversions: string[];
    outputs: string[];
    result: string;
    waits: boolean;
    instance: boolean;
    exclusive: boolean;
    raw: boolean;
    requiresUnsafe: boolean;
    unmanaged: string;
    defaults: uint32;
    bindingId(): string {
        design();
    }
    constructor(assembly: string, owner: string, name: string, method: uint32) {
        design();
    }
}

export class Item {
    id: string;
    name: string;
    text: string;
    owner: string;
    key: string;
    forms: string[];
    returns: string;
    arity: uint32;
    rank: uint32;
    vectors: boolean;
    type: boolean;
    facts: Fact[];
    link: Link;
    reason: string;
    constructor(link: owned<Link>) {
        design();
    }
    whole(this: mut<Item>, name: string, value: string): void {
        design();
    }
}
