import { Document } from "./document";
import { Homes } from "./homes";
import { Json } from "./json";
import { argumentsOf, nativePath, runtime, scalar, spelling } from "./signatures";

export function family(doc: Document, path: uint32): string {
    const name = nativePath(doc, path);
    if (name === "regex::regex::string::Replacer") {
        const j: borrow<Json> = doc.json;
        const trait = doc.inner(doc.item(j.field(path, "id")));
        for (const id of j.children(j.get(trait, "implementations"))) {
            const impl = doc.inner(doc.item(j.text(id)));
            if (j.field(impl, "is_negative") === "true") {
                continue;
            }
            const ref = j.get(j.get(impl, "for"), "borrowed_ref");
            if (
                j.field(ref, "is_mutable") === "false" &&
                j.field(ref, "lifetime") !== "'static" &&
                j.field(j.get(ref, "type"), "primitive") === "str"
            ) {
                return "Replacer";
            }
        }
    }
    if (name === "core::convert::AsRef") {
        return "AsRef";
    }
    if (name === "core::convert::Into") {
        return "Into";
    }
    if (name === "alloc::string::ToString") {
        return "ToString";
    }
    if (name === "std::net::socket_addr::ToSocketAddrs") {
        return "ToSocketAddrs";
    }
    if (name === "core::iter::traits::collect::IntoIterator") {
        return "IntoIterator";
    }
    if (name === "core::iter::traits::iterator::Iterator") {
        return "Iterator";
    }
    if (name === "core::future::future::Future") {
        return "Future";
    }
    for (const kind of ["Fn", "FnMut", "FnOnce"]) {
        if (name === "core::ops::function::" + kind) {
            return kind;
        }
    }
    return "";
}

export function traitOf(j: Json, bound: uint32): uint32 {
    const row = j.get(bound, "trait_bound");
    if (j.field(row, "modifier") !== "none" || j.first(j.get(row, "generic_params")) !== 0) {
        return 0;
    }
    return j.get(row, "trait");
}

export function defaults(doc: Document, generics: uint32): Set<string> {
    const j: borrow<Json> = doc.json;
    let names = new Set<string>();
    for (const param of j.children(j.get(generics, "params"))) {
        const kind = j.get(j.get(param, "kind"), "type");
        const path = j.get(j.get(kind, "default"), "resolved_path");
        const name = nativePath(doc, path);
        if (name === "std::hash::random::RandomState" || name === "alloc::alloc::Global") {
            names.insert(j.field(param, "name"));
        } else {
            names = new Set<string>();
        }
    }
    return move(names);
}

// Evidence belongs to this rustdoc graph. Never infer implementations
// from the spelling of a trait or the source of a macro.
function implementations(doc: Document, path: uint32, facts: mut<Set<string>>): void {
    const j: borrow<Json> = doc.json;
    const target = j.field(path, "id");
    const item = doc.inner(doc.item(target));
    if (j.key(item) !== "trait" || j.first(j.get(path, "args")) !== 0) {
        return;
    }
    const full = nativePath(doc, path);
    for (const id of j.children(j.get(item, "implementations"))) {
        const row = doc.inner(doc.item(j.text(id)));
        if (j.field(row, "is_negative") === "true" || j.kind(j.get(row, "blanket_impl")) !== "null") {
            continue;
        }
        const generics = j.get(row, "generics");
        if (j.first(j.get(generics, "params")) !== 0 || j.first(j.get(generics, "where_predicates")) !== 0) {
            continue;
        }
        const trait = j.get(row, "trait");
        if (j.field(trait, "id") !== target || j.first(j.get(trait, "args")) !== 0) {
            continue;
        }
        const type = j.get(row, "for");
        const primitive = scalar(j.field(type, "primitive"));
        const name = primitive.isEmpty() ? runtime(nativePath(doc, j.get(type, "resolved_path"))) : primitive;
        if (!name.isEmpty()) {
            facts.insert(name + ":" + full);
        }
    }
}

export class Bounds {
    dependencies: string[];
    proven: Set<string>;
    declaration: string;
    keys: Map<string, string>;
    paths: Map<string, uint32>;
    relaxed: Set<string>;
    names: string[];
    extents: Set<string>;
    native: string[];
    error: string;

    private lifetimes: Set<string>;

