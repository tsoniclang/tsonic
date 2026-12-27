type Num = int32 | float64;
export function f<T extends Num & Copyable>(x: T): void {}