import { Document } from "./document";
import { Homes } from "./homes";
import { Json } from "./json";
import { argumentsOf, nativePath, spelling } from "./signatures";

export function family(name: string): string {
    if (name === "core::convert::AsRef") { return "AsRef"; }
    if (name === "core::convert::Into") { return "Into"; }
    if (name === "alloc::string::ToString") { return "ToString"; }
    if (name === "std::net::socket_addr::ToSocketAddrs") { return "ToSocketAddrs"; }
    if (name === "core::iter::traits::collect::IntoIterator") { return "IntoIterator"; }
    if (name === "core::iter::traits::iterator::Iterator") { return "Iterator"; }
    if (name === "core::future::future::Future") { return "Future"; }
    for (const kind of ["Fn", "FnMut", "FnOnce"]) {
        if (name === "core::ops::function::" + kind) { return kind; }
    }
    return "";
}

export function traitOf(j: Json, bound: uint32): uint32 {
    const row = j.get(bound, "trait_bound");
    if (j.field(row, "modifier") !== "none" || j.first(j.get(row, "generic_params")) !== 0) { return 0; }
    return j.get(row, "trait");
}

export class Bounds {
    declaration: string;
    paths: Map<string, uint32>;
    names: string[];
    native: string[];
    error: string;

    constructor(doc: Document, homes: Homes, generics: uint32) {
        this.declaration = "";
        this.paths = new Map<string, uint32>();
        this.error = "";
        this.names = [];
        this.native = [];
        const j: borrow<Json> = doc.json;
        let parameters: string[] = [];
        const predicates = j.get(generics, "where_predicates");
        for (const predicate of j.children(predicates)) {
            const row = j.get(predicate, "bound_predicate");
            if (j.get(j.get(row, "type"), "generic") === 0 || j.first(j.get(row, "generic_params")) !== 0) {
                this.error = "unsupported lifetime or associated where clause";
            }
        }
        for (const param of j.children(j.get(generics, "params"))) {
            const kind = j.first(j.get(param, "kind"));
            if (j.key(kind) === "lifetime" && j.first(j.get(kind, "outlives")) === 0) { continue; }
            if (j.key(kind) !== "type") { this.error = "unsupported " + j.key(kind) + " parameter"; continue; }
            if (j.field(kind, "is_synthetic") === "true") { continue; }
            const name = j.field(param, "name");
            let bounds = j.children(j.get(kind, "bounds"));
            for (const predicate of j.children(predicates)) {
                const row = j.get(predicate, "bound_predicate");
                if (j.field(j.get(row, "type"), "generic") !== name) { continue; }
                for (const bound of j.children(j.get(row, "bounds"))) { bounds.add(bound); }
            }
            const text = this.parameter(doc, homes, name, bounds);
            if (!text.isEmpty) { parameters.add(text); this.names.add(spelling(name)); }
        }
        this.declaration = parameters.count === 0 ? "" : "<" + parameters.join(", ") + ">";
    }

    private parameter(this: mut<Bounds>, doc: Document, homes: Homes, name: string, bounds: uint32[]): string {
        let types: string[] = [];
        const j: borrow<Json> = doc.json;
        for (const bound of bounds) {
            if (j.field(bound, "outlives") === "'static") { this.native.add(name + ":'static"); continue; }
            const path = traitOf(j, bound);
            const full = nativePath(doc, path);
            if (path === 0) { this.error = "unsupported bound on " + name; continue; }
            this.native.add(name + ":" + full);
            const kind = family(full);
            if (!kind.isEmpty && kind !== "Iterator" && kind !== "Future") {
                if (this.paths.has(name)) { this.error = "multiple conversions for " + name; }
                this.paths.set(name, path);
            } else if (full === "core::clone::Clone") { types.add("Copyable"); }
            else if (full === "core::marker::Send") { types.add("Sendable"); }
            else if (full === "core::marker::Sync") { types.add("Shareable"); }
            else if (full !== "core::marker::Sized") {
                const local = homes.names.get(doc.item(j.field(path, "id"))) ?? "";
                if (local.isEmpty || argumentsOf(j, path).count !== 0) { this.error = "no form for " + full; }
                else { types.add(spelling(local)); }
            }
        }
        if (this.paths.has(name)) { return ""; }
        return spelling(name) + (types.count === 0 ? "" : " extends " + types.join(" & "));
    }
}
