import { Scope } from "./find";
import { Assembly } from "./packages/assemblies";
import { Signature, Type } from "./packages/signatures";
import { Item, Link, SourceBinding } from "./links";
import { scalar } from "./forms";
import { Omission } from "./reasons";
import {
    changesOwner,
    parameter,
    methodItem,
    requireStaticUse,
    optional,
    variadic,
    Parameters,
    genericParameters,
} from "./signatures";

function objectInput(sig: Signature, omitted: uint32): boolean {
    let found = false;
    for (let i: uint32 = 0; i < sig.inputs.len() - omitted; i += 1) {
        const part: borrow<Type> = sig.inputs[i];
        if (part.name !== "System.Object" || part.reference) {
            continue;
        }
        if (found) {
            return false;
        }
        found = true;
    }
    return found;
}

export class Group {
    items: Item[];
    bindings: SourceBinding[];
    omissions: Omission[];
    private keys: Map<string, uint32>;
    constructor() {
        this.keys = new Map<string, uint32>();
        this.items = [];
        this.bindings = [];
        this.omissions = [];
    }

    add(this: mut<Group>, item: owned<Item>): void {
        const old = this.keys.get(item.key);
        if (old !== null) {
            const reason = `Overloads collapse to ${item.key} from ${this.items[old].link.signature} and ${item.link.signature}`;
            if (this.items[old].rank <= item.rank) {
                item.reason = reason;
            }
            if (this.items[old].rank >= item.rank) {
                this.items[old].reason = reason;
            }
            if (this.items[old].rank < item.rank) {
                this.items.push(move(item));
                return;
            }
        }
        this.keys.set(item.key, this.items.len());
        this.items.push(move(item));
    }

    defaultConstructor(this: mut<Group>, source: Assembly, path: string): void {
        for (const item of this.items) {
            if (item.link.name === ".ctor" && item.forms.len() === 0) {
                return;
            }
        }
        let item = new Item(new Link(source.id, path, ".ctor", 0));
        item.owner = source.id + "::" + path;
        item.link.signature = "32/0():System.Void";
        item.text = "constructor();";
        item.key = "constructor()";
        item.whole("thread", "any");
        item.whole("requires", "nothing");
        item.whole("fails", "no");
        this.add(move(item));
    }

    select(this: mut<Group>): void {
        let kept: Item[] = [];
        while (this.items.len() > 0) {
            const index = this.items.len() - 1;
            const best = this.keys.get(this.items[index].key);
            const keep = best !== null && best === index;
            let item = this.items.pop();
            if (keep && item !== null) {
                kept.push(move(item));
            }
        }
        this.items = move(kept);
    }

    private bind(this: mut<Group>, scope: Scope, path: string, method: uint32, name: string, sig: Signature): void {
        const source: borrow<Assembly> = scope.source;
        const constructor = name === ".ctor";
        const instance = !constructor && (sig.convention & 32) !== 0;
        const form = constructor ? "constructor" : instance ? "method" : "static";
        let link = new Link(source.id, path, name, method);
        link.signature = sig.native();
        link.instance = instance;
        link.exclusive = instance && changesOwner(source, method);
        link.raw = source.raw;
        if (source.raw && sig.generic === 1 && link.signature.contains("*<M0>")) {
            if (genericParameters(source, method, 1) !== "<M0 extends Plain>") {
                throw new Error("A generic pointer requires an unmanaged element");
            }
            link.result = "GenericPointer";
        }
        link.requiresUnsafe = source.attrs.has(method * 32, "System.Diagnostics.CodeAnalysis.RequiresUnsafeAttribute");
        const exported = constructor ? "constructor" : name;
        for (let i: uint32 = 0; i < this.bindings.len(); i += 1) {
            let family: mut<SourceBinding> = this.bindings[i];
            if (family.name === exported && family.form === form && family.arity === sig.inputs.len()) {
                family.alternatives.push(move(link));
                return;
            }
        }
        this.bindings.push(new SourceBinding(scope.names.name(path), exported, form, sig.inputs.len(), move(link)));
    }

    read(this: mut<Group>, scope: Scope, owner: string, method: uint32, project: boolean): void {
        const source: borrow<Assembly> = scope.source;
        const name = source.doc.text(6, method, 3);
        try {
            requireStaticUse(source, method, name);
            const sig = new Signature(source.doc, method);
            if (project && (name === ".ctor" || (source.doc.get(6, method, 2) & 2048) === 0)) {
                this.bind(scope, owner, method, name, sig);
            }
            const count = optional(source, method, sig.inputs.len());
            const params = variadic(source, method, sig);
            for (let n: uint32 = 0; n <= count; n += 1) {
                const ordinary = methodItem(scope, owner, method, sig, new Parameters(n, null));
                const offer = ordinary.vectors && !params;
                this.add(move(ordinary));
                if (objectInput(sig, n)) {
                    let handles = new Parameters(n, null);
                    handles.objectInput = true;
                    this.add(methodItem(scope, owner, method, sig, move(handles)));
                }
                if (offer) {
                    let lists = new Parameters(n, null);
                    lists.lists = true;
                    this.add(methodItem(scope, owner, method, sig, move(lists)));
                }
            }
            if (params) {
                for (let n: uint32 = 0; n <= 9; n += 1) {
                    this.add(methodItem(scope, owner, method, sig, new Parameters(1, n)));
                }
            }
        } catch (error) {
            const id = source.id + "::" + owner;
            let row = new Omission(`${id}::${name}#${method}`, id, name, error.message);
            try {
                const sig = new Signature(source.doc, method);
                if (optional(source, method, sig.inputs.len()) === 0 && !variadic(source, method, sig)) {
                    row.forms = knownInputs(source, method, sig);
                }
            } catch {
                /* No reliable signature, keep a name-only omission. */
            }
            this.omissions.push(move(row));
        }
    }
}

// Preserve input count and known categories even when the native operation
// has no complete description. A hidden out parameter consumes no argument.
function knownInputs(source: Assembly, method: uint32, sig: Signature): string[] {
    let forms: string[] = [];
    for (let i: uint32 = 0; i < sig.inputs.len(); i += 1) {
        const type: borrow<Type> = sig.inputs[i];
        const row = parameter(source.doc, method, i + 1);
        if (type.reference && row !== 0 && (source.doc.get(8, row, 0) & 3) === 2) {
            continue;
        }
        const name = scalar(type.name);
        if (type.value && name.isEmpty() && !type.name.startsWith("System.Nullable")) {
            forms.push("#object");
        } else if (name === "string") {
            forms.push("string | null");
        } else if (!name.isEmpty()) {
            forms.push(name);
        } else {
            forms.push("");
        }
    }
    return move(forms);
}
