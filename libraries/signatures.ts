import { iteration } from "./iteration";
import { valueType } from "./interfaces";
import { Assembly } from "./packages/assemblies";
import { Document } from "./document";
import { Signature, Type, fieldType } from "./metadata/signatures";
import { Item, Fact, Link } from "./links";
import { project, scalar } from "./forms";
import { operation } from "./guarantees";
import { callback } from "./callbacks";

function parameter(doc: Document, method: uint32, slot: uint32): uint32 {
    const end = doc.limit(6, method, 5, 8);
    for (let n = doc.get(6, method, 5); n < end; n += 1) {
        if (doc.get(8, n, 1) === slot) { return n; }
    }
    return 0;
}

function nullable(source: Assembly, method: uint32, row: uint32): uint32 {
    if (row !== 0) {
        const value = source.attrs.nullable(source.doc, row * 32 + 4, false);
        if (value !== 3) { return value; }
    }
    const local = source.attrs.nullable(source.doc, method * 32, true);
    if (local !== 3) { return local; }
    const owner = source.members.parents.get(method) ?? 0;
    return source.attrs.nullable(source.doc, owner * 32 + 3, true);
}

export function optional(source: Assembly, method: uint32, count: uint32): uint32 {
    let n = count;
    while (n > 0) {
        const row = parameter(source.doc, method, n);
        if (row === 0 || (source.doc.get(8, row, 0) & 16) === 0) { break; }
        n -= 1;
    }
    return count - n;
}

class Parameters {
    text: string[];
    forms: string[];
    outputs: string[];
    risky: boolean;
    constructor() {
        this.text = [];
        this.forms = [];
        this.outputs = [];
        this.risky = false;
    }

    add(this: mut<Parameters>, item: mut<Item>, source: Assembly, type: Type, index: uint32): void {
        if (callback(type)) { throw new Error("Callback lifetime and thread are not established"); }
        const method = item.link.method;
        const row = parameter(source.doc, method, index + 1);
        const flags: uint32 = row === 0 ? 0 : source.doc.get(8, row, 0);
        const output = type.reference && (flags & 2) !== 0 && (flags & 1) === 0;
        const name = row === 0 ? `arg${index}` : source.doc.text(8, row, 2);
        references(item.link, type);
        let form = project(type, false, nullable(source, method, row));
        if (output && form.reference && nullable(source, method, row) !== 1 && !form.text.contains(" | null")) {
            form.text += " | null";
        }
        if (type.reference || form.conversion === "span" || type.name.endsWith("Ptr")) { this.risky = true; }
        if (output) {
            if (name.isEmpty || name === "returned") { throw new Error("Ambiguous out name"); }
            this.outputs.add(name + ": " + form.text);
            item.link.outputs.add(name);
            item.link.conversions.add("out:" + form.conversion);
            return;
        }
        const slot = this.text.count;
        const write = type.reference && (flags & 1) === 0;
        const mode = write ? "ref:" : type.reference ? "in:" : "";
        const text = write ? "mut<" + form.text + ">" : form.text;
        const label = name.isEmpty || name === "this" || name.contains(" ") ? `arg${slot}` : name;
        this.text.add(label + ": " + text);
        this.forms.add(text);
        item.link.conversions.add(mode + form.conversion);
        if (!text.startsWith("owned<")) { item.facts.add(new Fact("input", slot, "escapes", "no", "")); }
        if (write || text.startsWith("mut<")) { item.facts.add(new Fact("input", slot, "writes", "replace", "replace")); }
    }
}

export function methodItem(source: Assembly, owner: string, method: uint32, sig: Signature, defaults: uint32): Item {
    const name = source.doc.text(6, method, 3);
    for (const attr of ["RequiresDynamicCodeAttribute", "RequiresUnreferencedCodeAttribute"]) {
        if (source.attrs.has(method * 32, "System.Diagnostics.CodeAnalysis." + attr)) { throw new Error(attr); }
    }
    let item = new Item(new Link(source.id, owner, name, method));
    item.owner = source.id + "::" + owner;
    item.link.instance = (sig.convention & 32) !== 0 && name !== ".ctor";
    item.link.defaults = defaults;
    const generic = genericParameters(source.doc, method, sig.generic);
    let params = new Parameters();
    let native: string[] = [];
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        native.add(sig.inputs[i].native());
        if (i < sig.inputs.count - defaults) { params.add(item, source, sig.inputs[i], i); }
    }
    const row = parameter(source.doc, method, 0);
    if (callback(sig.result)) { throw new Error("Unknown callback result lifetime"); }
    references(item.link, sig.result);
    const result = project(sig.result, true, nullable(source, method, row));
    item.link.signature = `${sig.convention}/${sig.generic}(${native.join(",")}):${sig.result.native()}`;
    item.id += `:${item.link.signature}:${defaults}`;
    item.link.result = result.conversion;
    item.link.waits = result.conversion.startsWith("await(");
    let text = result.text;
    if (params.outputs.count === 1 && text === "void") { text = params.outputs[0].split(": ")[1]; }
    else if (params.outputs.count > 0) {
        if (text !== "void") { params.outputs.add("returned: " + text); }
        text = "{ " + params.outputs.join("; ") + " }";
    }
    if (name === "GetEnumerator" && sig.inputs.count === 0 && sig.result.definition !== 0 && (sig.result.definition & 3) === 0) {
        text = iteration(source.doc, sig.result.definition >> 2);
        item.link.result = "sequence:MoveNext:Current:Dispose";
    }
    const prefix = item.link.instance ? "" : "static ";
    if (name.startsWith("get_") || name.startsWith("set_")) {
        item.name = name.replaceAll("get_", "").replaceAll("set_", "");
        if (item.name === "Item") { item.name = name.startsWith("get_") ? "get" : "set"; }
    }
    const declaring = source.members.parents.get(method) ?? 0;
    if (item.link.instance && valueType(source.doc, declaring) && !source.attrs.has(method * 32, "System.Runtime.CompilerServices.IsReadOnlyAttribute")) {
        throw new Error("Mutable struct receiver needs a closed exclusive adapter");
    }
    const args = generic + "(" + params.text.join(", ") + ")";
    item.key = prefix + item.name + "(" + params.forms.join(",") + ")";
    item.text = name === ".ctor" ? "constructor" + args + ";" : prefix + item.name + args + ": " + text + ";";
    if (source.attrs.has(method * 32, "System.Diagnostics.CodeAnalysis.DoesNotReturnAttribute")) { item.whole("ends", "no"); item.text = prefix + item.name + args + ": never;"; }
    operation(item, source, params.risky || sig.result.reference || sig.result.name.endsWith("Ptr"));
    return move(item);
}

