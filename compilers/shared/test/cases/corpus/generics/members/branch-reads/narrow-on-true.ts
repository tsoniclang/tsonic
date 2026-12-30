class Box {
    n: int32;
    constructor(n: int32) { this.n = n; }
}

function value(input: borrow<int32 | Box>): int32 {
    return is<int32>(input) ? input : input.n;
}

export function run(): int32 {
    return value(new Box(5)) + value(7);
}
