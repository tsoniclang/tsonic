import type { Form } from "./signatures";

export function standardInstance(instance: string, name: string): boolean {
    return instance.startsWith(name + "@" + name + "#");
}

export class Fact {
    readonly subject: string;
    readonly position: uint32;
    readonly name: string;
    readonly value: string;
    readonly other: string;

    constructor(
        subject: owned<string>,
        position: uint32,
        name: owned<string>,
        value: owned<string>,
        other: owned<string>,
    ) {
        this.subject = subject;
        this.position = position;
        this.name = name;
        this.value = value;
        this.other = other;
    }
}

export class Link {
    path: string;
    // The name of the type in Rust. A re-export can give the path another one.
    home: string;
    fields: { source: string; native: string; type: string; storage: string }[];
    conversions: string[];
    addressForms: string[];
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
    waits: boolean;
    receiver: boolean;
    unsafe: boolean;

    constructor(path: owned<string>) {
        this.path = path;
        this.home = "";
        this.fields = [];
        this.conversions = [];
        this.addressForms = [];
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
        this.waits = false;
        this.receiver = false;
        this.unsafe = false;
    }

    copy(): Link {
        let link = new Link(this.path);
        link.home = this.home;
        for (const field of this.fields) {
            link.fields.push({ source: field.source, native: field.native, type: field.type, storage: field.storage });
        }
        for (const value of this.conversions) {
            link.conversions.push(value);
        }
        for (const id of this.addressForms) {
            link.addressForms.push(id);
        }
        for (const fact of this.proven) {
            link.proven.insert(fact);
        }
        for (const index of this.cloneOn) {
            link.cloneOn.push(index);
        }
        for (const index of this.requiresDuring) {
            link.requiresDuring.push(index);
        }
        for (const trait of this.traits) {
            link.traits.push(trait);
        }
        for (const value of this.bounds) {
            link.bounds.push(value);
        }
        for (const value of this.inputs) {
            link.inputs.push(value);
        }
        for (const value of this.names) {
            link.names.push(value);
        }
        for (const value of this.parameters) {
            link.parameters.push(value);
        }
        for (const value of this.arguments) {
            link.arguments.push(value);
        }
        link.result = this.result;
        link.immediate = this.immediate;
        link.error = this.error;
        link.plain = this.plain;
        link.waits = this.waits;
        link.receiver = this.receiver;
        link.unsafe = this.unsafe;
        return move(link);
    }
}

export class InputShape implements Copy {
    readonly text: string | null;
    readonly kind: string | null;

    constructor(text: owned<string | null>, kind: owned<string | null>) {
        this.text = text;
        this.kind = kind;
    }
}

// The authored contract and an ordinary import can select the same Rust link.
export class Binding implements Copy {
    readonly id: string;
    readonly owner: string | null;
    readonly name: string;
    readonly form: string;
    readonly arity: uint32;

    constructor(id: string, owner: owned<string | null>, name: owned<string>, form: owned<string>, arity: uint32) {
        this.id = id + "#binding";
        this.owner = owner;
        this.name = name;
        this.form = form;
        this.arity = arity;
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
    binding: Binding | null;
    constructs: boolean;
    link: Link;
    bindingOnly: string;
    reason: string;
    signature: InputShape[] | null;

    constructor(instance: string, name: owned<string>, path: owned<string>, owner: owned<string>) {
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
        this.binding = null;
        this.constructs = false;
        this.link = new Link(path);
        this.bindingOnly = "";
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
            this.dependencies.push(path);
        }
    }

    whole(this: mut<Item>, name: string, value: string): void {
        this.facts.push(new Fact("whole", 0, name, value, ""));
    }

    // Only concrete std file operations over borrowed data. In particular
    // an unclosed AsRef implementation could call back into the program.
    private closedFileOperation(): boolean {
        if (!standardInstance(this.id, "std") || !this.path.startsWith("std::fs::")) {
            return false;
        }
        if (this.link.unsafe || this.link.waits || this.link.receiver || this.link.parameters.len() !== 0) {
            return false;
        }
        if (this.link.inputs.len() === 0 || this.link.conversions.len() !== this.link.inputs.len() + 1) {
            return false;
        }
        for (let i: uint32 = 0; i < this.link.inputs.len(); i += 1) {
            const text: borrow<string> = this.link.inputs[i];
            const conversion: borrow<string> = this.link.conversions[i];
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
        let stated = this.link.unsafe;
        let region = false;
        for (const fact of this.facts) {
            stated = stated || fact.name === "requires";
            region = region || fact.name === "region";
        }
        if (!stated) {
            this.whole("requires", "nothing");
        }
        if (region) {
            return;
        }
        this.whole("reenters", this.closedFileOperation() ? "no" : "yes");
        this.whole("thread", "any");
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
                inputs.push(input);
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
    constructor(module: owned<string | null>, name: owned<string>, id: owned<string>, exported: boolean) {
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
    constructor(name: owned<string>, path: string, exported: boolean, exposed: owned<string>) {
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

    constructor(name: owned<string>, version: owned<string>, checksum: owned<string>) {
        this.name = name;
        this.version = version;
        this.checksum = checksum;
    }
}

export class Library {
    nativeFile: boolean;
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

    constructor(module: owned<string>) {
        this.nativeFile = false;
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
        if (item.reason.isEmpty() || (this.nativeFile && item.binding !== null)) {
            this.items.push(move(item));
        } else {
            this.omissions.push(new Omission(item));
        }
    }
}
