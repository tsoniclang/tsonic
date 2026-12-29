class Item { n: int32; constructor(n: int32) { this.n = n; } }
function step(value: owned<Item>): Item { value.n += 1; return move(value); }
export function run(flag: boolean, seed: int32): int32 {
    const result = flag ? step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(step(new Item(seed))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))) : new Item(17);
    return result.n;
}