import { Document } from "./document";
import { Forms } from "./forms";
import { Home, Homes } from "./homes";
import { Json } from "./json";
import { Fact, Item, Library } from "./links";
import { overload } from "./overloads";
import { nativePath, spelling } from "./signatures";

function implementsTrait(doc: Document, row: uint32, trait: string): string {
    const j: borrow<Json> = doc.json;
    for (const id of j.children(j.get(row, "impls"))) {
        const impl = doc.inner(doc.item(j.text(id)));
        if (nativePath(doc, j.get(impl, "trait")) !== trait) { continue; }
        if (j.field(impl, "is_negative") === "true") { return "no"; }
        const generics = j.get(impl, "generics");
        if (j.first(j.get(generics, "where_predicates")) !== 0) { return "if"; }
        for (const param of j.children(j.get(generics, "params"))) {
            if (j.first(j.get(j.first(j.get(param, "kind")), "bounds")) !== 0) { return "if"; }
        }
        return "yes";
    }
    return "no";
}

function methods(doc: Document, inner: uint32): uint32[] {
    const j: borrow<Json> = doc.json;
    let rows: uint32[] = [];
    for (const id of j.children(j.get(inner, "impls"))) {
        const impl = doc.inner(doc.item(j.text(id)));
        if (j.field(impl, "is_negative") === "true" || j.kind(j.get(impl, "blanket_impl")) !== "null") { continue; }
        const trait = j.get(impl, "trait");
        const inherent = j.kind(trait) === "null";
        if (!inherent && nativePath(doc, trait) === "core::ops::drop::Drop") { continue; }
        for (const ref of j.children(j.get(impl, "items"))) {
            const row = doc.item(j.text(ref));
            if (j.key(doc.inner(row)) !== "function") { continue; }
            if (inherent && j.field(row, "visibility") !== "public") { continue; }
            rows.add(row);
        }
    }
    return move(rows);
}

function members(lib: mut<Library>, doc: Document, homes: Homes, owner: Home, type: string): void {
    const j: borrow<Json> = doc.json;
    const list = methods(doc, doc.inner(owner.item));
    let seen = new Set<string>();
    let repeated = new Set<string>();
    for (const row of list) {
        if (!seen.add(j.field(row, "name"))) { repeated.add(j.field(row, "name")); }
    }
    let written = new Set<string>();
    for (const row of list) {
        const name = j.field(row, "name");
        if (!written.add(name)) { continue; }
        let member = new Item(lib.instance, spelling(name), owner.path + "::" + name, lib.instance + "::" + owner.path);
        if (repeated.has(name)) { member.reason = "ambiguous Rust method " + name; }
        else {
            const forms = new Forms(doc, homes, doc.inner(row), type);
            overload(member, forms, row);
        }
        lib.add(move(member));
    }
}

function fields(lib: mut<Library>, forms: Forms, home: Home, type: string, copy: boolean): void {
    const j: borrow<Json> = forms.doc.json;
    const kind = j.get(forms.doc.inner(home.item), "kind");
    const plain = j.get(kind, "plain");
    const owner = lib.instance + "::" + home.path;
    for (const id of j.children(j.get(plain, "fields"))) {
        const row = forms.doc.item(j.text(id));
        if (j.field(row, "visibility") !== "public") { continue; }
        const name = j.field(row, "name");
        const form = forms.read(forms.doc.inner(row), "inner");
        let field = new Item(lib.instance, spelling(name), home.path + "::" + name, owner);
        field.field = form.text;
        if (!form.error.isEmpty) { field.reason = form.error; }
        else if (copy) { field.text = field.name + ": " + form.text + ";"; }
        else {
            field.text = field.name + "(): " + (form.copy ? form.text : "borrow<" + form.text + ", this>") + ";";
            field.link.receiver = true;
            field.link.inputs.add(type);
            field.link.names.add("this");
            field.link.result = form.text;
            field.link.conversions.add("&");
            field.link.conversions.add(form.copy ? "field-copy" : "field-ref");
            field.operation(false);
            field.facts.add(new Fact("receiver", 0, "escapes", form.copy ? "no" : "result", ""));
        }
        lib.add(move(field));
    }
}

