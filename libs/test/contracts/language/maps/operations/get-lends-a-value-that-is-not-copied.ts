import { Map } from "common:collections";
class Item { n: int32; constructor() { this.n = 0; } }
export function run(items: Map<string, Item>): boolean { return items.get("a") === null; }