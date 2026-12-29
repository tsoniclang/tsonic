function f(a: int32[], b: mut<int32[]>): void {}
export function g(): void { let a: int32[] = [1]; f(a, a); }