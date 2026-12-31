class A {}
class B {}
function f<T extends A | int32>(): int32 { return 7; }
export function run(): int32 { return f<B>(); }
