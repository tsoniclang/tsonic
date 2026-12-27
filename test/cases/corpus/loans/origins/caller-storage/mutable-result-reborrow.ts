class Pair {
    left: int32; right: int32;
    constructor() { this.left = 40; this.right = 17; }
    select(this: mut<Pair>, other: mut<int32>, take: boolean): mut<int32, this | other> {
        if (take) return this.left;
        return other;
    }
    read(): int32 { return this.left; }
    consume(this: owned<Pair>): int32 { this.left += 1; return this.left; }
}
function child(x: mut<int32>): mut<int32> { return x; }
function add(x: mut<int32>): void { x += 1; }
export function run(a: mut<Pair>, b: mut<Pair>, take: boolean): int32 {
    let parent: mut<int32> = a.select(b.right, take);
    let part: mut<int32> = child(parent);
    add(part);
    parent += 1;
    b.left += 1;
    return a.read();
}
export function consume(): int32 { const p = new Pair(); return move(p).consume(); }
export function runObserve(take: boolean): int32[] {
    let a = new Pair();
    let b = new Pair();
    b.left = 4;
    b.right = 10;
    const result = run(a, b, take);
    return [result, a.left, a.right, b.left, b.right];
}