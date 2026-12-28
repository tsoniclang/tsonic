import { scalar } from "./forms";
import { fieldType } from "./packages/signatures";
import { targetFramework } from "./packages/sdk";
import { base, providerOwner, valueType } from "./interfaces";
import { Assembly } from "./packages/assemblies";
import { Fact, Item, Link } from "./links";
import { Spellings } from "./packages/identity";

// LLD 11 §4. An opaque CLR class gives no proof that any of its
// arguments may be omitted from the content and transfer checks.
function storedArguments(item: mut<Item>, arity: uint32): void {
    for (let i: uint32 = 0; i < arity; i += 1)
        item.facts.add(new Fact("type", i, "storage", "stored", ""));
}

export function head(source: Assembly, path: string, names: Spellings): Item {
    let item = new Item(new Link(source.id, path, "", 0));
    item.id = source.id + "::" + path;
    item.type = true;
    item.name = names.name(path);
    const parts = path.split("\u0060");
    const arity: uint32 = parts.count === 1 ? 0 : uint32.parse(parts[1]) ?? 0;
    if (arity > 256) { throw new Error("Unsupported type arity"); }
    storedArguments(item, arity);
    let params: string[] = [];
    for (let i: uint32 = 0; i < arity; i += 1) { params.add(`T${i}`); }
    const suffix = arity === 0 ? "" : "<" + params.join(", ") + ">";
    item.text = "export declare class " + item.name + suffix + " implements ImplicitlyCopyable";
    const row = source.members.names.get(path) ?? 0;
    if (source.project && providerOwner(source.doc, row)) {
        item.text = "export declare class " + item.name + suffix;
        item.whole("category", "owner");
        item.whole("release", "platform");
        for (let i: uint32 = 0; i < arity; i += 1) item.facts.add(new Fact("type", i, "takes", "any", ""));
        return move(item);
    }
    const enumeration = base(source.doc, row) === "System.Enum";
    item.whole("category", enumeration ? "value" : "handle");
    if (enumeration) item.whole("equality", "yes");
    else { item.whole("identity", valueType(source.doc, row) ? "no" : "yes"); }
    return move(item);
}

export function arrayHead(): Item {
    let item = new Item(new Link(targetFramework, "System.Array", "", 0));
    item.type = true;
    item.name = "ClrArray";
    item.id = targetFramework + "::System.Array::ClrArray";
    item.text = "export declare class ClrArray<T> implements ImplicitlyCopyable";
    item.whole("category", "handle");
    item.whole("identity", "yes");
    storedArguments(item, 1);
    return move(item);
}

export function arrayMember(name: string, text: string): Item {
    let item = new Item(new Link(targetFramework, "System.Array", name, 0));
    item.owner = targetFramework + "::System.Array::ClrArray";
    item.link.instance = true;
    item.link.result = "array:" + name;
    item.text = text;
    item.facts.add(new Fact("receiver", 0, "escapes", name === "get" || name === "toList" ? "result" : "no", ""));
    if (name === "set") item.facts.add(new Fact("input", 1, "escapes", "no", ""));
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
    if (raw.reference || raw.args.count !== 0 || (raw.name !== "System.Byte" && raw.name !== "System.SByte" &&
        raw.name !== "System.Int16" && raw.name !== "System.UInt16" && raw.name !== "System.Int32" &&
        raw.name !== "System.UInt32" && raw.name !== "System.Int64" && raw.name !== "System.UInt64")) {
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
    item.forms.add(name);
    item.whole("thread", "any");
    item.whole("requires", "nothing");
    item.whole("fails", "no");
    item.whole("reenters", "no");
    item.facts.add(new Fact("input", 0, "escapes", "no", ""));
    return move(item);
}
