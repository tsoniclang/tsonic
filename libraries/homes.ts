import { base, valueType } from "./interfaces";
import { Assembly } from "./packages/assemblies";
import { Item, Link } from "./links";
import { simple } from "./identity";

export function head(source: Assembly, path: string): Item {
    let item = new Item(new Link(source.id, path, "", 0));
    item.id = source.id + "::" + path;
    item.type = true;
    item.name = simple(path);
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
