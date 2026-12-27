class Count {
    static [operators.add](x: Count, n: uint32): uint32 { return n; }
}
function four(): uint32 { return 4; }
function bits(): uint32 { return 32; }
export function shift(user: boolean): int32 {
    if (user) return 1 << (new Count() + uint32(32));
    let count: uint32 = 32;
    return 1 << count;
}
export function index(user: boolean): int32 {
    const a = new int32[4]();
    if (user) return a[new Count() + uint32(4)];
    return a[four()];
}
export function skip(run: boolean): int32 {
    if (run) return 1 << bits();
    if (false) return 1 / 0;
    return 42;
}