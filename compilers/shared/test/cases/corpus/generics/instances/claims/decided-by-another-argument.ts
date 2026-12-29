interface Tag<A, B> { tag(): int32; }
class A implements Tag<int32, string>, Tag<string, boolean> { constructor() {} tag(): int32 { return 1; } }
function read<A, B>(from: Tag<A, B>, key: A, f: (b: B) => int32): int32 { return from.tag(); }
export function run(): int32 { return read(new A(), "a", b => b ? 1 : 2); }