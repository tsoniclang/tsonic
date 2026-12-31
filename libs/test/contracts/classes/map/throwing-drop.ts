import { Map } from "common:collections";
import { drop } from "lang:classes";

class Item {
    @drop retire(this: mut<Item>): void {
        throw new Error("End");
    }
}

export function main(): void {
    let values = new Map<uint32, Item>();
    values.set(1, new Item());
    values.clear();
}
