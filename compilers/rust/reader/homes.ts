import { spelling } from "./signatures";
import { Json } from "./json";
import { Document } from "./document";

export class Home {
    readonly item: uint32;
    readonly module: string;
    readonly name: string;
    readonly path: string;
    primitiveAlias: string;
    constructor(item: uint32, module: owned<string>, name: owned<string>) {
        this.item = item;
        this.primitiveAlias = "";
        this.module = module;
        this.name = name;
        this.path = module + "::" + name;
    }
}

// The std document includes items for other targets even on a native
// build. Only an explicit, understood condition excludes a module.
function inactive(doc: Document, item: uint32): boolean {
    const j: borrow<Json> = doc.json;
    const triple = j.field(j.get(j.root, "target"), "triple");
    const apple = triple === "aarch64-apple-darwin";
    if (!apple && triple !== "x86_64-unknown-linux-gnu") {
        return false;
    }
    const os = apple ? "macos" : "linux";
    const vendor = apple ? "apple" : "unknown";
    for (const attr of j.children(j.get(item, "attrs"))) {
        const text = j.field(attr, "other");
        if (text === "#[doc(cfg(windows))]") {
            return true;
        }
        if (text === "#[doc(cfg(unix))]") {
            continue;
        }
        const parts = text.split('"');
        if (parts.len() !== 3 || parts[2] !== "))]") {
            continue;
        }
        if (parts[0] === "#[doc(cfg(target_os = " && parts[1] !== os) {
            return true;
        }
        if (parts[0] === "#[doc(cfg(target_vendor = " && parts[1] !== vendor) {
            return true;
        }
    }
    return false;
}

// Breadth first traversal puts the shortest public path first. Preserve aliases.
export class Homes {
    entries: Home[];
    private nominal: Set<string>;
    private excluded: string[];
    private readonly standard: boolean;
    aliases: Map<string, string>;
    members: Set<string>;
    partial: boolean;
    nativeFile: boolean;
    names: Map<uint32, string>;
    modules: Set<string>;
    derives: Set<string>;
    redirects: Map<string, string>;
    imported: Map<string, string>;
    /** The rows of `imported` that come from other crates of this command. */
    taken: Set<string>;
    owners: Map<uint32, string>;
    paths: Map<uint32, string>;

    constructor(doc: Document, alias: string) {
        this.entries = [];
        this.excluded = [];
        this.standard = alias === "std" && doc.json.field(doc.root, "name") === "std";
        this.nominal = new Set<string>();
        this.aliases = new Map<string, string>();
        this.members = new Set<string>();
        this.partial = false;
        this.nativeFile = false;
        this.derives = new Set<string>();
        this.redirects = new Map<string, string>();
        this.imported = new Map<string, string>();
        this.taken = new Set<string>();
        this.owners = new Map<uint32, string>();
        this.paths = new Map<uint32, string>();
        this.names = new Map<uint32, string>();
        this.modules = new Set<string>();
        this.modules.insert(alias);
        let seen = new Set<uint32>();
        seen.insert(doc.root);
        this.visit(doc, doc.root, alias, seen);
        this.primitives(doc, alias);
        let modules = new Map<string, uint32>();
        let at: uint32 = 0;
        while (at < this.entries.len()) {
            const item = this.entries[at].item;
            const path: borrow<string> = this.entries[at].path;
            at += 1;
            if (doc.json.key(doc.inner(item)) !== "module") {
                continue;
            }
            this.modules.insert(path);
            let ancestor = alias;
            let cycle = item === doc.root;
            const parts = path.split("::");
            for (let i: uint32 = 1; i < parts.len(); i += 1) {
                if (this.modules.contains(ancestor) && (modules.get(ancestor) ?? 0) === item) {
                    cycle = true;
                }
                ancestor += "::" + parts[i];
            }
            if (cycle) {
                continue;
            }
            modules.set(path, item);
            let active = new Set<uint32>();
            active.insert(item);
            this.visit(doc, item, path, active);
        }
    }

