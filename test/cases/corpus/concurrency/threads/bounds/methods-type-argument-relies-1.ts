function send<T extends Sendable>(t: T): void {}
class A { m(this: A, k: () => void): void { k(); } }
function f(a: A): void { send<A>(a); }
export function main(): void {}