class C<T> { n: int32; constructor(n: int32) { this.n = n; } static [operators.add]<T>(a: C<T>, b: C<T>): C<T> { return new C<T>(a.n + b.n); } }
export function f(): int32 { return (new C<string>(1) + new C<int32>(2)).n; }
export function main(): void {}