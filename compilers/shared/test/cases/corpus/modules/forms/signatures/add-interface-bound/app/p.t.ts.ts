export interface I { i(): void; }
export function f<T extends I>(a: T): void {}
