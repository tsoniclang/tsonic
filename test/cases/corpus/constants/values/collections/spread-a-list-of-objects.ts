class Item implements ImplicitlyCopyable { n: int32; constructor(n: int32) { this.n = n; } }
const row: Item[] = [new Item(1), new Item(3)];
function compute(): int32 {
    const result = [...row];
    return result[0].n * 10 + result[1].n;
}
const result = compute();
export function run(): int32 { return result; }