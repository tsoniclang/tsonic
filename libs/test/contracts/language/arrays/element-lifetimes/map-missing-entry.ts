import { Map } from "common:collections";
import { Unknown } from "common:interop";
export function found(key: string): string {
    let map = new Map<string, Unknown>();
    map.set("empty", Unknown.from(null));
    map.set("text", Unknown.from("a"));
    const value = map.get(key);
    if (value === null) return "missing";
    return value.isAbsent() ? "empty" : value.asString() ?? "other";
}