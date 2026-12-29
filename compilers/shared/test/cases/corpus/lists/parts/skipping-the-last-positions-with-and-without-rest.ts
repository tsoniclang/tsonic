class Box { n: int32; constructor(n: int32) { this.n = n; } }
function make(): Box[] { return [new Box(1), new Box(2), new Box(3)]; }
export function run(): int32 {
    const [one] = make();
    const [two, , ] = make();
    const [three, , ...rest] = make();
    if (one === null || two === null || three === null) return -1;
    return one.n * 1000 + two.n * 100 + three.n * 10 + rest[0].n;
}