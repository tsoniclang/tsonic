// LLD 06 §8. Identities for authored bindings. No signature or effect is inferred here.
import { DocFunction, DocModule, DocStruct } from "./document";
import { functionId } from "./homes";
import { Before, HandleLink, NativeLink } from "./links";

export class Binding implements Copy {
    readonly id: string;
    readonly owner: string | null;
    readonly name: string;
    readonly form: string;
    readonly arity: uint32;

    constructor(id: string, owner: string | null, name: string, form: string, arity: uint32) {
        this.id = id;
        this.owner = owner;
        this.name = name;
        this.form = form;
        this.arity = arity;
    }
}

// Formal slots include defaults. DocFunction already omits the constructor's output.
export class Bindings {
    entries: Binding[];
    links: NativeLink[];
    handles: HandleLink[];

    constructor() {
        this.entries = [];
        this.links = [];
        this.handles = [];
    }

    private call(this: mut<Bindings>, path: string, owner: string | null, row: DocFunction): void {
        const creating = owner !== null && row.name === "__init__";
        const form = owner === null ? "function" : creating ? "constructor" : row.fixed ? "static" : "method";
        const first: uint32 = form === "method" ? 1 : 0;
        if (row.waits || (first === 1 && (row.inputs.count === 0 || row.inputs[0].name !== "self"))) {
            return;
        }
        const home = owner === null ? path : `${path}.${owner}`;
        const id = functionId(home, row.signature, form);
        const name = creating ? "constructor" : row.name;
        this.entries.add(new Binding(id, owner, name, form, row.inputs.count - first));
        let link = new NativeLink(id, path, owner ?? "", row, new Before(0, false, ""));
        for (let i: uint32 = 0; i <= row.inputs.count; i += 1) {
            link.conversions.add("");
        }
        this.links.add(move(link));
    }

    private structure(this: mut<Bindings>, path: string, row: DocStruct): void {
        const handle = new HandleLink(path, row.name);
        this.handles.add(handle);
        this.entries.add(new Binding(handle.id, null, row.name, "class", 0));
        for (const method of row.functions) {
            if (!method.name.startsWith("_") || method.name === "__init__") {
                this.call(path, row.name, method);
            }
        }
    }

    describe(this: mut<Bindings>, home: DocModule, name: string): boolean {
        if (name.isEmpty || name.startsWith("_")) {
            return false;
        }
        for (const entry of this.entries) {
            if (entry.owner === null && entry.name === name) {
                return true;
            }
        }
        const start = this.entries.count;
        for (const row of home.structs) {
            if (row.name === name) {
                this.structure(home.path, row);
            }
        }
        for (const row of home.functions) {
            if (row.name === name) {
                this.call(home.path, null, row);
            }
        }
        return this.entries.count > start;
    }
}
