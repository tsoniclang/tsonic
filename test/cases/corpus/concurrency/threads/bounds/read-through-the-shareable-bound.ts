class A {
    m(this: mut<A>, k: () => int32): int32 { return k(); }
    value(): int32 { return 5; }
}
function read<T extends Shareable>(a: T, n: int32): int32 { return n; }
export function run(): int32 {
    let a = new A();
    const n = read<A>(a, a.value());
    return a.m(() => n + 1);
}