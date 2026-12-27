function g<T extends Sendable>(x: T): void {}
export function f(v: Unknown): void { g(v); }