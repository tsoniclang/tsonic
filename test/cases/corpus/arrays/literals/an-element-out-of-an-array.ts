class Item { n: int32; constructor(n: int32) { this.n = n; } }
export function run(all: owned<Item[2]>): Item { return move(all[0]); }