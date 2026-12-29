import { Map } from "common:collections";
class Item { n: int32; constructor() { this.n = 0; } }
export function run(items: Map<string, Item>): Item[] { let all: Item[] = []; for (const entry of items) all.push(entry.value); return move(all); }