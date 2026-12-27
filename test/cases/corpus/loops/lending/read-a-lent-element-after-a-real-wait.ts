import { later } from "./turn";
class Item {
    n: int32;
    constructor(n: int32) { this.n = n; }
}
async function sum(items: owned<Item[]>): Task<int32> {
    let result: int32 = 0;
    for (const item of items) {
        await later();
        result = 10 * result + item.n;
    }
    return result;
}
export async function run(n: int32): Task<int32> {
    const items: Item[] = [new Item(n), new Item(n + 1)];
    return await sum(move(items));
}