function use<F extends typefn<1>>(): void {}
class A<T extends int32 | int8> {}
export function run(): int32 { use<A>(); return 1; }