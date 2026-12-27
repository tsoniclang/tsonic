class Item { value: int32; constructor(value: int32) { this.value = value; } }
export function run(data: mut<Slice<Item>>): Item { return move(data[0]); }