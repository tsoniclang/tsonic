type Num = int32 | float64;
export function f<T extends Num & Clone>(x: T): void {}