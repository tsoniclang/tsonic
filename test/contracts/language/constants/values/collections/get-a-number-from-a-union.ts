import { Map } from "common:collections";
function compute(): int32 {
    let m = new Map<string, int32 | string>();
    m.set("a", 7);
    const value = m.get("a");
    if (value === null) return -1;
    if (is<int32>(value)) return value;
    return -2;
}
const result = compute();
export function run(): int32 { return result; }