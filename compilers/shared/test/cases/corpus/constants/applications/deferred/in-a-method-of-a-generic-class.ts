class A<N extends comptime<uint32>> { x: int32; constructor(x: owned<int32>) { this.x = x; } get(): int32 { return (this.x << comptime(N)) + (1 / this.x); } }
export const a = new A<32>(1).get();
export const b = new A<1>(0).get();