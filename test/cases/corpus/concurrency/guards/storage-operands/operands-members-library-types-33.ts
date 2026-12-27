class Box<T extends Sendable> { t: T; constructor(t: owned<T>) { this.t = move(t); } }
class A { m(k: () => void): void { k(); } }
function f(a: owned<A>): void { const b: Box<A> | null = null; }
export function main(): void {}