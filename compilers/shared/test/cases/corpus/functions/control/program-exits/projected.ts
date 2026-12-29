class Pair {
    a: int32;
    b: int32;
    constructor(n: int32) { this.a = n; this.b = 0; }
}
function record(value: int32, target: mut<int32>): void { target = value; }
export function run(first: boolean): int32 {
    let x = new Pair(4);
    let y = new Pair(7);
    record((first ? x : y).a, x.b);
    return x.b;
}