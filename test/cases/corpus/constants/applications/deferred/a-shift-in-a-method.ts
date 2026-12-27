class A<N extends comptime<uint32>> {
    constructor() {}
    f(x: int32): int32 { return x << comptime(N); }
}
export const j = new A<32>().f(1);