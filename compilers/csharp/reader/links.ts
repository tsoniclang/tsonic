import type { ConditionEvidence } from "@source/conditions";

export class Fact {
    readonly subject: string;
    readonly position: uint32;
    readonly name: string;
    readonly value: string;
    readonly other: string;
    constructor(subject: string, position: uint32, name: string, value: string, other: string) {
        this.subject = subject;
        this.position = position;
        this.name = name;
        this.value = value;
        this.other = other;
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
    defaults: uint32;
    constructor(assembly: string, owner: string, name: string, method: uint32) {
        this.assembly = assembly;
        this.owner = owner;
        this.name = name;
        this.method = method;
        this.access = "method";
        this.field = 0;
        this.sites = 0;
        this.references = [];
        this.signature = "";
        this.conversions = [];
        this.outputs = [];
        this.result = "";
        this.waits = false;
        this.instance = false;
        this.exclusive = false;
        this.raw = false;
        this.defaults = 0;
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
    condition: ConditionEvidence | null;
    facts: Fact[];
    link: Link;
    reason: string;
    constructor(link: owned<Link>) {
        this.id = link.assembly + "::" + link.owner + "::" + link.name;
        this.name = link.name;
        this.link = move(link);
        this.text = "";
        this.owner = "";
        this.key = "";
        this.forms = [];
        this.returns = "";
        this.arity = 0;
        this.rank = 0;
        this.vectors = false;
        this.type = false;
        this.condition = null;
        this.facts = [];
        this.reason = "";
    }
    whole(this: mut<Item>, name: string, value: string): void {
        this.facts.push(new Fact("whole", 0, name, value, ""));
    }
}
