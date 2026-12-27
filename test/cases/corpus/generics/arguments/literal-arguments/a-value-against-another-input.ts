function put<T extends ImplicitlyCopyable>(xs: T[], x: T): void { }
export function run(): void { const big: int64 = 1; put(["a"], big); }