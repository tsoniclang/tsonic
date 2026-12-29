import { Map } from "common:collections";
export function run(): int32 {
    let m = new Map<string, int32>();
    m.set("eight", 8);
    return m.get("eight") ?? 0;
}