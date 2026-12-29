import { Map } from "common:collections";
type Items = Map<string, int32,>;
export function run(): int32 {
    let items: Items = new Map<string, int32>();
    items.set("x", 8);
    return items["x"];
}