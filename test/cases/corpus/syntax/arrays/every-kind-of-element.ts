class Box<T> { n: T; constructor(n: owned<T>) { this.n = move(n); } }
export function run(a: int32[1], b: string[2], c: Box<int32>[3], d: (int32 | null)[4], e: (() => int32)[1]): void {}