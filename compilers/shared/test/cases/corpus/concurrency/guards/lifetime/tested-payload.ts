@reference class Payload {
    number: int32 | null;
    constructor(n: int32 | null) { this.number = n; }
}
function read(x: Payload): int32 {
    if (x.number === null) return 0;
    return x.number + 1;
}
export function run(flag: boolean): int32 { return read(new Payload(flag ? 70 : null)); }
