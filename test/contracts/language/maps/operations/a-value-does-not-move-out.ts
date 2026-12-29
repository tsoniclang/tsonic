import { Map } from "common:collections";
class Item { n: int32; constructor() { this.n = 0; } }
export function run(items: mut<Map<string, Item>>): Item { return move(items["a"]); }