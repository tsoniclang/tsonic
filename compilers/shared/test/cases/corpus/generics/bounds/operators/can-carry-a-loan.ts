class A {
    static [operators.add](a: A, b: A): origins<() => int32, never> { return () => 1; }
}
function need<T extends Add<T, () => int32>>(x: T): void {}
export function run(): void { need<A>(new A()); }
