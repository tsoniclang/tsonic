export class A { n: int32; constructor() { this.n = 1; } }
export function f<T extends { a: A, name: string }>(a: T): void {}