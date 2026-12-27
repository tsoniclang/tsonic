function send<T extends Sendable>(t: T): void {}
class A { m(k: owned<() => void>): void { } }
function f(a: A): void { send<A>(a); }
export function main(): void {}