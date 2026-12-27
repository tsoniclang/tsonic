class Pair implements ImplicitlyCopyable { n: int32; constructor(n: int32) { this.n = n; } }
const item: Pair = new Pair(6);
function work(): int32 {
    let items: Pair[] = [];
    items.resize(2, item);
    items[0].n = 7;
    return items[0].n * 100 + items[1].n * 10 + item.n;
}
const answer = work();
export function run(): int32 { return answer; }