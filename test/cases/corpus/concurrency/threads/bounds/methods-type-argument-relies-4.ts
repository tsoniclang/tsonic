function send<T extends Sendable>(t: T): void {}
class A<U> { u: U; constructor(u: owned<U>) { this.u = move(u); } }
function f<U>(a: A<U>): void { send<A<U>>(a); }
export function main(): void {}