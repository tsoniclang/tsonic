import type { Form } from "./signatures";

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
    path: string;
    fields: { source: string; native: string; type: string; storage: string }[];
    conversions: string[];
    proven: Set<string>;
    cloneOn: uint32[];
    requiresDuring: uint32[];
    traits: string[];
    bounds: string[];
    inputs: string[];
    names: string[];
    parameters: string[];
    arguments: string[];
    result: string;
    immediate: string;
    error: string;
    plain: boolean;
    requiresLoop: boolean;
    waits: boolean;
    receiver: boolean;
    unsafe: boolean;

    constructor(path: string) {
        this.path = path;
        this.fields = [];
        this.conversions = [];
        this.proven = new Set<string>();
        this.cloneOn = [];
        this.requiresDuring = [];
        this.traits = [];
        this.bounds = [];
        this.inputs = [];
        this.names = [];
        this.parameters = [];
        this.arguments = [];
        this.result = "";
        this.immediate = "none";
        this.error = "none";
        this.plain = false;
        this.requiresLoop = false;
        this.waits = false;
        this.receiver = false;
        this.unsafe = false;
    }

    copy(): Link {
        let link = new Link(this.path);
        for (const field of this.fields) {
            link.fields.add({ source: field.source, native: field.native, type: field.type, storage: field.storage });
        }
        for (const value of this.conversions) {
            link.conversions.add(value);
        }
        for (const fact of this.proven) {
            link.proven.add(fact);
        }
        for (const index of this.cloneOn) {
            link.cloneOn.add(index);
        }
        for (const index of this.requiresDuring) {
            link.requiresDuring.add(index);
        }
        for (const trait of this.traits) {
            link.traits.add(trait);
        }
        for (const value of this.bounds) {
            link.bounds.add(value);
        }
        for (const value of this.inputs) {
            link.inputs.add(value);
        }
        for (const value of this.names) {
            link.names.add(value);
        }
        for (const value of this.parameters) {
            link.parameters.add(value);
        }
        for (const value of this.arguments) {
            link.arguments.add(value);
        }
        link.result = this.result;
        link.immediate = this.immediate;
        link.error = this.error;
        link.plain = this.plain;
        link.requiresLoop = this.requiresLoop;
        link.waits = this.waits;
        link.receiver = this.receiver;
        link.unsafe = this.unsafe;
        return move(link);
    }
}

export class InputShape implements Copy {
    readonly text: string | null;
    readonly kind: string | null;

    constructor(text: string | null, kind: string | null) {
        this.text = text;
        this.kind = kind;
    }
}

export class Item {
    readonly id: string;
    readonly name: string;
    readonly path: string;
    readonly owner: string;
    text: string;
    type: boolean;
    equality: boolean;
    field: string;
    fieldForm: string;
    pointer: boolean;
    dependencies: string[];
    facts: Fact[];
    nativeFile: boolean;
    link: Link;
    reason: string;
    signature: InputShape[] | null;

    constructor(instance: string, name: string, path: string, owner: string) {
        this.id = instance + "::" + path;
        this.name = name;
        this.path = path;
        this.owner = owner;
        this.text = "";
        this.type = false;
        this.equality = false;
        this.field = "";
        this.fieldForm = "direct";
        this.pointer = false;
        this.dependencies = [];
        this.facts = [];
        this.nativeFile = false;
        this.link = new Link(path);
        this.reason = "";
        this.signature = null;
    }

    requiresForm(this: mut<Item>, form: Form): void {
        if (form.pointer) {
            this.pointer = true;
        }
        this.requiresTypes(form.dependencies);
    }

    requiresTypes(this: mut<Item>, paths: string[]): void {
        for (const path of paths) {
            this.dependencies.add(path);
        }
    }

    whole(this: mut<Item>, name: string, value: string): void {
        this.facts.add(new Fact("whole", 0, name, value, ""));
    }

    // Only concrete std file operations over borrowed data. In particular
    // an unclosed AsRef implementation could call back into the program.
    private closedFileOperation(): boolean {
        if (!this.id.startsWith("std#") || !this.path.startsWith("std::fs::")) {
            return false;
        }
        if (this.link.unsafe || this.link.waits || this.link.receiver || this.link.parameters.count !== 0) {
            return false;
        }
        if (this.link.inputs.count === 0 || this.link.conversions.count !== this.link.inputs.count + 1) {
            return false;
        }
        for (let i: uint32 = 0; i < this.link.inputs.count; i += 1) {
            const text = this.link.inputs[i];
            const conversion = this.link.conversions[i];
            if (text === "string" && conversion === "str") {
                continue;
            }
            if (text === "Slice<uint8>" && conversion === "&") {
                continue;
            }
            return false;
        }
        return true;
    }

    operation(this: mut<Item>, fails: boolean): void {
        this.whole("fails", fails ? "yes" : "no");
        if (this.nativeFile) {
            return;
        }
        for (const fact of this.facts) {
            if (fact.name === "guard" || fact.name === "region") {
                return;
            }
        }
        this.whole("reenters", this.closedFileOperation() ? "no" : "yes");
        this.whole("thread", "any");
        if (!this.link.unsafe) {
            this.whole("requires", "nothing");
        }
    }
}

export class Omission {
    readonly id: string;
    readonly owner: string;
    readonly name: string;
    readonly reason: string;
    readonly signature: InputShape[] | null;
    constructor(row: Item) {
        const shape: borrow<InputShape[] | null> = row.signature;
        if (shape === null) {
            this.signature = null;
        } else {
            let inputs: InputShape[] = [];
            for (const input of shape) {
                inputs.add(input);
            }
            this.signature = move(inputs);
        }
        this.id = row.id;
        this.owner = row.owner;
        this.name = row.name;
        this.reason = row.reason;
    }
}

export class Reference {
    // No request is needed when the defining item is already selected.
    readonly module: string | null;
    readonly name: string;
    readonly id: string;
    readonly exported: boolean;
    constructor(module: string | null, name: string, id: string, exported: boolean) {
        this.module = module;
        this.name = name;
        this.id = id;
        this.exported = exported;
    }
}

export class Forward {
    readonly name: string;
    readonly module: string;
    readonly target: string;
    readonly exported: boolean;
    local: boolean;

    readonly exposed: string;
    constructor(name: string, path: string, exported: boolean, exposed: string) {
        this.exposed = exposed;
        let parts = path.split("::");
        this.target = parts.pop() ?? "";
        this.module = parts.join("::");
        this.name = name;
        this.exported = exported;
        this.local = !exported;
    }
}

export class Crate implements Copy {
    readonly name: string;
    readonly version: string;
    readonly checksum: string;

    constructor(name: string, version: string, checksum: string) {
        this.name = name;
        this.version = version;
        this.checksum = checksum;
    }
}

export class Library {
    standards: Map<string, string>;
    crate: Crate | null;
    references: Reference[];
    redirect: string;
    forwards: Forward[];
    error: string;
    code: string;
    instance: string;
    module: string;
    content: string;
    items: Item[];
    omissions: Omission[];

    constructor(module: string) {
        this.standards = new Map<string, string>();
        this.module = module;
        this.crate = null;
        this.instance = "";
        this.content = "";
        this.error = "";
        this.code = "";
        this.items = [];
        this.omissions = [];
        this.references = [];
        this.redirect = "";
        this.forwards = [];
    }

    add(this: mut<Library>, item: owned<Item>): void {
        if (item.reason.isEmpty) {
            this.items.add(move(item));
        } else {
            this.omissions.add(new Omission(item));
        }
    }
}