function genericParameters(doc: Document, method: uint32, count: uint32): string {
    if (count === 0) { return ""; }
    let names: string[] = [];
    for (let row: uint32 = 1; row <= doc.count(42); row += 1) {
        if (doc.get(42, row, 2) !== method * 2 + 1) { continue; }
        if (doc.get(42, row, 1) !== 0) { throw new Error("Special generic constraint"); }
        for (let i: uint32 = 1; i <= doc.count(44); i += 1) {
            if (doc.get(44, i, 0) === row) { throw new Error("Generic constraint requires a closed proof"); }
        }
        names.add(`M${doc.get(42, row, 0)}`);
    }
    if (names.count !== count) { throw new Error("Invalid generic arity"); }
    return "<" + names.join(", ") + ">";
}

export function variadic(source: Assembly, method: uint32, sig: Signature): boolean {
    const n = sig.inputs.count;
    if (n === 0 || sig.inputs[n - 1].name !== "Array") { return false; }
    const row = parameter(source.doc, method, n);
    return row !== 0 && source.attrs.has(row * 32 + 4, "System.ParamArrayAttribute");
}

export function packed(source: Assembly, owner: string, method: uint32, sig: Signature, count: uint32): Item {
    let item = methodItem(source, owner, method, sig, 1);
    item.link.defaults = 0;
    const element = project(sig.inputs[sig.inputs.count - 1].args[0], false, 3);
    const parts = item.text.split("): ");
    if (parts.count !== 2) { throw new Error("Unsupported variadic member"); }
    let head = parts[0];
    const list = count === 9;
    const total: uint32 = list ? 1 : count;
    const type = list ? element.text + "[]" : element.text;
    for (let i: uint32 = 0; i < total; i += 1) {
        if (!head.endsWith("(")) { head += ", "; }
        head += `value${i}: ${type}`;
        item.facts.add(new Fact("input", sig.inputs.count - 1 + i, "escapes", "no", ""));
    }
    item.link.conversions.add(list ? "params:list" : `params:${count}`);
    item.text = head + "): " + parts[1];
    let forms = item.key.split(")")[0];
    for (let i: uint32 = 0; i < total; i += 1) {
        if (!forms.endsWith("(")) { forms += ","; }
        forms += type;
    }
    item.key = forms + ")";
    item.id += `:params:${count}`;
    return move(item);
}

function references(link: mut<Link>, type: Type): void {
    for (const arg of type.args) { references(link, arg); }
    const name = type.name;
    if (name === "Array") { link.references.add("Array"); return; }
    if (type.definition === 0 || !scalar(name).isEmpty || name.startsWith("System.ValueTuple\u0060")) { return; }
    const form = project(type, false, 1);
    if (form.conversion === "value" || form.conversion === "handle") { link.references.add(name); }
}

export function fieldItem(source: Assembly, owner: string, row: uint32): Item {
    const doc: borrow<Document> = source.doc;
    const flags = doc.get(4, row, 0);
    const name = doc.text(4, row, 1);
    const type = fieldType(doc, row);
    let item = new Item(new Link(source.id, owner, name, 0));
    item.owner = source.id + "::" + owner;
    item.link.field = row;
    item.link.instance = (flags & 16) === 0;
    item.link.signature = "field:" + type.native();
    item.id += ":" + item.link.signature;
    const form = project(type, true, source.attrs.nullable(doc, row * 32 + 1, false));
    item.link.result = form.conversion;
    references(item.link, type);
    item.key = (item.link.instance ? "" : "static ") + name + "()";
    item.text = item.key + ": " + form.text + ";";
    operation(item, source, type.name.endsWith("Ptr"));
    return move(item);
}
