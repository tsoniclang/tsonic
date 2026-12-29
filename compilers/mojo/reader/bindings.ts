// Native export identities, LLD 06 §8. The authored declaration supplies the contract.
import { DocFunction, DocModule, DocStruct } from "./document";
import { callbackOf } from "./native";
import { functionId } from "./homes";
import { HandleLink, NativeLink } from "./links";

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

// On the same side of a name only the formal count distinguishes shapes.
// Direct imports keep their typed overloads even when the count is ambiguous.
function unique(rows: DocFunction[], method: DocFunction): boolean {
    let found = false;
    for (const row of rows) {
        if (
            !row.waits &&
            method.name === row.name &&
            method.fixed === row.fixed &&
            method.inputs.len() === row.inputs.len()
        ) {
            if (found) {
                return false;
            }
            found = true;
        }
    }
    return found;
}

// Reuse the direct ABI including its conversions, callback traits and boundary.
// For an implementation with no direct form Mojo checks the exact call in the build.
function implementation(links: mut<NativeLink[]>, path: string, owner: string, row: DocFunction, id: string): void {
    for (let i: uint32 = 0; i < links.len(); i += 1) {
        if (links[i].module === path && links[i].owner === owner && links[i].signature === row.signature) {
            links[i].binding = id;
            return;
        }
    }
    let link = new NativeLink(id, path, owner, row);
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const callback = callbackOf(row, row.inputs[i], path, i, false);
        if (callback !== null) {
            link.callbacks.push(move(callback));
        }
        link.conversions.push("");
    }
    link.conversions.push("");
    links.push(move(link));
}

export class Bindings {
    entries: Binding[];
    private seen: Set<string>;

    constructor() {
        this.entries = [];
        this.seen = new Set<string>();
    }

    private call(
        this: mut<Bindings>,
        path: string,
        owner: string | null,
        row: DocFunction,
        links: mut<NativeLink[]>,
    ): void {
        const creating = owner !== null && row.name === "__init__";
        const form = owner === null ? "function" : creating ? "constructor" : row.fixed ? "static" : "method";
        const first: uint32 = form === "method" ? 1 : 0;
        if (row.waits || (first === 1 && (row.inputs.len() === 0 || row.inputs[0].name !== "self"))) {
            return;
        }
        const home = owner === null ? path : `${path}.${owner}`;
        const id = functionId(home, row.signature, "binding");
        const name = creating ? "constructor" : row.name;
        this.entries.push(new Binding(id, owner, name, form, row.inputs.len() - first));
        implementation(links, path, owner ?? "", row, id);
    }

    private structure(this: mut<Bindings>, path: string, row: DocStruct, handles: mut<HandleLink[]>): void {
        const id = `${path}#binding#${row.name}`;
        this.entries.push(new Binding(id, null, row.name, "class", 0));
        for (let i: uint32 = 0; i < handles.len(); i += 1) {
            if (handles[i].module === path && handles[i].name === row.name) {
                handles[i].binding = id;
                return;
            }
        }
        handles.push(new HandleLink(path, row.name, id));
    }

    describe(
        this: mut<Bindings>,
        home: DocModule,
        name: string,
        links: mut<NativeLink[]>,
        handles: mut<HandleLink[]>,
    ): void {
        if (name.isEmpty() || name.startsWith("_") || !this.seen.insert(name)) {
            return;
        }
        for (const row of home.structs) {
            if (row.name !== name) {
                continue;
            }
            this.structure(home.path, row, handles);
            for (const method of row.functions) {
                if ((!method.name.startsWith("_") || method.name === "__init__") && unique(row.functions, method)) {
                    this.call(home.path, name, method, links);
                }
            }
            return;
        }
        for (const row of home.functions) {
            if (row.name === name && unique(home.functions, row)) {
                this.call(home.path, null, row, links);
            }
        }
    }
}
