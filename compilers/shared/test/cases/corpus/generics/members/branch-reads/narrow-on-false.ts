class Box {
    n: int32;
    constructor(n: int32) { this.n = n; }
}

function value(input: borrow<Box | int32>): int32 {
    return is<Box>(input) ? input.n : input;
}

export function run(): int32 {
    return value(new Box(5)) + value(7);
}
