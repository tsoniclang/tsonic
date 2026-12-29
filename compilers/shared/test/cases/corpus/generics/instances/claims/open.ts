interface Tag<T> { tag(): int32; }
class A implements Tag<int32>, Tag<string> { constructor() {} tag(): int32 { return 1; } }
function read<T>(from: Tag<T>): int32 { return from.tag(); }
export function run(): int32 { return read(new A()); }