    constructor(doc: Document, homes: Homes, generics: uint32, owner: boolean) {
        this.dependencies = [];
        this.declaration = "";
        this.keys = new Map<string, string>();
        this.paths = new Map<string, uint32>();
        this.relaxed = new Set<string>();
        this.error = "";
        this.names = [];
        this.extents = new Set<string>();
        this.native = [];
        this.proven = new Set<string>();
        const j: borrow<Json> = doc.json;
        this.lifetimes = new Set<string>();
        if (owner) {
            for (const param of j.children(j.get(generics, "params"))) {
                if (j.get(j.get(param, "kind"), "lifetime") !== 0) {
                    this.lifetimes.insert(j.field(param, "name"));
                }
            }
        }
        let parameters: string[] = [];
        const predicates = j.get(generics, "where_predicates");
        this.predicates(doc, predicates);
        const implicit = defaults(doc, generics);
        for (const param of j.children(j.get(generics, "params"))) {
            const kind = j.first(j.get(param, "kind"));
            if (j.key(kind) === "lifetime" && j.first(j.get(kind, "outlives")) === 0) {
                continue;
            }
            if (j.key(kind) === "const" && j.field(j.get(kind, "type"), "primitive") === "usize") {
                const extent = spelling(j.field(param, "name"));
                this.extents.insert(extent);
                this.names.push(extent);
                parameters.push(extent + " extends comptime<uint32>");
                continue;
            }
            if (j.key(kind) !== "type") {
                this.error = "unsupported " + j.key(kind) + " parameter";
                continue;
            }
            if (j.field(kind, "is_synthetic") === "true") {
                continue;
            }
            const name = j.field(param, "name");
            if (implicit.contains(name)) {
                continue;
            }
            let bounds = j.children(j.get(kind, "bounds"));
            for (const predicate of j.children(predicates)) {
                const row = j.get(predicate, "bound_predicate");
                if (j.field(j.get(row, "type"), "generic") !== name) {
                    continue;
                }
                for (const bound of j.children(j.get(row, "bounds"))) {
                    bounds.push(bound);
                }
            }
            const text = this.parameter(doc, homes, name, bounds);
            if (!text.isEmpty()) {
                parameters.push(text);
                this.names.push(spelling(name));
            }
        }
        this.declaration = parameters.len() === 0 ? "" : "<" + parameters.join(", ") + ">";
    }

    private predicates(this: mut<Bounds>, doc: Document, predicates: uint32): void {
        const j: borrow<Json> = doc.json;
        for (const predicate of j.children(predicates)) {
            const row = j.get(predicate, "bound_predicate");
            if (j.get(j.get(row, "type"), "generic") === 0 || j.first(j.get(row, "generic_params")) !== 0) {
                this.error = "unsupported lifetime or associated where clause";
            }
            const left = j.field(j.get(row, "type"), "generic");
            for (const bound of j.children(j.get(row, "bounds"))) {
                const path = traitOf(j, bound);
                const args = argumentsOf(j, path);
                if (args.len() !== 1) {
                    continue;
                }
                const right = j.field(args[0], "generic");
                if (right.isEmpty() || left.isEmpty()) {
                    continue;
                }
                const full = nativePath(doc, path);
                if (full === "core::borrow::Borrow" || full === "equivalent::Equivalent") {
                    const query = full === "core::borrow::Borrow" ? right : left;
                    const key: borrow<string> = full === "core::borrow::Borrow" ? left : right;
                    if ((this.keys.get(query) ?? key) !== key) {
                        this.error = "conflicting key constraints";
                    }
                    this.keys.set(query, key);
                    this.native.push(left + ":" + full + "<" + right + ">");
                }
            }
        }
    }

    private parameter(this: mut<Bounds>, doc: Document, homes: Homes, name: string, bounds: uint32[]): string {
        let types: string[] = [];
        const j: borrow<Json> = doc.json;
        for (const bound of bounds) {
            const life = j.field(bound, "outlives");
            if (life === "'static" || this.lifetimes.contains(life)) {
                this.native.push(name + ":" + life);
                continue;
            }
            const row = j.get(bound, "trait_bound");
            if (
                j.field(row, "modifier") === "maybe" &&
                nativePath(doc, j.get(row, "trait")) === "core::marker::Sized"
            ) {
                this.relaxed.insert(name);
                continue;
            }
            if (this.keys.containsKey(name)) {
                const trait = j.get(bound, "trait_bound");
                const constraint = nativePath(doc, j.get(trait, "trait"));
                if (constraint === "equivalent::Equivalent") {
                    continue;
                }
                if (
                    constraint === "core::hash::Hash" ||
                    constraint === "core::cmp::Eq" ||
                    constraint === "core::cmp::Ord"
                ) {
                    this.native.push((this.keys.get(name) ?? name) + ":" + constraint);
                    continue;
                }
            }
            const path = traitOf(j, bound);
            const full = nativePath(doc, path);
            if (path === 0) {
                this.error = "unsupported bound on " + name;
                continue;
            }
            this.native.push(name + ":" + full);
            const kind = family(doc, path);
            if (!kind.isEmpty() && kind !== "Iterator" && kind !== "Future") {
                if (this.paths.containsKey(name)) {
                    this.error = "multiple conversions for " + name;
                }
                this.paths.set(name, path);
            } else if (full === "core::marker::Copy") {
                types.push("Copy");
            } else if (full === "core::clone::Clone") {
                types.push("Clone");
            } else if (full === "core::marker::Send") {
                types.push("Send");
            } else if (full === "core::marker::Sync") {
                types.push("Sync");
            } else if (full !== "core::marker::Sized") {
                const item = doc.item(j.field(path, "id"));
                const local = homes.names.get(item) ?? "";
                if (local.isEmpty() || argumentsOf(j, path).len() !== 0) {
                    this.error = "no form for " + full;
                } else {
                    this.dependencies.push(homes.paths.get(item) ?? "");
                    types.push(spelling(local));
                    implementations(doc, path, this.proven);
                }
            }
        }
        if (this.paths.containsKey(name) || this.keys.containsKey(name)) {
            return "";
        }
        return spelling(name) + (types.len() === 0 ? "" : " extends " + types.join(" & "));
    }
}
