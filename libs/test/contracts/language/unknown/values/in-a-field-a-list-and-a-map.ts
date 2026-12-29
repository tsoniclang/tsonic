import { Map } from "common:collections";
import { Unknown } from "common:interop";
class Row { value: Unknown; constructor(value: Unknown) { this.value = value; } }
export function all(): string {
    const row = new Row(Unknown.from("a"));
    const list = [row.value, Unknown.from(2)];
    let map = new Map<string, Unknown>();
    map.set("k", list[1]);
    const again = list[0];
    const number = map["k"].asNumber<int32>();
    return `${again.asString() ?? "none"}${row.value.asString() ?? "none"}${number ?? 0}`;
}