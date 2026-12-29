import { Map } from "common:collections";
class JsonMember { value: JsonValue; constructor(value: owned<JsonValue>) { this.value = move(value); } }
class JsonObject { members: Map<string, JsonMember>; constructor() { this.members = new Map<string, JsonMember>(); } }
class JsonList { items: JsonValue[]; constructor(items: owned<JsonValue[]>) { this.items = move(items); } }
type JsonValue = null | boolean | float64 | string | JsonList | JsonObject;
function add(into: mut<JsonObject>, name: string, value: owned<JsonValue>): void { into.members.set(name, new JsonMember(move(value))); }
function write(value: JsonValue): string {
    if (value === null) return "null";
    if (is<boolean>(value)) return value ? "true" : "false";
    if (is<string>(value)) return value;
    if (is<JsonObject>(value)) {
        let text = "{";
        for (const entry of value.members) text += entry.key + ":" + write(entry.value.value) + ";";
        return text + "}";
    }
    if (is<float64>(value)) return "number";
    let text = "[";
    for (const item of value.items) text += write(item) + ";";
    return text + "]";
}
export function run(): string {
    let inner = new JsonObject();
    add(inner, "z", null);
    add(inner, "y", true);
    let all = new JsonObject();
    let items: JsonValue[] = [];
    items.push("one");
    items.push(move(inner));
    add(all, "list", new JsonList(move(items)));
    add(all, "name", "old");
    add(all, "last", 1.5);
    add(all, "name", "new");
    if (all.members.containsKey("name")) { const member: borrow<JsonMember> = all.members["name"]; if (member.value !== null && is<string>(member.value)) return write(all) + member.value; }
    return "";
}