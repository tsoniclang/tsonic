import type { Document } from "./packages/document";
import { scalar, taskProjection } from "./forms";
import { fieldType, Signature, Type } from "./packages/signatures";
import { targetFramework } from "./packages/sdk";
import { base, ownership, providerOwner, valueType } from "./interfaces";
import { Assembly } from "./packages/assemblies";
import { Fact, Item, Link } from "./links";
import { Spellings } from "./packages/identity";

// LLD 11 §4. The signature decoder distinguishes the class parameters
// T0, T1 ... from method parameters. A result may contain several of them.
function delivered(type: Type, pending: mut<Set<string>>): void {
    if (type.parameter) {
        pending.insert(type.name);
    }
    for (const part of type.args) {
        delivered(part, pending);
    }
}

function contents(item: mut<Item>, source: Assembly, row: uint32, arity: uint32): void {
    if (arity === 0) {
        return;
    }
    let pending = new Set<string>();
    if (taskProjection(item.link.owner)) {
        pending.insert("T0");
    }
    const doc: borrow<Document> = source.doc;
    const end = doc.limit(2, row, 5, 6);
    for (let method = doc.get(2, row, 5); method < end; method += 1) {
        if (!source.members.getters.contains(method) || (doc.get(6, method, 2) & 23) !== 6) {
            continue;
        }
        const getter = new Signature(doc, method);
        if (getter.inputs.len() !== 0 || getter.generic !== 0) {
            continue;
        }
        const result: borrow<Type> = getter.result;
        if (taskProjection(result.name) && result.args.len() === 1) {
            delivered(result.args[0], pending);
        }
    }
    for (let i: uint32 = 0; i < arity; i += 1) {
        const storage = pending.contains(`T${i}`) ? "pending" : "stored";
        item.facts.push(new Fact("type", i, "storage", storage, ""));
    }
}

export function head(source: Assembly, path: string, names: Spellings): Item {
    let item = new Item(new Link(source.id, path, "", 0));
    item.id = source.id + "::" + path;
    item.type = true;
    item.name = names.name(path);
    const local = names.local(path);
    const parts = path.split("\u0060");
    const arity: uint32 = parts.len() === 1 ? 0 : (parseUint32(parts[1]) ?? 0);
    if (arity > 256) {
        throw new Error("Unsupported type arity");
    }
    let params: string[] = [];
    for (let i: uint32 = 0; i < arity; i += 1) {
        params.push(`T${i}`);
    }
    const suffix = arity === 0 ? "" : "<" + params.join(", ") + ">";
    item.text = "export declare class " + local + suffix + " implements Copy";
    const row = source.members.names.get(path) ?? 0;
    contents(item, source, row, arity);
    if (source.project && providerOwner(source.doc, row)) {
        item.text = "export declare class " + local + suffix;
        item.whole("category", "owner");
        item.whole("release", "platform");
        item.link.result = ownership(source.doc, row);
        for (let i: uint32 = 0; i < arity; i += 1) {
            item.facts.push(new Fact("type", i, "takes", "any", ""));
        }
        return move(item);
    }
    const enumeration = base(source.doc, row) === "System.Enum";
    item.whole("category", enumeration ? "value" : "handle");
    if (enumeration) {
        item.whole("equality", "yes");
    } else {
        item.whole("identity", valueType(source.doc, row) ? "no" : "yes");
    }
    return move(item);
}

export function arrayHead(): Item {
    let item = new Item(new Link(targetFramework, "System.Array", "", 0));
    item.type = true;
    item.name = "ClrArray";
    item.id = targetFramework + "::System.Array::ClrArray";
    item.text = "export declare class ClrArray<T> implements Copy";
    item.whole("category", "handle");
    item.whole("identity", "yes");
    item.facts.push(new Fact("type", 0, "storage", "stored", ""));
    return move(item);
}

export function arrayMember(name: string, text: string): Item {
    let item = new Item(new Link(targetFramework, "System.Array", name, 0));
    item.owner = targetFramework + "::System.Array::ClrArray";
    item.link.instance = true;
    item.link.result = "array:" + name;
    item.text = text;
    item.facts.push(new Fact("receiver", 0, "escapes", name === "get" || name === "toList" ? "result" : "no", ""));
    if (name === "set") {
        item.facts.push(new Fact("input", 1, "escapes", "no", ""));
    }
    item.whole("thread", "any");
    item.whole("fails", "yes");
    item.whole("requires", "nothing");
    return move(item);
}

// The special field is the only source of the enum representation. Its
// signedness and width must survive both overload and adapter selection.
export function enumConstructor(source: Assembly, path: string, field: uint32): Item {
    const raw = fieldType(source.doc, field);
    const name = scalar(raw.name);
    if (
        raw.reference ||
        raw.args.len() !== 0 ||
        (raw.name !== "System.Byte" &&
            raw.name !== "System.SByte" &&
            raw.name !== "System.Int16" &&
            raw.name !== "System.UInt16" &&
            raw.name !== "System.Int32" &&
            raw.name !== "System.UInt32" &&
            raw.name !== "System.Int64" &&
            raw.name !== "System.UInt64")
    ) {
        throw new Error("Invalid enum representation on " + path);
    }
    let item = new Item(new Link(source.id, path, ".ctor", 0));
    item.owner = source.id + "::" + path;
    item.link.field = field;
    item.link.access = "enum";
    item.link.signature = "0/0(" + raw.name + "):" + path;
    item.id += ":" + item.link.signature;
    item.text = "constructor(value: " + name + ");";
    item.key = "constructor(" + name + ")";
    item.forms.push(name);
    item.whole("thread", "any");
    item.whole("requires", "nothing");
    item.whole("fails", "no");
    item.whole("reenters", "no");
    item.facts.push(new Fact("input", 0, "escapes", "no", ""));
    return move(item);
}
