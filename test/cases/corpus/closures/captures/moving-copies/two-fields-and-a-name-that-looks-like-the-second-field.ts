class Pair {
    left: int32; right: int32;
    constructor(a: int32, b: int32) { this.left = a; this.right = b; }
}
function make(pair: Pair, capture_1: int32): () => int32 {
    return move((): int32 => pair.left * 100 + pair.right * 10 + capture_1);
}
export function run(a: int32, b: int32, c: int32): int32 { return make(new Pair(a, b), c)(); }