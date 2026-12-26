import { Assembly } from "./packages/assemblies";
import { Document } from "./document";
import { Signature, Type } from "./metadata/signatures";
import { Item, Fact, Link } from "./links";
import { project } from "./forms";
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
        const form = project(type, output, nullable(source, method, row));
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
        this.text.add(`arg${slot}: ${text}`);
        this.forms.add(text);
        item.link.conversions.add(mode + form.conversion);
        if (!text.startsWith("owned<")) { item.facts.add(new Fact("input", slot, "escapes", "no", "")); }
        if (write || text.startsWith("mut<")) { item.facts.add(new Fact("input", slot, "writes", "replace", "replace")); }
    }
}

export function methodItem(source: Assembly, owner: string, method: uint32, sig: Signature, defaults: uint32): Item {
    const name = source.doc.text(6, method, 3);
    let item = new Item(new Link(source.id, owner, name, method));
    item.owner = source.id + "::" + owner;
    item.link.instance = (sig.convention & 32) !== 0 && name !== ".ctor";
    item.link.defaults = defaults;
    if (sig.generic !== 0) { throw new Error("Generic method requires a closed substitution"); }
    let params = new Parameters();
    let native: string[] = [];
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        native.add(sig.inputs[i].native());
        if (i < sig.inputs.count - defaults) { params.add(item, source, sig.inputs[i], i); }
    }
    const row = parameter(source.doc, method, 0);
    if (callback(sig.result)) { throw new Error("Unknown callback result lifetime"); }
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
    const prefix = item.link.instance ? "" : "static ";
    if (name.startsWith("get_") || name.startsWith("set_")) {
        item.name = name.replaceAll("get_", "").replaceAll("set_", "");
        if (item.name === "Item") { item.name = name.startsWith("get_") ? "get" : "set"; }
    }
    const args = "(" + params.text.join(", ") + ")";
    item.key = prefix + item.name + "(" + params.forms.join(",") + ")";
    item.text = name === ".ctor" ? "constructor" + args + ";" : prefix + item.name + args + ": " + text + ";";
    operation(item, source, params.risky || sig.result.reference || sig.result.name.endsWith("Ptr"));
    return move(item);
}
