import { targetFramework } from "./packages/sdk";
import { base, valueType } from "./interfaces";
import { Assembly } from "./packages/assemblies";
import { Fact, Item, Link } from "./links";
import { Spellings } from "./packages/identity";

export function head(source: Assembly, path: string, names: Spellings): Item {
    let item = new Item(new Link(source.id, path, "", 0));
    item.id = source.id + "::" + path;
    item.type = true;
    item.name = names.name(path);
    const parts = path.split("\u0060");
    const arity: uint32 = parts.count === 1 ? 0 : uint32.parse(parts[1]) ?? 0;
    if (arity > 256) { throw new Error("Unsupported type arity"); }
    let params: string[] = [];
    for (let i: uint32 = 0; i < arity; i += 1) { params.add(`T${i}`); }
    const suffix = arity === 0 ? "" : "<" + params.join(", ") + ">";
    item.text = "export declare class " + item.name + suffix + " implements ImplicitlyCopyable";
    const row = source.members.names.get(path) ?? 0;
    const enumeration = base(source.doc, row) === "System.Enum";
    item.whole("category", enumeration ? "value" : "handle");
    if (!enumeration) { item.whole("identity", valueType(source.doc, row) ? "no" : "yes"); }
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
    item.whole("thread", "program");
    item.whole("fails", "yes");
    item.whole("requires", "nothing");
    return move(item);
}
