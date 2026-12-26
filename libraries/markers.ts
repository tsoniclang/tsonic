import { Document } from "./document";
import { Assembly } from "./packages/assemblies";
import { Usage } from "./metadata/attributes";
import { Signature, Type, fieldType } from "./metadata/signatures";
import { base } from "./interfaces";
import { scalar } from "./forms";
import { Item, Link } from "./links";

function argument(type: Type): string {
    const kind = scalar(type.name);
    if (type.reference || kind.isEmpty || kind === "void" || kind === "Unknown" ||
        type.name.endsWith("Ptr") || type.name === "System.Char" || type.name === "System.Half") { return ""; }
    return kind;
}

function matches(sig: Signature, kinds: string[]): boolean {
    if (sig.inputs.count !== kinds.count) { return false; }
    for (let i: uint32 = 0; i < kinds.count; i += 1) {
        if (kinds[i].isEmpty || argument(sig.inputs[i]) !== kinds[i]) { return false; }
    }
    return true;
}

function usage(source: Assembly, row: uint32): Usage {
    let at = row;
    let index: uint32 = 0;
    let seen = new Set<uint32>();
    while (seen.add(at)) {
        if (index === 0) { index = source.attrs.index(at * 32 + 3, "System.AttributeUsageAttribute"); }
        const parent = base(source.doc, at);
        if (parent === "System.Attribute") { return new Usage(source.doc, index); }
        const next = source.members.names.get(parent);
        if (next === null) { throw new Error("Unresolved attribute base " + parent); }
        at = next;
    }
    throw new Error("Circular attribute base");
}

export class Marker {
    readonly id: string;
    readonly assembly: string;
    readonly owner: string;
    readonly constructorRow: uint32;
    readonly sites: uint32;
    readonly repeatable: boolean;
    parameters: string[];
    named: string[];
    types: string[];

    constructor(source: Assembly, owner: string, row: uint32, inputs: string[]) {
        const rules = usage(source, row);
        this.assembly = source.id;
        this.owner = owner;
        this.sites = rules.sites;
        this.repeatable = rules.repeatable;
        this.parameters = [];
        this.named = [];
        this.types = [];
        let selected: uint32 = 0;
        const doc: borrow<Document> = source.doc;
        if ((doc.get(2, row, 0) & 128) !== 0 || owner.contains("\u0060")) { throw new Error("Abstract or open attribute"); }
        if (owner.startsWith("System.Runtime.CompilerServices.") || owner.startsWith("System.Runtime.InteropServices.") ||
            owner.startsWith("System.Diagnostics.") || owner === "System.ObsoleteAttribute") {
            throw new Error("Compiler-controlled attribute " + owner);
        }
        const end = doc.limit(2, row, 5, 6);
        for (let method = doc.get(2, row, 5); method < end; method += 1) {
            if ((doc.get(6, method, 2) & 23) !== 6) { continue; }
            const name = doc.text(6, method, 3);
            if (name !== ".ctor" && !name.startsWith("set_")) { continue; }
            const sig = new Signature(doc, method);
            if (name === ".ctor") {
                if (!matches(sig, inputs)) { continue; }
                if (selected !== 0) { throw new Error("Ambiguous attribute constructor"); }
                for (const input of sig.inputs) {
                    const kind = argument(input);
                    if (kind.isEmpty) { throw new Error("Unsupported attribute argument"); }
                    this.parameters.add(kind);
                }
                selected = method;
            } else if (sig.inputs.count === 1 && (doc.get(6, method, 2) & 2048) !== 0) {
                const kind = argument(sig.inputs[0]);
                if (!kind.isEmpty) {
                    this.named.add(name.replaceAll("set_", ""));
                    this.types.add(kind);
                }
            }
        }
        if (selected === 0) { throw new Error("No supported constructor for " + owner + "(" + inputs.join(", ") + ")"); }
        const last = doc.limit(2, row, 4, 4);
        for (let field = doc.get(2, row, 4); field < last; field += 1) {
            if ((doc.get(4, field, 0) & 119) !== 6) { continue; }
            const kind = argument(fieldType(doc, field));
            if (!kind.isEmpty) {
                this.named.add(doc.text(4, field, 1));
                this.types.add(kind);
            }
        }
        this.constructorRow = selected;
        this.id = source.id + "::" + owner + `::attribute:${selected}`;
    }

    describe(name: string): Item {
        let item = new Item(new Link(this.assembly, this.owner, ".ctor", this.constructorRow));
        item.id = this.id;
        item.name = name;
        item.text = "export declare function " + name + "(): void;";
        if ((this.sites & 4) !== 0) { item.whole("markerSite", "class"); }
        if ((this.sites & 8) !== 0) { item.whole("markerSite", "record"); }
        if ((this.sites & 32) !== 0) { item.whole("markerSite", "constructor"); }
        if ((this.sites & 64) !== 0) {
            item.whole("markerSite", "function");
            item.whole("markerSite", "method");
        }
        if ((this.sites & 384) !== 0) { item.whole("markerSite", "field"); }
        if ((this.sites & 2048) !== 0) { item.whole("markerSite", "parameter"); }
        if (item.facts.count === 0) { throw new Error("No applicable destination for " + name); }
        item.whole("markerRepeatable", this.repeatable ? "yes" : "no");
        for (const type of this.parameters) { item.whole("markerInput", type); }
        for (let i: uint32 = 0; i < this.named.count; i += 1) {
            item.whole("markerNamed", this.named[i] + ":" + this.types[i]);
        }
        return move(item);
    }
}
