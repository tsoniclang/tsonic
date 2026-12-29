class Count {
    n: int32;
    constructor(n: int32) { this.n = n; }
}

class Box {
    count: Count;
    constructor(n: int32) { this.count = new Count(n); }
}

function take(box: owned<Box>): int32 { return box.count.n; }

export function run(n: int32): int32 {
    let box = new Box(n);
    box.count.n = box.count.n + 1;
    return take(move(box));
}