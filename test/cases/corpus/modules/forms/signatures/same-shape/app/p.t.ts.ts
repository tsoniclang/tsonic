export class A { n: int32; constructor() { this.n = 1; } }
export function f<U extends { name: string } & { a: A }>(a: U): void {}