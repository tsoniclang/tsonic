class N {
    v: int32;
    up: mut<N[], up>;
    constructor(v: int32, up: mut<N[]>) { this.v = v; this.up = up; }
}
function read(head: mut<N>): int32 {
    const a: borrow<N> = head.up[0].up[0].up[0].up[0];
    head.v = 1;
    return a.v;
}
export function run(n: int32): int32 {
    let start: N[] = [];
    let first: N[] = [new N(n, start)];
    let second: N[] = [new N(2, first)];
    let third: N[] = [new N(3, second)];
    let fourth: N[] = [new N(4, third)];
    let head = new N(5, fourth);
    return read(head);
}