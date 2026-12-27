function send<T extends Sendable>(t: T): void {}
class A { m<U extends Sendable>(u: owned<U>): void {} }
function f(a: A): void { send(a); }
export function main(): void {}