    // Primitive items share a name with a module of constants. Retain
    // the root primitive item, including std's own inherent impls.
    private primitives(this: mut<Homes>, doc: Document, root: string): void {
        const module = root + "::primitive";
        const core = root === "core" && doc.json.field(doc.root, "name") === "core";
        if (!core && !(this.standard && (this.redirects.get(module) ?? "") === "core::primitive")) {
            return;
        }
        let items = new Map<string, uint32>();
        for (const entry of this.entries) {
            if (entry.module === root && doc.json.key(doc.inner(entry.item)) === "primitive") {
                items.set(entry.name, entry.item);
            }
        }
        if (items.len() === 0) {
            return;
        }
        this.modules.insert(module);
        for (const item of items) {
            const path = module + "::" + item.key;
            this.paths.set(item.value, path);
            this.owners.set(item.value, module);
            this.entries.push(new Home(item.value, module, item.key));
        }
    }

    available(path: string): boolean {
        for (const prefix of this.excluded) {
            if (path.startsWith(prefix)) {
                return false;
            }
        }
        return true;
    }

    sourceName(doc: Document, home: Home): string {
        const name = spelling(home.name);
        if (this.nominal.contains(home.path) && doc.json.key(doc.inner(home.item)) === "function") {
            return name + "_";
        }
        return name;
    }

    // A path in another crate's rustdoc is an identity, not necessarily
    // a module the caller can import. Only public traversal grants a home.
    definitions(doc: Document, result: mut<Map<string, string>>): void {
        for (const entry of this.entries) {
            if (entry.item === 0 || (this.paths.get(entry.item) ?? "") !== entry.path) {
                continue;
            }
            const id = doc.json.field(entry.item, "id");
            const path = doc.canonical(id);
            if (path.isEmpty()) {
                continue;
            }
            const known = result.get(path);
            result.set(path, known === null || known === entry.path ? entry.path : "");
        }
    }

    private visit(this: mut<Homes>, doc: Document, parent: uint32, module: string, seen: mut<Set<uint32>>): void {
        const j: borrow<Json> = doc.json;
        for (const ref of j.children(j.get(doc.inner(parent), "items"))) {
            let item = doc.item(j.text(ref));
            if (j.field(item, "visibility") !== "public") {
                continue;
            }
            let name = j.field(item, "name");
            const inner = doc.inner(item);
            if (j.key(inner) === "use") {
                name = j.field(inner, "name");
                const id = j.field(inner, "id");
                item = doc.item(id);
                const kind = doc.kind(id);
                if (item === 0 && module === "core::primitive" && id.isEmpty() && j.field(inner, "source") === name) {
                    continue;
                }
                if (kind === "proc_derive") {
                    this.derives.insert(module + "::" + name);
                }
                if (
                    item === 0 &&
                    (kind === "function" ||
                        kind === "module" ||
                        kind === "struct" ||
                        kind === "enum" ||
                        kind === "trait")
                ) {
                    const path = doc.canonical(id);
                    if (
                        path.startsWith("core::") ||
                        path.startsWith("alloc::") ||
                        (kind === "struct" && path.startsWith("tsonic_runtime::"))
                    ) {
                        const key = module + "::" + name;
                        this.redirects.set(key, path);
                        if (kind !== "module") {
                            this.imported.set(id, key);
                        } else {
                            continue;
                        }
                    }
                }
                if (j.field(inner, "is_glob") === "true") {
                    if (item !== 0 && seen.insert(item)) {
                        this.visit(doc, item, module, seen);
                    }
                    continue;
                }
            }
            if (name.isEmpty()) {
                continue;
            }
            const target = doc.inner(item);
            if (this.standard && j.key(target) === "module" && inactive(doc, item)) {
                this.excluded.push(module + "::" + name + "::");
                continue;
            }
            if (j.key(target) === "proc_macro" && j.field(target, "kind") === "derive") {
                this.derives.insert(module + "::" + name);
            }
            // A use can precede its public declaration. Prefer the declaration
            // in that same module, retaining an alias for a private original.
            if (
                item !== 0 &&
                (!this.names.containsKey(item) || (j.key(inner) !== "use" && (this.owners.get(item) ?? "") === module))
            ) {
                this.names.set(item, name);
                this.owners.set(item, module);
                this.paths.set(item, module + "::" + name);
            }
            const kind = j.key(target);
            if (kind === "struct" || kind === "enum" || kind === "type_alias" || kind === "trait") {
                this.nominal.insert(module + "::" + name);
            }
            let home = new Home(item, module, name);
            if (item === 0 && j.key(inner) === "use") {
                const id = j.field(inner, "id");
                if (doc.kind(id) === "type_alias") {
                    home.primitiveAlias = doc.canonical(id);
                    this.nominal.insert(home.path);
                }
            }
            this.entries.push(move(home));
        }
    }
}
