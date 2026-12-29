class Builder {
    n: int32;
    constructor(n: int32) { this.n = n; }
    append(this: mut<Builder>): void { this.n += 3; }
    finish(this: owned<Builder>): int32 { return this.n; }
}
export function run(seed: int32): int32 {
    let builder = new Builder(seed);
    builder.append();
    return move(builder).finish();
}