function variants(lib: mut<Library>, doc: Document, home: Home, type: string): void {
    const j: borrow<Json> = doc.json;
    const ids = j.get(doc.inner(home.item), "variants");
    for (const id of j.children(ids)) {
        const row = doc.item(j.text(id));
        const name = j.field(row, "name");
        let variant = new Item(lib.instance, spelling(name), home.path + "::" + name, lib.instance + "::" + home.path);
        if (j.field(doc.inner(row), "kind") === "plain") {
            variant.text = "static readonly " + variant.name + ": " + type + ";";
        } else { variant.reason = "variant payload requires a closed union"; }
        lib.add(move(variant));
    }
}

function classShape(lib: mut<Library>, doc: Document, homes: Homes, home: Home): void {
    const inner = doc.inner(home.item);
    const name = spelling(home.name);
    const forms = new Forms(doc, homes, inner, name);
    const copy = implementsTrait(doc, inner, "core::marker::Copy") === "yes";
    let item = new Item(lib.instance, name, home.path, "");
    item.type = true;
    item.equality = implementsTrait(doc, inner, "core::cmp::PartialEq") === "yes";
    item.text = "export declare class " + name + forms.bounds.declaration + (copy ? " implements ImplicitlyCopyable" : "");
    item.whole("category", copy ? "value" : "owner");
    if (!copy) { item.whole("release", "platform"); }
    item.whole("sendable", implementsTrait(doc, inner, "core::marker::Send"));
    item.whole("shareable", implementsTrait(doc, inner, "core::marker::Sync"));
    const params: borrow<string[]> = forms.bounds.names;
    for (let i: uint32 = 0; i < params.count; i += 1) { item.facts.add(new Fact("type", i, "takes", "any", "")); }
    if (!forms.bounds.error.isEmpty) { item.reason = forms.bounds.error; lib.add(move(item)); return; }
    lib.add(move(item));
    const type = name + (params.count === 0 ? "" : "<" + params.join(", ") + ">");
    for (const parameter of params) {
        const field = "_holds_" + parameter;
        let hidden = new Item(lib.instance, field, home.path + "::" + field, lib.instance + "::" + home.path);
        hidden.text = "private " + field + ": " + parameter + "[];";
        lib.add(move(hidden));
    }
    if (doc.json.key(inner) === "enum") { variants(lib, doc, home, type); }
    else { fields(lib, forms, home, type, copy); }
    members(lib, doc, homes, home, type);
}

function constant(item: mut<Item>, forms: Forms, row: uint32): void {
    const j: borrow<Json> = forms.doc.json;
    const value = forms.read(j.get(row, "type"), "result");
    const literal = j.field(j.get(row, "const"), "value");
    if (!value.error.isEmpty) { item.reason = value.error; return; }
    if (j.field(row, "is_mutable") === "true") { item.reason = "mutable static requires a native contract"; return; }
    if (!literal.isEmpty && (int64.parse(literal) !== null || uint64.parse(literal) !== null || literal === "true" || literal === "false")) {
        item.text = "export const " + item.name + ": " + value.text + " = " + literal + ";";
        return;
    }
    item.text = "export declare function " + item.name + "(): " + value.text + ";";
    item.link.conversions.add("constant");
    item.link.result = value.text;
    item.operation(false);
}

export function describeItem(lib: mut<Library>, doc: Document, homes: Homes, home: Home): void {
    const inner = doc.inner(home.item);
    const kind = doc.json.key(inner);
    if (kind === "module") { return; }
    if (kind === "struct" || kind === "enum") { classShape(lib, doc, homes, home); return; }
    let item = new Item(lib.instance, spelling(home.name), home.path, "");
    const forms = new Forms(doc, homes, inner, "");
    if (kind === "function") { overload(item, forms, home.item); }
    else if (kind === "constant" || kind === "static") { constant(item, forms, inner); }
    else { item.reason = kind.isEmpty ? "unresolved reexport " + home.path : "no form for " + kind; }
    lib.add(move(item));
}
